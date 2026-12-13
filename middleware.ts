import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { SITE_INDEXABLE } from "@/lib/site-config";
import { resolveLegacyLocation, type LegacyLocationResult } from "@/lib/legacy-location-redirect";
import {
  resolveMidCicek,
  resolveSayfaLegacy,
  resolveKategoriLegacy,
  resolveCicekleriLegacy,
  locationFallback,
  guardedCategoryTarget,
} from "@/lib/legacy-recovery";
import legacyCategorySlugs from "@/lib/legacy-category-slugs.json";
import { resolveCommercialRedirect } from "@/lib/global/commercialRedirect";
import { isPlacePagePath } from "@/lib/placePages";
import { resolveManagedRedirect, isManagedRedirectTarget, resolveManagedLocaleRedirect, managedRedirectSearch, resolveIstanbulLegacyNeighborhood } from "@/lib/managed-redirects";
import { resolveLegacyNeighborhoodRedirect } from "@/lib/legacy-neighborhood-redirect";
import { occasionCategoryTarget } from "@/lib/occasionLegacy";
import { isGlobalLocalePath } from "@/lib/global/config";
import { resolveRootProductRedirect, resolveUppercaseProductRedirect } from "@/lib/rootProductRedirect";
import { trBlogPreviewRewrite, isLocaleBlogPreviewRequest } from "@/lib/blogPreviewPath";
const categorySlugs = new Set(legacyCategorySlugs);
/* ADDITIVE (Kategori Merkezi URL Kararı): legacy kategori kuralları hedefi
   statik listeden (/kategori/{eski-slug}) üretir. Kategori Merkezi'nden onaylı
   bir URL değişikliği varsa o hedef artık yönetilen bir 301 KAYNAĞIDIR; burada
   tek adımda nihai hedefe düzleştirilir (301→301 zinciri YOK, statik dosya
   elle senkron GEREKMEZ). Yönetilen yönlendirme yoksa / API erişilemezse hedef
   bugünkü haliyle döner — mevcut davranış birebir korunur. */
async function flattenManagedTarget(target: string): Promise<string> {
  const managed = await resolveManagedRedirect(target);
  return managed?.to ?? target;
}
export async function middleware(req: NextRequest, event?: NextFetchEvent) {
  /* EK (BLOG TASLAK ÖNİZLEME, 29 Kas 2026) — ADDITIVE, DAR KAPSAM: yalnız /blog/<slug> adresinde
     VE `preview` sorgusu varken istek dinamik önizleme rotasına YAZILIR (adres çubuğu değişmez).
     Sorgusuz /blog/<slug> bu dala girmez → yayındaki sayfanın ISR'ı, canonical'ı, yönlendirme
     kuralları ve matcher AYNEN. Önizleme yanıtı arama motorlarına ve ara önbelleklere kapalıdır. */
  const blogPreview = trBlogPreviewRewrite(req.nextUrl.pathname, req.nextUrl.searchParams);
  if (blogPreview) {
    const target = req.nextUrl.clone();
    target.pathname = `/onizleme/blog/${blogPreview.slug}`;
    const res = NextResponse.rewrite(target);
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  // Dil yazısı önizlemesi (/<dil>/blog/<slug>?preview=…): yeniden yazılmaz, yalnız aynı kapatma başlıkları eklenir.
  if (isLocaleBlogPreviewRequest(req.nextUrl.pathname, req.nextUrl.searchParams)) {
    const previewRes = NextResponse.next();
    previewRes.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    previewRes.headers.set("Referrer-Policy", "no-referrer");
    previewRes.headers.set("Cache-Control", "private, no-store");
    return previewRes;
  }
  // GLOBAL Faz 1: /de ve /en locale yüzeyleri legacy redirect/location
  // resolver'larına GİRMEZ (kanun: locale path'leri yutulmamalı).
  if (isGlobalLocalePath(req.nextUrl.pathname)) {
    /* EK (GLOBAL LOCALE 301) — ADDITIVE: locale ürün/kategori slug'ı değişince eski
       adres (/de/produkt/<eski-slug>) 404'e düşüyordu. Yönetilen yönlendirme haritası
       (GET /api/public/redirects) artık locale yollarını da taşır; burada YALNIZ tam
       yol eşleşmesine bakılır — legacy kurallar locale yollarına hâlâ GİRMEZ ve kayıt
       yoksa istek bugünkü gibi hemen devam eder. Hedef istek yoluyla aynıysa, site
       dışına çıkıyorsa ya da zincirin herhangi bir yerinde çevrim varsa yönlendirilmez;
       zincir (A→B→C) tek adımda nihai hedefe gider
       (lib/managed-redirects.ts::managedLocaleFinalTarget). Kod kayıttan gelir (varsayılan
       301 = kalıcı); sorgu dizesi (gclid, ?category, ?page) korunur.
       FAIL-OPEN + UCUZ: harita süreç içinde 5 dk önbelleklidir (TR yollarıyla aynı harita).
       Süresi dolunca locale isteği BEKLEMEZ — eldeki haritayla karar verilir, yenileme arka
       planda (waitUntil) yapılır; yalnız süreçte hiç harita yokken beklenir (en çok 1,5 sn).
       API erişilemezse/yavaşsa null döner → yönlendirme atlanır, sayfa çizilir. */
    const localeManaged = await resolveManagedLocaleRedirect(req.nextUrl.pathname, (refresh) => event?.waitUntil(refresh));
    if (localeManaged) {
      const target = new URL(localeManaged.to, req.nextUrl.origin);
      target.search = req.nextUrl.search;
      return NextResponse.redirect(target, localeManaged.code);
    }
    /* EK (14 Eki 2026 — İSTANBUL TİCARİ URL): ticari adres açık dilde eski /<dil>/istanbul[/ilçe[/mahalle]] → tek adım
       301 → /<dil>/<ticari-slug>; kapalı dilde ticari adres → eski adres (geri alma). Yalnız o dilde YAYINDAKİ
       (approved + indexable) anahtarlar yönlendirilir (301 → 404 yok). Yönetilen yönlendirmeden SONRA bakılır.
       Bayrak boşken yalnız ticari slug kalıbındaki tek segmentli yollar (ör. /en/flower-delivery-…-istanbul) envantere
       bakar (geri alma); diğer tüm locale istekleri ağ isteği yapmadan bugünkü gibi devam eder (commercialRedirect.ts). */
    const commercial = await resolveCommercialRedirect(req.nextUrl.pathname, (refresh) => event?.waitUntil(refresh));
    if (commercial) {
      const target = new URL(commercial, req.nextUrl.origin);
      target.search = req.nextUrl.search;
      return NextResponse.redirect(target, 301);
    }
    return NextResponse.next();
  }
  /* EK (DÖNGÜ GUARD) — ADDITIVE: gelen yol, onaylı bir yönetilen 301'in HEDEFİ
     ise o yol canlı bir sayfadır; legacy kurallar onu yutmamalı. Aksi halde
     "/il → /il-cicekci" ile legacy "/il-cicekci → /il" birbirini kovalar
     (ERR_TOO_MANY_REDIRECTS). Legacy listelerden hiçbir şey silinmedi.
     FAIL-SAFE: API erişilemezse false → bugünkü davranış birebir sürer. */
  /* MALTEPE AİLESİ: taşınan ilçe/mahalle adresleri (/maltepe-cicek-siparisi, /maltepe/{x}-cicek-siparisi) ve
     sayfalamaları (/sayfa/N) yönetilen 301'in HEDEFİDİR → isManagedRedirectTarget muafiyeti kapsar. */
  /* EK (YER SAYFALARI, 27 Eki 2026): /hastaneye-cicek-gonderimi, /otele-…, /fuara-…, /camiye-celenk-…, /avmye-… ve alt
     sayfaları yeni canlı sayfalardır (lib/placePages.ts); "-cicek-" içeren tek parçalı eski URL kuralı (resolveMidCicek)
     bunları ana sayfaya 301'liyordu. Yalnız bu 5 ailede legacy kurallar çalışmaz; yönetilen 301'ler aynen geçerli. */
  const legacyMuaf = isPlacePagePath(req.nextUrl.pathname) || await isManagedRedirectTarget(req.nextUrl.pathname);
  /* EK (ÖZEL GÜN "-cicekleri") — next.config.js'ten TAŞINDI (bkz.
     legacy-recovery.ts::resolveCicekleriLegacy). Config katmanı middleware'den
     ÖNCE çalıştığı ve statik olduğu için operatör onaylı yönetilen 301'i
     eziyordu: /masa-cicekleri → 308 /kategori/masa → 404, oysa onaylı hedef
     /kategori/nikah-masasi-cicekleri (200).
     Kural zincirin BAŞINDA kalır (config'teki yeriyle aynı sıra); tek fark:
     adres yönetilen bir 301'in KAYNAĞI ya da HEDEFİ ise devreye girmez. */
  const cicekleriTarget = resolveCicekleriLegacy(req.nextUrl.pathname);
  if (cicekleriTarget && !legacyMuaf && !(await resolveManagedRedirect(req.nextUrl.pathname))) {
    return NextResponse.redirect(new URL(cicekleriTarget, req.nextUrl.origin), 308);
  }
const sayfaTarget = legacyMuaf ? null : resolveSayfaLegacy(req.nextUrl.pathname);
  if (sayfaTarget) {
    return NextResponse.redirect(new URL(await flattenManagedTarget(sayfaTarget), req.nextUrl.origin), 301);
  }
  // EK (KATEGORİ KONUM KURTARMA): /kategori/{il}-{ilce}-cicek-yolla → /il/ilce 301.
  // Yalnızca konum çözülürse yönlendirir; gerçek kategori sayfaları etkilenmez.
  const kategoriTarget = legacyMuaf ? null : resolveKategoriLegacy(req.nextUrl.pathname);
  if (kategoriTarget) {
    return NextResponse.redirect(new URL(await flattenManagedTarget(kategoriTarget), req.nextUrl.origin), 301);
  }
  /* EK (LEGACY MAHALLE TAŞINMASI) — ADDITIVE, tek hop 301.
     10 Mayıs 2026 migration'ında eksik kalan EXACT mahalle taşınması: 70.132
     doğrulanmış "eski URL -> bugünkü mahalle URL'i" çifti.
     Neden aşağıdaki resolveLegacyLocation YETMİYOR: o, eski slug'daki parantezli
     köy adını atıyor ("cakmak-mahallesi-(akdurak-koyu)"), bugünkü slug ise onu
     KORUYOR ("cakmak-mah-akdurak-koyu"). Ölçüldü: 70.132 kaydın 28.133'ü ilçe
     sayfasına düşüyordu. Sözlük 5,9 MB olduğu için bundle'a gömülemez; bu yüzden
     managed-redirects ile aynı desende public uç + TTL önbellek kullanılır.
     SIRA: mevcut tüm kurallar (yönetilen 301 muafiyeti, -cicekleri, sayfa,
     kategori) ÖNCE çalışır — hiçbiri değişmedi. Burada yalnız sözlükte BİREBİR
     karşılığı olan yollar yakalanır; tahmin üretilmez.
     FAIL-SAFE: API erişilemezse null döner ve istek bugünkü davranışıyla
     (ilçe sayfasına 301) devam eder. */
  const legacyMahalle = legacyMuaf
    ? null
    : await resolveLegacyNeighborhoodRedirect(req.nextUrl.pathname);
  if (legacyMahalle) {
    return NextResponse.redirect(new URL(await flattenManagedTarget(legacyMahalle), req.nextUrl.origin), 301);
  }
  const legacyLocation: LegacyLocationResult = legacyMuaf
    ? { matched: false }
    : resolveLegacyLocation(req.nextUrl.pathname);
  if (legacyLocation.matched && legacyLocation.destination) {
    // EK (MALTEPE AİLESİ): hedef yönetilen bir 301'in kaynağıysa (ör. /istanbul/maltepe) tek adımda nihai adrese gider (301→301 zinciri YOK).
    return NextResponse.redirect(
      new URL(await flattenManagedTarget(legacyLocation.destination), req.nextUrl.origin),
      301,
    );
  }
  // "-cicek-ID" hem eski konum hem kategori biçiminde kullanılmış. Gerçek bir
  // konum hedefi bulunamadığında yalnız mevcut kategori envanterinde birebir
  // karşılığı varsa kategoriye yönlendir.
  if (
    legacyLocation.matched &&
    !legacyLocation.destination &&
    legacyLocation.suffix === "cicek"
  ) {
    const categorySlug = `${legacyLocation.normalizedBase}-cicek`;
    if (categorySlugs.has(categorySlug)) {
      return NextResponse.redirect(
        new URL(await flattenManagedTarget(`/kategori/${categorySlug}`), req.nextUrl.origin),
        301,
      );
    }
  }
  // EK (ÖZEL GÜN ESKİ ADRES): /kadinlar-gunu-cicek-siparisi gibi eski kategori adresleri
  // konum bulunamayınca ana sayfaya düşüyordu; taban gerçek bir kategoriyse oraya gider.
  if (legacyLocation.matched && !legacyLocation.destination) {
    const occasionTarget = occasionCategoryTarget(legacyLocation.normalizedBase, legacyLocation.suffix, (s) => categorySlugs.has(s));
    if (occasionTarget) {
      return NextResponse.redirect(new URL(await flattenManagedTarget(occasionTarget), req.nextUrl.origin), 301);
    }
  }
  // EK (kurtarma): Konum eşleşti ama whitelist'te yayınlanmış hedef yok.
  // Doğal 404'e düşmek yerine güvenli konum hedefine 301 (il sayfası ya da
  // /urunler). Backend il/ilçe sayfalarını yayınlayıp whitelist genişleyince
  // bu URL'ler otomatik olarak yukarıdaki /il/ilce dalından geçer.
  // EK (13 Eki 2026 — İSTANBUL ESKİ SEMT/MAHALLE): il önekisiz eski İstanbul mahalle adresi (/levent-cicekci-41,
  // /gaziosmanpasa-fevzi-cakmak-cicek) ana sayfaya düşmeden önce KESİN eşdeğerine (tek eşleşme) tek adımda gider.
  // Eşleşme yoksa / belirsizse null → aşağıdaki mevcut davranış birebir (lib/managed-redirects.ts).
  if (legacyLocation.matched && !legacyLocation.destination && legacyLocation.normalizedBase) {
    const istanbulNbh = await resolveIstanbulLegacyNeighborhood(legacyLocation.normalizedBase);
    if (istanbulNbh) return NextResponse.redirect(new URL(istanbulNbh, req.nextUrl.origin), 301);
  }
  if (legacyLocation.matched && !legacyLocation.destination) {
    return NextResponse.redirect(
      new URL(locationFallback(legacyLocation.normalizedBase), req.nextUrl.origin),
      301,
    );
  }
  // EK (kurtarma): "{il}-cicek-{ilce}-{id}" ortada-cicek formatı. Ana resolver
  // soneki sonda aradığı için bunu kaçırır; burada güvenli konuma çözülür.
  const midCicek = legacyMuaf ? null : resolveMidCicek(req.nextUrl.pathname);
  if (midCicek) {
    return NextResponse.redirect(new URL(await flattenManagedTarget(midCicek), req.nextUrl.origin), 301);
  }
  // Konum kalıbına girmeyen eski "/kategori-slug-123" adreslerini korur.
  // GUARD: hedef kategori gerçekten yoksa var olmayan kategoriye 301 verilmez
  // (301→404 zinciri engellenir); güvenli hedefe (/urunler) düşülür.
  if (!legacyMuaf && !legacyLocation.matched) {
    const legacyCategory = req.nextUrl.pathname.match(/^\/([a-z0-9-]+)-\d+\/?$/);
    if (legacyCategory) {
      return NextResponse.redirect(
        new URL(await flattenManagedTarget(guardedCategoryTarget(legacyCategory[1])), req.nextUrl.origin),
        301,
      );
    }
  }
  // EK (YÖNETİLEN YÖNLENDİRME): AI Merkezi'nde onaylanmış 301'ler.
  // EN SONDA bakılır — yukarıdaki hiçbir kural tutmadıysa. Mevcut kurallar
  // her zaman önceliklidir ve davranışları değişmemiştir.
  // API erişilemezse/yavaşsa null döner ve istek bugünkü gibi devam eder.
  const managed = await resolveManagedRedirect(req.nextUrl.pathname);
  if (managed) {
    // EK (SORGU DİZESİ KORUNUR): yönetilen 301 isteğin sorgu dizesini (gclid, utm_* …) hedefe taşır.
    // Önceden düşüyordu: slug'ı değişen bir sayfaya giden reklam tıklaması yönlendirmede `gclid`'i
    // (tıklama ilişkilendirmesi) kaybediyordu. Hedef yol ve durum kodu aynen kayıttan; sorgusuz
    // istekte Location bugünküyle bayt bayt aynıdır.
    // EK (İKİ SINIR — lib/managed-redirects.ts managedRedirectSearch): hedef site içi güvenli bir yol
    // değilse ("//dış-site") sorgu TAŞINMAZ (tıklama kimliği üçüncü hosta verilmez; yönlendirme önceki
    // hâliyle aynı); `page` parametresi TAŞINMAZ (birleştirilen kategoride hedefte olmayan bir sayfaya
    // 301 → 404 zinciri kurulmaz; hedefin 1. sayfasına inilir — önceki davranış).
    const target = new URL(managed.to, req.nextUrl.origin);
    target.search = managedRedirectSearch(managed.to, req.nextUrl.search);
    return NextResponse.redirect(target, managed.code);
  }
  // EK (GSC 404 KURTARMA, 23 Eki 2026): başında /urun/ olmayan ürün adresi (dışarıda paylaşılmış
  // eski kök linkler). Yalnız tek segmentli ≥3 kelimelik slug ve API'de AYNI slug'la aktif ürün
  // varsa 308; sorgu dizesi (gclid, utm_*) yönetilen 301'lerle aynı süzgeçten geçer. En sonda bakılır; API yanıt vermezse istek
  // bugünkü gibi devam eder (lib/rootProductRedirect.ts).
  // EK (14 Ara 2026): /urun/<Büyük-Harfli> (eski .html adreslerinden) → küçük harfli aktif ürün 301 (lib/rootProductRedirect.ts).
  const upperProduct = await resolveUppercaseProductRedirect(req.nextUrl.pathname);
  if (upperProduct) {
    const target = new URL(upperProduct, req.nextUrl.origin);
    target.search = managedRedirectSearch(upperProduct, req.nextUrl.search);
    return NextResponse.redirect(target, 301);
  }
  const rootProduct = await resolveRootProductRedirect(req.nextUrl.pathname);
  if (rootProduct) {
    const target = new URL(rootProduct, req.nextUrl.origin);
    target.search = managedRedirectSearch(rootProduct, req.nextUrl.search);
    return NextResponse.redirect(target, 308);
  }

  const res = NextResponse.next();
  const isPreview = req.nextUrl.pathname === "/onizleme";
  if (!SITE_INDEXABLE || isPreview) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  if (isPreview) {
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("Cache-Control", "private, no-store");
  }
  return res;
}
export const config = {
  matcher: [
    "/onizleme",
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|sitemaps|checkout|sepet|hesabim|giris|siparis-takibi|siparis-takip|.*\\..*).*)",
    /* EK (ÖZEL GÜN "-cicekleri") — DAR KAPSAM.
       Kural next.config.js'ten middleware'e taşındığı için bu sınıfın middleware'e
       ULAŞMASI gerekiyor. Yukarıdaki genel dışlama listesi önekleri SINIR OLMADAN
       eşliyor: "sepette-aranjmanlar-cicekleri" adresi "sepet" token'ına takılıp
       middleware'e hiç ulaşmıyordu (308 -> 404 regresyonu).
       Genel matcher semantiği DEĞİŞMEDİ; yalnız "-cicekleri" ile biten TEK SEGMENTLİ
       yollar ek olarak kapsanır — taşınan kuralın kendi kalıbıyla birebir aynı
       karakter sınıfı ([a-z-]+). Gerçek /sepet, /sepet/..., /checkout, /giris,
       /hesabim, /siparis-takibi rotaları bu kalıba uymadığı için etkilenmez.
       Genel önek dışlaması (sepet/giris/hesabim...) bu PR'da ELE ALINMIYOR. */
    "/:slug([a-z-]+)-cicekleri",
    "/:slug([a-z-]+)-cicekleri-:id(\\d+)",
  ],
};
