import type { Metadata } from "next";
import { htmlLangForPath } from "@/lib/htmlLang";
import { currentRequestPath } from "@/lib/requestPath";
import type { ReactNode } from "react";
import Script from "next/script";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer, type FooterBrand } from "@/components/Footer";
import { resolveSiteIdentity } from "@/lib/siteIdentity";
import { MemberNewsletterBand } from "@/components/MemberNewsletterBand";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { TelegramButton } from "@/components/TelegramButton";
import { ScrollToTopButton } from "@/components/ScrollToTopButton";
import { ConciergeLauncher } from "@/components/concierge/ConciergeLauncher";
import { resolveTelegram } from "@/lib/telegramContact";
import { AdsWhatsAppRef } from "@/components/AdsWhatsAppRef";
import { ConsentManager } from "@/components/consent/ConsentManager";
import { LocaleCommerceFooterGate } from "@/components/LocaleCommerceFooter";
import { VisitPageTracker } from "@/components/analytics/VisitPageTracker";
import { NewMemberPopup } from "@/components/consent/NewMemberPopup";
import { DeliveryAddressPopup } from "@/components/delivery/DeliveryAddressPopup";
import { DeliveryLocationBadge } from "@/components/delivery/DeliveryLocationBadge";
import { ChromeGate } from "@/components/global/ChromeGate";
import { EcommerceViewItemTracker } from "@/components/analytics/EcommerceViewItemTracker";
import { EcommerceCartViewTracker } from "@/components/analytics/EcommerceCartViewTracker";
import { EcommerceCheckoutTracker } from "@/components/analytics/EcommerceCheckoutTracker";
import { EcommercePaymentInfoTracker } from "@/components/analytics/EcommercePaymentInfoTracker";
import { BreadcrumbSchemaTracker } from "@/components/analytics/BreadcrumbSchemaTracker";
import { CategoryImageEnhancer } from "@/components/CategoryImageEnhancer";
import { CartProvider } from "@/lib/cart";
import { I18nProvider } from "@/lib/i18n";
import { CurrencyProvider } from "@/lib/currency";
import { getCategoryTree, getCategoryNav, flattenCategories } from "@/lib/categories";
import { buildHeaderMenu } from "@/lib/headerNav";
import { getPublishedHomepage } from "@/lib/homepage";
import { resolveSeason, seasonCssVars, type ResolvedSeason } from "@/lib/seasonTheme";
import { sitePalette, withSitePalette } from "@/lib/sitePalette";
import { indexRobots, SITE_URL } from "@/lib/site-config";

const GTM_ID = "GTM-54FJNMT2";

// EK (PERF, 9 Eyl 2026): app/globals.css ilk satırındaki Google Fonts @import
// URL'sinin BİREBİR kopyası (lib/fontPreload.test.ts eşitliği korur). Aşağıda
// <head> içinde preconnect + preload olarak verilir; @import çözümlendiğinde
// tarayıcı önceden inen aynı yanıtı kullanır → çift istek YOK, font token'ları
// ve globals.css DEĞİŞMEDİ.
const GOOGLE_FONTS_CSS_URL =
  "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,300;1,9..144,400;1,9..144,600&family=Manrope:wght@300;400;500;600;700&family=DM+Sans:wght@600;700;800&display=swap";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "ÇiçekYolla",
  title: {
    default: "ÇiçekYolla | Online Çiçek Siparişi",
    template: "%s | ÇiçekYolla",
  },
  description:
    "Maltepe atölyemizden premium çiçek tasarımları. İstanbul'da aynı gün teslimat, Türkiye genelinde 1–3 iş günü kargo.",
  authors: [{ name: "ÇiçekYolla", url: SITE_URL }],
  creator: "ÇiçekYolla",
  publisher: "ÇiçekYolla",
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: "ÇiçekYolla",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "ÇiçekYolla — Premium Çiçekçi",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/twitter-image"],
  },
  robots: indexRobots(),
};

// TEK KAYNAK: layout kategori ağacını getCategoryTree (React cache) ile bir kez çeker;
// Header (mega menu + mobil) ve Footer aynı canlı veriden beslenir. İkinci liste YOK.
// Ağaç yoksa/boşsa bileşenler kendi hardcoded fallback'ine düşer (site ayakta kalır).
export default async function RootLayout({ children }: { children: ReactNode }) {
  let menu: Record<string, import("@/lib/headerNav").MegaGroup> | undefined;
  let nav: { name: string; href: string }[] = [];
  let footerNav: ReturnType<typeof getCategoryNav> = [];
  let search: { name: string; href: string }[] = [];
  let footerBrand: FooterBrand | undefined;
  let headerColors: { bg: string; text: string; promoBar: string } | undefined;
  // Telegram: aynı yayın sürümü hero.config (Admin) → TR + 13 dil. Okunamazsa yedek @cicekyolla.
  let telegram = resolveTelegram(null);
  // TEMA & SEZON (25 Eki 2026): yayındaki season_theme bölümü. Tema yok/pasif/tarih dışı → null,
  // <html>'e HİÇBİR sezon özniteliği/değişkeni basılmaz → site birebir bugünkü.
  let season: ResolvedSeason | null = null;
  try {
    const tree = await getCategoryTree();
    const built = buildHeaderMenu(tree);
    menu = Object.keys(built.menu).length > 0 ? built.menu : undefined;
    // Mobil drawer = desktop header ile AYNI curated set (tutarlılık).
    nav = Object.keys(built.menu).map((label) => ({ name: label, href: built.menu[label].href }));
    footerNav = getCategoryNav(tree); // footer: tüm root'lar
    search = flattenCategories(tree).map((c) => ({ name: c.name, href: c.href })); // search: tüm ağaç
  } catch {
    menu = undefined; nav = []; footerNav = []; search = [];
  }
  try {
    const homepage = await getPublishedHomepage();
    season = resolveSeason(homepage?.sections);
    const heroConfig = homepage?.sections.find((section) => section.type === "hero")?.config;
    telegram = resolveTelegram(heroConfig);
    if (heroConfig) {
      footerBrand = {
        logoUrl: typeof heroConfig.logo_url === "string" && heroConfig.logo_url.trim() ? heroConfig.logo_url : undefined,
        logoAlt: typeof heroConfig.logo_alt === "string" ? heroConfig.logo_alt : "ÇiçekYolla",
        logoTagline: typeof heroConfig.logo_tagline === "string" ? heroConfig.logo_tagline : "Premium Çiçekçi",
        contactPhone: typeof heroConfig.contact_phone === "string" && heroConfig.contact_phone.trim() ? heroConfig.contact_phone : "0507 441 34 74",
        contactEmail: typeof heroConfig.contact_email === "string" && heroConfig.contact_email.trim() ? heroConfig.contact_email : "info@cicekyolla.com.tr",
        // TEK DAMAR (25 Eyl 2026): footer'ın adresi, WhatsApp'ı ve çalışma saati de aynı hero.config'ten (iletişim sayfası + Google şeması ile aynı).
        identity: resolveSiteIdentity(heroConfig),
      };
      headerColors = {
        bg: typeof heroConfig.header_bg_color === "string" ? heroConfig.header_bg_color : "#0f0a1f",
        text: typeof heroConfig.header_text_color === "string" ? heroConfig.header_text_color : "#f0f0f0",
        promoBar: typeof heroConfig.promo_bar_color === "string" ? heroConfig.promo_bar_color : "#7c3aed",
      };
    }
  } catch {
    footerBrand = undefined;
    headerColors = undefined;
  }

  const navOrUndef = nav.length > 0 ? nav : undefined;
  const footerOrUndef = footerNav.length > 0 ? footerNav : undefined;

  // TEK LOGO KAYNAĞI: header ve footer AYNI CMS logo dosyasını gösterir.
  // Ne filtre, ne karartma, ne ayrı dosya — yüklediğin ne ise o görünür.
  // Header ve footer artık AYNI tonda (#2A1B3D), yani logo tek renk duruşuyla
  // iki yerde de okunur. Zemin değişse bile logo rengi değişmez.

  // EK (SAYFANIN DİLİ — SUNUCUDA): <html lang / dir> isteğin yolundan kurulur (13 dil sayfası kendi dilini,
  // Arapça dir="rtl" basar; Türkçe yollar aynen lang="tr"). Yol Next'in çizim deposundan PASİF okunur —
  // headers() / cookies() kullanılmaz, rotaların statik / ISR kararı değişmez (lib/requestPath.ts). Yol
  // okunamazsa "tr" (önceki davranış); aşağıdaki cy-lang-dir betiği istemcide aynı değeri kurmayı sürdürür.
  const htmlLang = htmlLangForPath(currentRequestPath());

  // SİTE PALETİ (26 Eki 2026): CY_SITE_PALETTE=pudra iken yalnız TR sayfalarında Pudra, yayındaki
  // sezon temasının yerini alır (lib/sitePalette.ts). Kapalıyken season aynen kalır → site bugünkü gibi.
  const palette = htmlLang.lang === "tr" ? sitePalette() : null;
  season = withSitePalette(season, palette);

  const seasonVars = season?.theme ? seasonCssVars(season.theme) : null;
  const htmlStyle = headerColors || seasonVars ? {
    ...(headerColors ? {
      "--header-bg-color": headerColors.bg,
      "--header-text-color": headerColors.text,
      "--promo-bar-color": headerColors.promoBar,
    } : {}),
    ...(seasonVars ?? {}),
  } as React.CSSProperties : undefined;

  return (
    <html lang={htmlLang.lang} dir={htmlLang.dir} suppressHydrationWarning style={htmlStyle}
      data-season={season?.theme ? season.theme.id : undefined}
      data-density={season && season.density !== "current" ? season.density : undefined}
      data-palette={palette ?? undefined}>
      <head>
        {/* EK (PERF, 9 Eyl 2026): ölçüm — Google Fonts CSS'i yalnız ana CSS
            (~24 KB br) indikten sonra @import ile keşfediliyordu; FCP bu seri
            zinciri (CSS → fonts.googleapis.com → fonts.gstatic.com) bekliyordu.
            preconnect bağlantıları HTML ayrıştırılırken açar, preload aynı URL'yi
            hemen ister. Tüm rotalarda geçerli; görsel çıktı birebir aynı. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preload" as="style" href={GOOGLE_FONTS_CSS_URL} />
        {/*
          Google Consent Mode v2 — GTM'DEN ÖNCE çalışmak ZORUNDA.
          Ziyaretçinin kaydı yoksa privacy-safe: analytics + reklam sinyalleri "denied".
          Kaydı varsa (cy_cookie_prefs) default doğrudan o tercihle kurulur, böylece
          refresh sonrası da aynı consent durumu oluşur.
          Kullanıcı seçim yaptığında ConsentManager 'consent update' gönderir.
          GTM container (GTM-54FJNMT2) ve mevcut dataLayer event'leri DEĞİŞMEDİ.
        */}
        {/* NOT: Şablon dizesinde "\/" kaçışı yutulur ("/^/(de|…" → SyntaxError: Unexpected
            token '?'); regex kaçışları "\\/" olarak yazılır, tarayıcıya "\/" ulaşır. */}
        <Script id="cy-lang-dir" strategy="beforeInteractive">
          {`(function(){try{var pm=/^\\/(de|en|fr|nl|it|es|pt|az|ru|ar|zh|ja|ko)(?:\\/|$)/.exec(location.pathname);var m=/(?:^|;[ ]*)cy_lang=([a-z]{2})/.exec(document.cookie);var l=pm?pm[1]:(m&&m[1]);if(l&&/^(tr|en|ar|zh|nl|de|it|ja|pt|ko|ru|es|az|fr)$/.test(l)){document.documentElement.lang=l;document.documentElement.dir=l==="ar"?"rtl":"ltr";}}catch(e){}})();`}
        </Script>
        <Script id="consent-mode-default" strategy="beforeInteractive">
          {`
            (function(){
              window.dataLayer = window.dataLayer || [];
              function gtag(){ window.dataLayer.push(arguments); }
              window.gtag = window.gtag || gtag;
              var a = "denied", m = "denied";
              try {
                var raw = window.localStorage.getItem("cy_cookie_prefs");
                if (raw) {
                  var p = JSON.parse(raw);
                  a = (p && p.analytics === true) ? "granted" : "denied";
                  m = (p && p.marketing === true) ? "granted" : "denied";
                }
              } catch (e) {}
              gtag("consent", "default", {
                ad_storage: m,
                ad_user_data: m,
                ad_personalization: m,
                personalization_storage: m,
                analytics_storage: a,
                functionality_storage: "granted",
                security_storage: "granted",
                wait_for_update: 500
              });
            })();
          `}
        </Script>
        <Script id="google-tag-manager" strategy="beforeInteractive">
          {`
            (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
            new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
            j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
            'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
            })(window,document,'script','dataLayer','${GTM_ID}');
          `}
        </Script>
      </head>
      <body>
        <I18nProvider>
        {/* Para birimi GÖSTERİMİ (TRY/USD/EUR). Dil sağlayıcısının İÇİNDE:
            varsayılan para birimi locale'den türer. Sunucu daima TRY render
            eder; hiçbir değeri ödeme/sipariş/analitik yoluna girmez. */}
        <CurrencyProvider>
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
          />
        </noscript>
        <EcommerceViewItemTracker />
        <BreadcrumbSchemaTracker />
        <CartProvider>
          <EcommerceCartViewTracker />
          <EcommerceCheckoutTracker />
          <EcommercePaymentInfoTracker />
          {/* GLOBAL VERSION 80: /de, /en … locale rotalarında TR kabuğu çizilmez;
              o sayfaların kabuğu lib/global/page.tsx → V80Shell'dir. TR'de AYNEN. */}
          <ChromeGate>
            <Header menu={menu} nav={navOrUndef} search={search.length > 0 ? search : undefined} brand={footerBrand} />
            {/* Hatırlanan teslimat yeri şeridi — adres seçilmemişse HİÇ çizilmez
                (ilk ziyaretçide görsel değişiklik yok). Kaynak: pendingDelivery. */}
            <DeliveryLocationBadge />
          </ChromeGate>
          {children}
        </CartProvider>
        <ChromeGate><MemberNewsletterBand /></ChromeGate>
        {/* GLOBAL VERSION 80: TR footer locale rotalarında çizilmez — orada footer
            V80Shell'in locale-aware alt bilgisidir. TR yollarında AYNEN (ChromeGate geçirir). */}
        {/* EK (11 Kas 2026): sepet/ödeme/takipte TR dışı dilde sade yerel alt bilgi; diğer her yerde <Footer> AYNEN. */}
        <ChromeGate><LocaleCommerceFooterGate identity={footerBrand?.identity}><Footer categories={footerOrUndef} brand={footerBrand} /></LocaleCommerceFooterGate></ChromeGate>
        {/* Yüzen WhatsApp + Telegram: ChromeGate DIŞINDA — TR ve Global 13 dilde görünür (WhatsApp Global'de
            vitrinin mevcut bağlantısı + dil etiketi; Telegram aynı Admin ayarı). Ürün sayfalarında WhatsApp
            sticky çubukta/panelde kalır. */}
        <WhatsAppButton />
        <TelegramButton {...telegram} />
        {/* "Yukarı çık": Telegram'ın üstünde, ~600px kaydırınca belirir (TR + 13 dil). */}
        <ScrollToTopButton />
        {/* Web AI Satış Danışmanı: Telegram aktifken SOL altta, pasifken sağda WhatsApp'ın üstünde; bayrak kapalıyken (varsayılan) hiçbir şey çizmez, SSR'da null. */}
        <ConciergeLauncher telegramEnabled={telegram.enabled} />
        {/* Görünmez: reklamdan gelen ziyaretçide wa.me bağlantılarına tıklama kimliğini ekler. */}
        <AdsWhatsAppRef />
        <ConsentManager />
        {/* Görünmez: panelin kendi ziyaretçi ölçümü (Checkout Analytics / Revenue Optimizer). */}
        <VisitPageTracker />
        <NewMemberPopup />
        <DeliveryAddressPopup />
        </CurrencyProvider>
        </I18nProvider>
        <CategoryImageEnhancer />
      </body>
    </html>
  );
}
