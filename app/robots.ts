import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site-config";
import { globalFilterDisallows } from "@/lib/global/robotsRules";

/* ============================================================================
   CICEKYOLLA PUBLIC — robots.txt
   Canlı kanonik domain üzerinden tüm public sayfaların taranmasına izin verir
   ve Google'a XML sitemap giriş noktasını bildirir.
   ============================================================================ */

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // EK (14 Ara 2026): 13 dilde kategori süzgeci (?category=) tarama tuzağı kapatılır; sayfalama açık (lib/global/robotsRules.ts).
        disallow: globalFilterDisallows(),
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
