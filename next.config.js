/** @type {import('next').NextConfig} */

// Yüklenen görseller backend origin'i (Render) üzerinden /uploads altında da
// servis edilebilir; farklı origin (Vercel) olduğundan relative "/uploads/..."
// istekleri proxy'lenir. (Legacy uploads yolu için korunur.)
const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_ORIGIN ?? "https://cicekyolla-api.skyversal.xyz";

// Medya same-origin /r2/<anahtar> yolundan sunulur (lib/media.ts r2.dev adreslerini buna çevirir).
// 15 Ara 2026: genel "dev" adresi (pub-*.r2.dev) Türkiye'de — Skyversal sunucusu dahil —
// bloklu; vekil her görselde 60 sn bekleyip 500 dönüyordu. Artık /r2/ API'nin S3 okuma
// ucuna gider (api#374: imzalı S3 GET, yüklemenin kullandığı bağlantı). Adresler değişmez.
const MEDIA_ORIGIN = `${API_ORIGIN.replace(/\/+$/, "")}/api/public/media`;

// Kanonik alan adı (lib/site-config.ts PRODUCTION_SITE_URL ile aynı; test eşitliği doğrular).
// Değerler regex olarak eşlenir, noktalar kaçışlı.
const CANONICAL_HOST = "www.cicekyolla.com.tr";
const CANONICAL_HOST_RE = "www\\.cicekyolla\\.com\\.tr";
const APEX_HOST_RE = "cicekyolla\\.com\\.tr";

// Eski yılbaşı / kokina ".html" ürün adresleri → ilgili kategori (lib/legacySeasonHtmlRedirects.js).
const { LEGACY_SEASON_HTML_REDIRECTS } = require("./lib/legacySeasonHtmlRedirects.js");

const nextConfig = {
  reactStrictMode: true,

  // Boyut sınırlı ISR / Data Cache (cache-handler.js): Next'in FileSystemCache'i + en eskiyi silme.
  // Varsayılan davranış hiç silmediği için 71.406 lokasyon adresi diski ~40 GB'a çıkarıyordu.
  cacheHandler: require.resolve("./cache-handler.js"),

  // YALNIZ `next dev` (production build bu anahtarı kullanmaz). Varsayılan 60 sn'de kullanılmayan
  // derlenmiş girişler bellekten atılıp yeniden derleniyordu; yavaş bir ana sayfa render'ı (yerelde
  // ağ beklemesiyle 40-90 sn) sürerken modül grafiği yenilenince yarım kalan render eski React
  // örneğine bağlı kalıyor → "Invalid hook call / Cannot read properties of null (reading
  // 'useContext')" (25 Eki 2026, kanıt: tetikli yeniden derleme ile tekrar üretildi).
  onDemandEntries: { maxInactiveAge: 15 * 60 * 1000, pagesBufferLength: 20 },

  async rewrites() {
    return [
      {
        source: "/uploads/:path*",
        destination: `${API_ORIGIN}/uploads/:path*`,
      },
      {
        source: "/r2/:path*",
        destination: `${MEDIA_ORIGIN}/:path*`,
      },
    ];
  },

  async headers() {
    return [
      {
        // Kanonik olmayan her host (önizleme/platform alan adları) arama motoruna kapalı.
        // Middleware matcher'ın dışladığı yolları (sitemap, robots, api, statik) da kapsar.
        source: "/:path*",
        missing: [{ type: "host", value: CANONICAL_HOST_RE }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
      {
        // Yükleme adları zaman damgalı ve değişmezdir. Vercel edge ile tarayıcı
        // bir kez alınan medyayı kalıcı saklar; R2 geçici olarak yavaşlasa bile
        // galeride daha önce yüklenen görseller kesintisiz gösterilir.
        source: "/r2/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "CDN-Cache-Control", value: "public, s-maxage=31536000, stale-while-revalidate=86400" },
        ],
      },
      {
        // EK (RANGE) — yukarıdaki kuraldan SONRA durmalı (aynı anahtarda son eşleşen
        // kazanır). `Range` başlıklı isteğe köken 206 (kısmi içerik) döner; kısmi
        // yanıt PAYLAŞILAN (CDN) önbelleğe girmemelidir — herkese o parça sunulurdu.
        // Range taşıyan isteğin yanıtı CDN'de saklanmaz (iki CDN başlığı no-store).
        // Tarayıcının KENDİ önbelleği kısmi yanıtı aralığıyla birlikte doğru saklar;
        // <video>/<audio> her istekte Range gönderdiği için tarayıcı başlığı da
        // no-store olursa her oynatma / sarma / tekrar ziyaret baytları yeniden
        // indirirdi → `private` (paylaşılan önbellek yasak) + uzun ömür: tarayıcı
        // davranışı bu kural eklenmeden önceki hâliyle aynı. Range'siz normal istekler
        // yukarıdaki kuralla aynen önbelleklenir. Nöbet testi: lib/r2RangeHeaders.test.ts.
        source: "/r2/:path*",
        has: [{ type: "header", key: "range" }],
        headers: [
          { key: "Cache-Control", value: "private, max-age=31536000, immutable" },
          { key: "CDN-Cache-Control", value: "no-store" },
          { key: "Vercel-CDN-Cache-Control", value: "no-store" },
        ],
      },
      {
        // EK (15 Ara 2026 — GLOBAL HIZ P0): 13 dil yüzeyi force-dynamic render edilir ve Next
        // tarayıcı başlığını "private, no-store" yazar; Cloudflare bu yüzden sayfayı ~0 sn tutuyordu
        // (canlı ölçüm: Age 0, kazıda %99,8 MISS, CrUX TTFB 1,3 sn). Yalnız PAYLAŞILAN (CDN) önbellek
        // başlığı eklenir: tarayıcı başlığına dokunulmaz, sayfa kodu / globalNoStore sözleşmesi AYNEN.
        // Sayfalar kişiye özel değildir (global yüzey cookies()/headers() okumaz). Admin değişikliği
        // kenarda en geç 1 saatte yansır; arka planda yenileme sırasında eski kopya sunulur.
        // Önizleme (?preview=) istekleri kapsam DIŞI (middleware private/no-store kuralı geçerli).
        // Nöbet testi: lib/globalCdnCache.test.ts.
        source: "/:locale(de|en|fr|nl|it|es|pt|az|ru|ar|zh|ja|ko)/:path*",
        missing: [{ type: "query", key: "preview" }],
        headers: [
          { key: "CDN-Cache-Control", value: "public, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400" },
        ],
      },
      {
        source: "/:locale(de|en|fr|nl|it|es|pt|az|ru|ar|zh|ja|ko)",
        missing: [{ type: "query", key: "preview" }],
        headers: [
          { key: "CDN-Cache-Control", value: "public, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400" },
        ],
      },
      {
        // ŞİFRE BELİRLEME — tek kullanımlık hesap devralma anahtarı taşır
        // (DESIGN §3.A.9). Bu sayfa:
        //   • hiçbir yere Referer SIZDIRMAZ ("?token=" biçimi hâlâ canlıyken
        //     bağlantıya tıklanan her dış kaynak token'ı görebilirdi),
        //   • ne tarayıcıda ne kenarda ÖNBELLEĞE alınmaz (ortak bilgisayarda
        //     geri tuşuyla forma dönülememesi için),
        //   • arama motoruna kapalıdır (page.tsx metadata.robots ek olarak).
        source: "/sifre-belirle",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        // E-POSTA TERCİHLERİ — kampanya postasındaki "Abonelikten çık"
        // bağlantısı kişiye özel bir jeton taşır (DESIGN §3.G.2): Referer'a
        // sızmaz, önbelleğe alınmaz, arama motoruna kapalıdır.
        source: "/e-posta-tercihleri",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
    ];
  },

  // ═══════════════════════════════════════════════════════════════
  // ESKİ URL'LERDEN YENİ URL'LERE 301 REDIRECT
  // Konum URL'leri gerçek 81 il / 973 ilçe lookup'ıyla middleware'de çözülür.
  // ═══════════════════════════════════════════════════════════════
  async redirects() {
    return [
      // Apex → www (platformdan bağımsız; Vercel bunu alan adı ayarıyla zaten önce yapar).
      {
        source: "/:path*",
        has: [{ type: "host", value: APEX_HOST_RE }],
        destination: `https://${CANONICAL_HOST}/:path*`,
        permanent: true,
      },
      // ÜRÜN: /52604-Renkli-Lavantali.html → /urun/renkli-lavantali
      // Burada KALIR: middleware matcher noktalı yolları (.*\..*) dışladığı için
      // ".html" adresleri middleware'e hiç ulaşmaz.
      // EK (28 Kas 2026): eski yılbaşı / kokina ".html" adresleri genel kuraldan ÖNCE ilgili kategoriye
      // tek adımda gider (önceden 308 → /urun/… → 404). Kapsam ve gerekçe: lib/legacySeasonHtmlRedirects.js.
      ...LEGACY_SEASON_HTML_REDIRECTS,
      { source: '/:id(\\d+)-:slug(.+)\\.html', destination: '/urun/:slug', permanent: true },

      // EK (28 Kas 2026): /yeni-yil-cicek-siparisi eski konum kalıbına takılıp ana sayfaya 301 veriyordu
      // ("yeni-yil" bir konum ya da kategori değil). Doğru hedef Yılbaşı ana sayfası. Statik kural güvenli:
      // bu adres için yönetilen (DB) 301 kaydı yok, operatör onaylı bir yönlendirmeyi gölgelemez.
      { source: '/yeni-yil-cicek-siparisi', destination: '/kategori/yilbasi', permanent: true },

      // EK (10 Eyl 2026): /urunler hiç var olmayan bir rota — ana sayfa CTA'sı ve
      // Google'da indeksli eski URL 404'e düşüyordu (GSC 90g: 116 gösterim / 6 tık).
      // Hedef: kodun güvenli katalog hedefi CATEGORY_FALLBACK ile aynı sayfa.
      // Statik kural burada güvenli: /urunler için yönetilen (DB) 301 kaydı yok,
      // dolayısıyla operatör onaylı bir yönlendirmeyi gölgelemez.
      { source: '/urunler', destination: '/kategori/cicekler', permanent: true },

      // ÖZEL GÜN "-cicekleri" kuralları buradan KALDIRILDI → middleware.ts.
      // Sebep: next.config redirect'leri middleware'den ÖNCE çalışır ve statiktir;
      // canlı yönetilen yönlendirme haritasına bakamadıkları için operatör onaylı
      // 301'leri gölgeliyorlardı (/masa-cicekleri → 308 /kategori/masa → 404).
      // Hedef hesabı değişmedi: lib/legacy-recovery.ts::resolveCicekleriLegacy.
    ];
  },
};

module.exports = nextConfig;
