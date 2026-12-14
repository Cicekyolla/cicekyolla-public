# Global (13 dil) İstanbul SEO Denetimi — 14 Aralık 2026

Kaynak: canlı site taraması (www.cicekyolla.com.tr), 13 dil sitemap'i, `cicekyolla-public` / `-api` / `-admin` kodu, Vercel ortam değişkenleri.
Örneklem: 13 dil × 60 İstanbul sayfası = 780 URL (il + ilçeler + otel/niyet sayfaları + 15 rastgele mahalle).
Yapılamayanlar: Search Console verisi (düşüş/yükseliş), Google sıralaması ve rakip SERP (bu ortamdan erişim yok).

## Envanter

| Alan | Dosya/Route | Mevcut durum | Sorun | Aciliyet | Önerilen geliştirme | Risk |
|---|---|---|---|---|---|---|
| Sunucu kapasitesi | `app/{dil}/[[...path]]` (force-dynamic), `lib/global/api.ts` (tüm okumalar `no-store`) | Tek istek 2–3 sn; 8 paralel istekte EN 38/60, RU 20/60 sayfa 45 sn+ zaman aşımı; 500/502/525 hataları | Googlebot paralel tarar → 5xx/timeout → tarama bütçesi düşer, sayfalar dizinden çıkar | 🔴 P0 | Referans verileri (envanter, ilçe listesi, katalog, 301 haritası, listeleme ayarı) için kısa TTL bellek önbelleği + `generateMetadata`/`Page` arası istek tekilleştirme; Cloudflare'de HTML için kısa `s-maxage` + `stale-while-revalidate` | Orta — önbellek; içerik değişmez |
| Sayfa ağırlığı | `lib/global/page.tsx`, vitrin/kategori şeridi | HTML ~850–950 KB, 121 görsel, 415 KB RSC yükü | Yavaş LCP, mobil Core Web Vitals | 🔴 P0 | Kategori yüzü listesini (30+ kategori, "Mother's Day" Aralık'ta) sınırla; vitrin kartı sayısını düşür | Düşük |
| URL geçişi | env `NEXT_PUBLIC_GLOBAL_COMMERCIAL_URL_LOCALES=en,de,fr,it,nl,es,pt,ru` | 14–15 Ekim'de 8 dilde ~8.100 URL tek seferde 301'lendi | Plan "yalnız EN 5 ilçe pilotu" diyordu; toplu taşıma + yavaş sunucu = olası trafik kaybının ana nedeni | 🟡 bilgi | **Geri alınmasın** (2 ay sonra geri dönüş ikinci bir göç olur). Kapasite düzeltilip sitemap'ler GSC'ye yeniden gönderilsin | Geri alma yüksek risk |
| Meta açıklama | DB `global_pages` (İstanbul il kaydı, 13 dil) | "Online florist for Istanbul, Istanbul", "伊斯坦布尔伊斯坦布尔", "イスタンブールイスタンブール", "إسطنبول، إسطنبول" | Şehir adı iki kez (en değerli sayfada) | 🔴 P0 | Admin → Global Merkezi'nde 13 kayıt düzeltilir (metinler aşağıda) | Düşük |
| RU yer adları | DB `global_pages` (ru) | H1'lerin 29/40'ında Türkçe harfli ad (Kadıköy, Büyük Çavuşlu) | Rus kullanıcı "Кадыкёй" arar; plan belgesi Kiril adı öneriyordu | 🟡 P1 | `docs/global-istanbul-url-gecis/ru-yer-adlari.csv` (40 il/ilçe hazır) ile başlık/H1/açıklamaya "Кадыкёй (Kadıköy)" | Düşük |
| Başlık/açıklama uzunluğu | DB `global_pages` | Title >60 karakter: DE 29/60, FR 30, NL 29, IT/ES/PT 27, RU 18/40. Açıklama >160: FR 37/60, AZ 23, DE 18 | Google keser, CTR düşer | 🟡 P1 | Şablonlar kısaltılır (marka ekiyle 60 sınırı) | Düşük |
| İnce/şablon içerik | 975 mahalle × 13 dil | RU denetimi: 39 ilçenin 39'u, mahallelerin tamamı 5 şablonun kopyası | 12.700 benzer sayfa → "Taranıyor – dizine eklenmedi" | 🟡 P1 | GSC'de gösterim almayan mahalleler için noindex,follow (verili karar) | Orta — GSC verisi gerekir |
| Blog | `locale-*.xml` | TR 66 yazı; global dillerde 37–40 | ~26 TR yazının çevirisi yok; AZ'de 3, EN'de 1 eksik; RU'da İngilizce slug | 🟢 P2 | Eksik çeviriler bloğ iş akışıyla | Düşük |
| hreflang / canonical | `lib/global/hreflang*.ts` | TR ↔ 13 dil + x-default, karşılıklı, self-canonical; eski adresler tek adım 301 | — | 🟢 çalışıyor | Dokunulmayacak | — |
| Sitemap | `/sitemaps/locale-*.xml` | 13 dilde ~1.910 URL, hreflang HTML'de | `lastmod` toplu 27 Ekim | 🟢 | — | — |

## Çalışan (dokunulmayacak)
- hreflang kümeleri (15 bağlantı, karşılıklı), canonical, tek adım 301, gclid korunması
- EN/DE/FR... H1 ve başlıklarda satış ifadesi (Flower Delivery Kadıköy, Blumen verschicken…)
- Robots / noindex yok (örneklemde yanlış noindex çıkmadı)

## Düzeltilecek meta açıklamalar (İstanbul il sayfası) — Admin → Global Merkezi → istanbul kaydı
Yalnız şehir adının ikinci tekrarı silindi; geri kalan metin canlıdakiyle aynı.

| Dil | Doğru meta açıklama |
|---|---|
| en | Online florist in Istanbul: fresh flowers, orchids and rose bouquets delivered the same day. Order online from abroad and add a card message. |
| ru | Онлайн-флорист в Стамбуле: свежие цветы, орхидеи и букеты роз с доставкой в тот же день. Закажите онлайн из-за границы и добавьте открытку. |
| de | Online-Florist für Istanbul: frische Blumen, Orchideen und Rosensträuße mit Lieferung am selben Tag. Online aus dem Ausland bestellen, mit Kartengruß. |
| fr | Fleuriste en ligne pour Istanbul : fleurs fraîches, orchidées et bouquets de roses livrés le jour même. Commandez en ligne depuis l'étranger, carte incluse. |
| nl | Online bloemist voor Istanbul: verse bloemen, orchideeën en rozenboeketten op dezelfde dag bezorgd. Bestel online vanuit het buitenland, met kaartje. |
| it | Fiorista online per Istanbul: fiori freschi, orchidee e mazzi di rose consegnati in giornata. Ordina online dall'estero e aggiungi un biglietto. |
| es | Floristería online para Estambul: flores frescas, orquídeas y ramos de rosas entregados el mismo día. Pide online desde el extranjero con tarjeta. |
| pt | Florista online para Istambul: flores frescas, orquídeas e ramos de rosas entregues no mesmo dia. Encomende online do estrangeiro com cartão. |
| az | İstanbul üçün onlayn çiçəkçi: təzə çiçəklər, orxideyalar və qızılgül buketləri eyni gün çatdırılır. Xaricdən onlayn sifariş edin, kart mesajı əlavə edin. |
| ar | بائع زهور أونلاين في إسطنبول: زهور طازجة وأوركيد وباقات ورد تُوصَل في نفس اليوم. اطلب أونلاين من الخارج وأضف رسالة بطاقة. |
| zh | 伊斯坦布尔在线花店：新鲜花束、兰花和玫瑰花束当日送达。可从海外在线下单并附上贺卡留言。 |
| ja | イスタンブールのオンライン花屋：新鮮な花、胡蝶蘭、バラの花束を当日お届け。海外からオンラインで注文し、メッセージカードを添えられます。 |
| ko | 이스탄불 온라인 꽃집: 신선한 꽃, 난초, 장미 꽃다발을 당일 배송합니다. 해외에서 온라인으로 주문하고 메시지 카드를 추가하세요. |

Not: Aynı şablon ilçe kayıtlarında doğru çalışıyor ("Şile, İstanbul"); hata yalnız il kaydında şehir = ilçe olduğu için.

## İlerleme (15 Ara 2026)
| Adım | Durum |
|---|---|
| P0 sunucu: eşzamanlı Global okumaları birleştirme | 🟢 public#358 merge 14 Ara 19:47Z. 15 Ara yük testi (8 paralel, 60'ar sayfa): EN 60/60, RU 60/60, DE 60/60 200; medyan 2,7 / 2,9 / 3,0 sn, p90 ≤ 4,3 sn, >10 sn = 0 (önce EN 38/60, RU 20/60 sayfa 45 sn+ zaman aşımı) |
| P0 tarama tuzağı: 13 dilde `?category=` robots kapatma | 🟢 public#359 merge 14 Ara 19:47Z |
| Sitemap yeniden gönderimi (13 dil) | 🟢 14 Ara GSC'de gönderildi, 13'ü "Başarılı" |
| Cloudflare HTML önbellek süresi | Mevcut kural zaten çalışıyor (~5 dk, tekrar istekte HIT). Kullanıcı kararı 15 Ara: olduğu gibi kalsın |
| İstanbul meta açıklaması 13 dil | 🟢 15 Ara Admin'den kaydedildi, canlıda doğrulandı |
| RU Kiril yer adları | 🟢 15 Ara: 38 ilçe başlık + açıklama ("Кадыкёй (Kadıköy)"); H1 dokunulmadı. Geri alma: `ru-kiril-geri-alma-2026-12-15.json`. Ek düzeltme 15 Ara: Adalar → "на Принцевы острова (Adalar)" + 15 ilçe açıklaması 141–153 karaktere indi (geri alma: `ru-aciklama-kisaltma-geri-alma-2026-12-15.json`) |
| Başlık/açıklama kısaltma | Plan: `PLAN-ADIM-5-8-2026-12-15.md` (tam sayım + basamaklar); 🟢 EN 10 sayfa pilotu 15 Ara canlı (5 kısa kuyruk + 5 kuyruksuz); ölçüm 22/29 Ara; geri alma `en-baslik-pilot-geri-alma-2026-12-15.json` |
| İnce mahalle sayfaları | Liste: `mahalle-0-gosterim-2026-12.csv` (11.485 URL, 60 günde 0 gösterim); karar bekliyor |
| Sayfa ağırlığı: ürün sayısı | Kullanıcı kararı 15 Ara: 50'de kalsın |
| Sayfa ağırlığı: 107 KB sözlük | Ertelendi: ayrı dal + PR, istemci anahtar analizi gerekir |
| Blog çevirileri | Plan + liste: `PLAN-ADIM-5-8-2026-12-15.md` §8 (66 TR yazı: 18 tam, 4 tek dil eksik, 44 karşılıksız) |
| api#372 (GSC servis token'ı) | Kullanıcı kararı: geri al → PR Cicekyolla/cicekyolla-api#373 açık, merge onayı bekliyor |
| Sitemap `lastmod` | Doğrulandı: `global_pages.updated_at` izliyor (RU: 15 Ara düzenlenen 39 kayıt Aralık tarihli, diğerleri Ağu–Kas) |

### Cloudflare ayarı (panel)
Caching → Cache Rules → global dil sayfaları için kural:
- Eşleşme: URI Path, şunlardan biriyle başlıyor: `/en/` `/ru/` `/de/` `/fr/` `/nl/` `/it/` `/es/` `/pt/` `/az/` `/ar/` `/zh/` `/ja/` `/ko/` ve Cookie'de oturum çerezi yok.
- Edge TTL: 10 dakika; "Serve stale content while revalidating" açık.
- Browser TTL: origin'e uy (değiştirme).
Etki: Googlebot isteklerinin çoğu origin'e inmeden önbellekten 0,2–0,4 sn'de döner. Admin değişikliği en geç 10 dk'da görünür; acil durumda Cloudflare'den "Purge by prefix".

## Eksik veri (karar için gerekli)
- İlçe/mahalle bazında düşüş/yükseliş: Admin'deki Search Console ekranı (`/api/admin/search-console/pages-export`) — ülke × sayfa, son 90 gün vs önceki 90 gün.
- Rakip sıralaması: GSC sorgu raporu veya manuel SERP kontrolü.
