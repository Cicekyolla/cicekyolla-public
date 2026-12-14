# Search Console analizi — Global (13 dil) + TR İstanbul (14 Aralık 2026)

Kaynak: Search Console `sc-domain:cicekyolla.com.tr`, Performans → Web, **son dönem 15 Eki–13 Ara 2026** ↔ **önceki 16 Ağu–13 Eki 2026** (60'ar gün). Veriler ekrandan okundu (CSV indirilmedi).
İlçe tabloları (13 dil, script çıktısı): [GSC-ANALIZ-2026-12-ilce-tablolari.md](GSC-ANALIZ-2026-12-ilce-tablolari.md) — `scripts/gsc-istanbul-analiz.py --compare`.

> **Yöntem uyarısı:** Filtresiz sayfa tablosu yalnız 1.565 satır veriyor ve gösterimin büyük kısmını kesiyor (EN filtresiz 829 gösterim, `/en/` filtresiyle 10,1 B). Bu raporda her dil `Sayfa: +cicekyolla.com.tr/{dil}/` süzgeciyle ayrı okundu (13 dil + `/istanbul` = 7.995 satır). Yine de GSC anonim sorguları düşer; "0 gösterim" sayıları üst sınırdır.

## 1. Özet (karar cümlesi)

- **Site geneli büyüyor:** tıklama 3,67 B → 4,73 B (+%29), gösterim 182 B → 211 B (+%16). Büyümenin başı `/abonelik` (40 → 837 tık) ve "çiçek aboneliği" sorguları.
- **13 dil:** gösterim 3–4 kat arttı (EN 2,42 B → 10,1 B; RU 1,09 B → 3,7 B), tıklama yerinde sayıyor (EN 30 → 48, RU 34 → 24). Ticari sorgularda ortalama konum **~25–45** (3.–5. sayfa). Sorun **dizine ekleme değil, sıralama**: 13 dil sitemap'inde URL'lerin %57–95'i dizinde.
- **TR İstanbul sayfaları düşüyor (Global göçten bağımsız):** `/istanbul/...` tık 223 → 174 (−%22), gösterim 18,7 B → 12,2 B (−%35). 39 ilçenin 26'sı 🔴. En sert: Maltepe −%86 gösterim (44 → 3 tık), Adalar −%84, Şişli −%74, Kadıköy/Şile −%70. Bu, 30 Kas "İstanbul ilçe SEO kaybı" ve 13 Ara "Kadıköy/Beşiktaş/Şişli 404" bulgularıyla aynı yönde; ayrı iş olarak ele alınmalı.
- **Ülke kaybı yok:** Türkiye dahil ilk 30 ülkenin hiçbirinde tık düşüşü yok (Almanya 32 → 39, İngiltere 9 → 27, ABD 7 → 21, Rusya 2 → 5).
- **Eski adresler:** `/xx/istanbul/...` altında 420 eski URL son 60 günde hâlâ 1.406 gösterim aldı (301 sonrası beklenen artık; büyük kısmı EN).

## 2. Dil özeti (filtreli, tüm dil sayfaları — GSC toplamları)

| Dil | Tık son | Tık önceki | Gösterim son | Gösterim önceki | Not |
|---|---|---|---|---|---|
| en | 48 | 30 | 10.100 | 2.420 | 🟢 görünürlük ×4, tık az |
| ru | 24 | 34 | 3.700 | 1.090 | 🔴 tık −%29, gösterim ×3 |
| az | 7 | 2 | 1.060 | 395 | 🟢 (blog yazısı ağırlıklı) |
| es | 5 | 2 | 962 | 305 | 🟢 |
| ar | 3 | 5 | 787 | 361 | 🟡 |
| ko | 0 | 0 | 764 | 192 | 🟡 tık yok |
| de | 6 | 4 | 753 | 422 | 🟡 |
| it | 5 | 1 | 731 | 391 | 🟢 |
| fr | 2 | 3 | 429 | 282 | 🟡 |
| zh | 1 | 0 | 367 | 166 | 🟡 |
| nl | 4 | 0 | 343 | 132 | 🟢 |
| pt | 0 | 0 | 318 | 108 | 🟡 tık yok |
| ja | 4 | 2 | 269 | 109 | 🟢 |
| **TR `/istanbul`** | **174** | **223** | **12.200** | **18.700** | 🔴 |

İstanbul ailesi (script, il + ilçe + mahalle, eski + yeni adres birleşik): EN gösterim 1.474 → 4.724, RU 712 → 2.145, DE 186 → 203; FR, IT, AZ, AR, ZH, JA, KO'da İstanbul gösterimi düştü (−%13 ile −%66 arası, mutlak sayılar 30–260).

## 3. İlçe durumu (EN / RU / DE / TR)

- **EN:** 🔴 2 ilçe, çoğunluk 🟢 (Şile 46 → 619, Pendik 90 → 537, Arnavutköy 80 → 451). Maltepe 🟡 (tık 5 → 1).
- **RU:** 🔴 3 ilçe; Maltepe tıkları 11 → 0 (RU'daki tık kaybının ana kaynağı). Gösterim çoğu ilçede arttı; ortalama konum 20–40.
- **DE:** 🔴 19 ilçe ama mutlak sayılar çok küçük (ilçe başına 2–22 gösterim); istatistiksel anlam yok.
- **TR (39 ilçe ailesi, `/istanbul/{ilçe}/…`):**

| İlçe | Tık son/önceki | Gösterim son/önceki | Δ | |
|---|---|---|---|---|
| maltepe | 3/44 | 218/1.581 | −%86 | 🔴 |
| adalar | 1/10 | 42/255 | −%84 | 🔴 |
| sisli | 3/9 | 151/577 | −%74 | 🔴 |
| kadikoy | 5/8 | 192/648 | −%70 | 🔴 |
| sile | 3/10 | 95/315 | −%70 | 🔴 |
| arnavutkoy | 5/4 | 253/631 | −%60 | 🔴 |
| silivri | 6/5 | 204/505 | −%60 | 🔴 |
| gaziosmanpasa | 5/7 | 159/372 | −%57 | 🔴 |
| pendik | 9/15 | 389/883 | −%56 | 🔴 |
| besiktas | 3/9 | 307/703 | −%56 | 🔴 |
| beylikduzu | 1/2 | 148/327 | −%55 | 🔴 |
| beykoz | 7/5 | 265/581 | −%54 | 🔴 |
| umraniye | 4/3 | 449/935 | −%52 | 🔴 |
| kartal | 4/7 | 348/697 | −%50 | 🔴 |
| fatih, bagcilar, sultanbeyli, sancaktepe, atasehir, kagithane, eyupsultan, bahcelievler, avcilar, basaksehir, uskudar, cekmekoy, gungoren | — | — | −%27 ile −%43 | 🔴 |
| esenyurt, sultangazi, bakirkoy, esenler, beyoglu, sariyer, buyukcekmece, bayrampasa, kucukcekmece, catalca | — | — | −%24 ile +%2 | 🟡 |
| tuzla | 8/2 | 398/252 | +%58 | 🟢 |
| zeytinburnu | 7/0 | 488/242 | +%102 | 🟢 |

TR il sayfası `/istanbul`: 0 → 13 tık, 181 → 1.330 gösterim (🟢).

## 4. En çok gösterim kaybeden 20 İstanbul mahalle sayfası (tüm diller)

| Sayfa | Tık son/önceki | Gösterim son/önceki |
|---|---|---|
| `/istanbul/umraniye/yukari-dudullu-mah` | 0/0 | 27/195 |
| `/istanbul/silivri/degirmenkoy-fevzipasa-mah` | 1/1 | 6/117 |
| `/istanbul/maltepe/findikli-mah` | 0/0 | 18/120 |
| `/istanbul/arnavutkoy/bolluca-mah` | 0/0 | 2/102 |
| `/istanbul/gaziosmanpasa/karadeniz-mah` | 0/1 | 2/92 |
| `/istanbul/uskudar/bulgurlu-mah` | 0/0 | 5/75 |
| `/en/istanbul/maltepe/kucukyali-merkez-mah` | 0/2 | 1/70 |
| `/istanbul/beykoz/kavacik-mah` | 0/1 | 2/68 |
| `/istanbul/umraniye/asagi-dudullu-mah` | 0/0 | 2/64 |
| `/istanbul/eyupsultan/alibeykoy-mah` | 0/1 | 11/68 |
| `/istanbul/adalar/heybeliada-mah` | 0/3 | 8/63 |
| `/istanbul/esenyurt/akcaburgaz-mah` | 0/1 | 18/72 |
| `/istanbul/sile/agva-merkez-mah` | 0/1 | 9/63 |
| `/istanbul/cekmekoy/omerli-mah` | 1/2 | 34/87 |
| `/istanbul/besiktas/etiler-mah` | 0/0 | 51/104 |
| `/istanbul/beylikduzu/kavakli-mah` | 0/0 | 15/67 |
| `/istanbul/atasehir/icerenkoy-mah` | 0/0 | 4/55 |
| `/istanbul/beyoglu/cihangir-mah` | 0/1 | 2/50 |
| `/istanbul/silivri/gumusyaka-mah` | 1/1 | 49/96 |
| `/istanbul/sariyer/zekeriyakoy-mah` | 0/1 | 13/60 |

19/20 TR sayfası; yabancı dil mahallelerinde kayıp yok denecek kadar az (zaten gösterimleri çok düşük).

## 5. Eski adreste kalan gösterim (`/xx/istanbul/…`, son 60 gün)

420 URL, toplam 1.406 gösterim. İlk 10: `/en/istanbul/bakirkoy/yesilkoy-mah` 65, `/en/istanbul/buyukcekmece` 57, `/en/istanbul/sariyer/sariyer-merkez-mah` 40, `/en/istanbul/kucukcekmece` 39, `/en/istanbul/pendik` 36, `/en/istanbul/kagithane/merkez-mah` 28, `/en/istanbul/besiktas/etiler-mah` 27, `/ru/istanbul/sariyer/zekeriyakoy-mah` 19, `/en/istanbul/bakirkoy/atakoy-2-5-6-kisim-mah` 18, `/ru/istanbul/besiktas` 18. Tam liste ilçe tablolarında "eski" sütunu. 301'ler tek adım (denetim raporu); Google'ın eski adresi bırakması sürüyor — müdahale gerekmez, 60 gün sonra tekrar bakılmalı.

## 6. Sorgular

- **Kazanılan:** "çiçek aboneliği" 12 → 666 tık (konum 15,6 → 3,1), "çiçek yolla" 247 → 367, "aylık/haftalık çiçek aboneliği", "mavi gül" 2 → 21.
- **Kaybedilen (TR):** "maltepe çiçek siparişi" 11 → 5, "maltepe çiçek yolla" 8 → 3, "maltepe çiçekçi" 9 → 5 (konum 15 → 13,1 ama gösterim 245 → 133) + çok sayıda il dışı ilçe "… çiçekçi" sorgusu (Van Muradiye, Savur, Kumluca…). Maltepe kaybı ilçe tablosuyla tutarlı.
- **Yabancı dil ticari sorgular:** hepsinde gösterim arttı, tık ~0. Konum: "flower delivery istanbul" 31,9 (1 tık / 65 gös), "istanbul flower delivery" 30,5, "same day flower delivery istanbul" 28,6, "send flowers to istanbul" 38,4, "доставка цветов стамбул" 31,4 (64 gös), "доставка цветов в отель стамбул" 29, "заказать цветы в стамбуле" 57 → 23,8. **"Blumen Istanbul"** ve **"livraison fleurs istanbul"** sorgu tablosunda yok (gösterim yok veya anonim).

## 7. Ülkeler

İlk 30 ülkenin hiçbirinde tık kaybı yok. Türkiye 3.545 → 4.478; Almanya 32 → 39 (gös 1.343 → 1.643); İngiltere 9 → 27; ABD 7 → 21; Hollanda 11 → 12; İsviçre 1 → 11; Azerbaycan 5 → 10; Fransa 7 → 10; İtalya 1 → 7; Rusya 2 → 5 (gös 118 → 626). Düşen tek kayda değer gösterim: Hindistan 347 → 202, Endonezya 178 → 101 (hedef pazar değil).

## 8. Tarama istatistikleri (son 90 gün, son güncelleme 13.12.2026)

- Toplam 1,71 Mn istek, ortalama yanıt 897 ms; yanıtlar: 200 %95, 404 %3, 301 %1, **5xx <%1 (6.420 istek)**.
- 5xx günlük grafikte tek büyük sıçrama: **5 Ara 2026 Cumartesi 2.711 istek**; diğer günler birkaç yüzün altında.
- **14 Ara sonrası (PR #358/#359) etkisi henüz görünmüyor** — rapor 13.12'de bitiyor. 17–18 Ara'da tekrar bakılmalı.

## 9. Dizine ekleme

Site geneli: dizinde 76,4 B, dizinde değil 103 B. Nedenler: noindex 36.747 · doğru canonical'lı alternatif 21.065 · 404 18.311 · **Tarandı–dizine eklenmedi 14.885** · yönlendirmeli 7.318 · **Keşfedildi–dizine eklenmedi 3.053** (doğrulama "Başarılı") · 4xx 454 · kopya 401 + 424 · **5xx 173** · robots 24 · soft 404 23 · yönlendirme hatası 14.

13 dil sitemap'i (gönderilen / dizinde / dizinde değil — Keşfedildi · Tarandı · 5xx):

| Dil | Gönderilen | Dizinde | Değil | Keşfedildi | Tarandı | 5xx |
|---|---|---|---|---|---|---|
| en | 1.912 | 1.570 | 342 | 230 | 108 | 0 |
| ru | 1.917 | 1.490 | 423 | 325 | 67 | 0 |
| de | 1.912 | 1.520 | 387 | 186 | 196 | 0 |
| fr | 1.912 | 1.540 | 368 | 248 | 113 | 0 |
| nl | 1.912 | 1.450 | 465 | 337 | 115 | 1 |
| it | 1.912 | 1.540 | 374 | 259 | 102 | 0 |
| es | 1.912 | 1.570 | 346 | 223 | 111 | 2 |
| pt | 1.912 | 1.460 | 447 | 285 | 143 | 0 |
| az | 1.909 | 1.810 | 100 | 92 | 1 | 0 |
| ar | 1.912 | 1.750 | 163 | 106 | 50 | 2 |
| zh | 1.912 | 1.640 | 270 | 243 | 15 | 0 |
| ja | 1.912 | 1.080 | 829 | 194 | 622 | 0 |
| ko | 1.912 | 1.680 | 235 | 208 | 4 | 0 |

("Dizinde" GSC'nin yuvarladığı değerdir: 1,57 B → 1.570.) JA dışında dizinleme sağlıklı; JA'da 622 "Tarandı – dizine eklenmedi" (kalite sinyali).

**Site haritaları:** 13 `locale-*.xml` 14 Ara 2026'da yeniden gönderildi; hepsi "Başarılı", 1.909–1.912 keşfedilen sayfa.

## 10. İnce mahalle sayfaları (Adım 6 girdisi)

Sitemap'teki yabancı dil İstanbul mahalle URL'lerinin son 60 günde **0 gösterim** alanları:

| Dil | Mahalle URL | 0 gösterim | Oran |
|---|---|---|---|
| en | 985 | 609 | %62 |
| ru | 985 | 677 | %69 |
| de | 985 | 896 | %91 |
| fr | 987 | 920 | %93 |
| nl | 985 | 934 | %95 |
| it | 985 | 948 | %96 |
| es | 990 | 879 | %89 |
| pt | 991 | 887 | %90 |
| az | 985 | 915 | %93 |
| ar | 985 | 912 | %93 |
| zh | 980 | 951 | %97 |
| ja | 985 | 959 | %97 |
| ko | 985 | 952 | %97 |
| **toplam** | **12.813** | **11.439** | **%89** |

Karar kullanıcıda (noindex,follow ya da içerik zenginleştirme). Not: EN/RU'da 300–375 mahalle gösterim alıyor; EN/RU'yu kapsam dışı bırakmak daha güvenli.

## 11. Rakip SERP gözlemi

- **Google (co.uk / .de / .fr, `pws=0`):** ilk sorguda "olağan dışı trafik" CAPTCHA'sı çıktı; CAPTCHA çözülmedi, Google SERP gözlemi **yapılamadı**. Konum verisi yalnız GSC'den (bölüm 6).
- **Yandex (yandex.ru, Moskova, "доставка цветов стамбул"):** ilk sayfadaki organik alan adları: istanbul.cyber-florist.ru, rus-buket.ru, istanbul.flowers-sib.ru, flowers-place.com, stambul.flomania24.ru, florist.ru, istanbul.de-la-flor.ru, floraexpress.ru, flomarket.com. **cicekyolla yok**; listede adı geçen rakiplerden (flowerartistanbul, turkeyflowersshop, sendflowerstoturkey, mondialflowers, Fleurop, Flowwow) hiçbiri görünmedi. Yandex'te Rus aracı/agregatör siteleri baskın.
- Diğer 4 sorgu (kadikoy / istanbul EN, Blumen DE, livraison FR): yapılamadı (Google CAPTCHA). Kullanıcının kendi tarayıcısında gizli pencereyle elle bakılabilir.

## 12. Sonuç ve öneri sırası

1. **TR İstanbul düşüşü en büyük gerçek kayıp** (−49 tık / 60 gün, Global'in toplam tık farkının ~3 katı). Global iş bununla karıştırılmamalı; 13 Ara SEO kazısındaki 404'ler (Kadıköy/Beşiktaş/Şişli) ve Maltepe pilotu ayrı incelenmeli.
2. Global'de sorun konum (~30). Kapasite düzeltmesi (#358) + Cloudflare önbelleği (Adım 3) tarama kalitesini artırır; içerik farklılaştırma (Adım 4–6) konumu etkiler.
3. 17–18 Ara: tarama istatistiklerinde 5xx ve yanıt süresine tekrar bak.

## 13. Adım 2–9 sonuçları (15 Aralık 2026)

| Adım | Mevcut durum | Risk | Uygulama | Sonuç |
|---|---|---|---|---|
| 2 İstanbul meta (13 dil) | Açıklamalar eski/kalıp | Düşük, tek alan | Admin API PUT, yalnız `meta_description` | 🟢 13 kayıt canlı; diğer alanlar değişmedi (okuma ile karşılaştırıldı); CF kopyası ~5 dk sonra yenilendi |
| 3 Cloudflare | Kural zaten var (~5 dk TTL) | Panel erişimi yok | — | Kullanıcı: olduğu gibi kalsın |
| 4 RU Kiril adlar | Başlıklarda Latin/Türkçe ad | Düşük; H1 korunur | 5 ilçe pilot → 33 ilçe | 🟢 38 ilçe canlı; ek düzeltme (15 Ara): Adalar başlık+açıklama "на Принцевы острова (Adalar)", 155'i aşan 15 ilçe açıklaması 141–153'e indi (yalnız son cümle / mahalle listesi kısaldı; iddia eklenmedi) |
| 5 Uzunluk | 10 dilde başlıkların %35–72'si > 60 | Toplu değişiklik | Plan + EN 10 sayfa pilot | 🟢 pilot canlı 15 Ara, `<title>` 10/10 doğrulandı; ölçüm 22/29 Ara |
| 6 İnce mahalle | 11.485 URL 0 gösterim | noindex geri dönüşü yavaş | Yalnız liste | `mahalle-0-gosterim-2026-12.csv`; karar bekliyor |
| 7 Sayfa ağırlığı | per_page 50, sözlük 107 KB | TR'yi de etkiler | — | per_page 50'de kalsın (kullanıcı); sözlük ertelendi |
| 8 Blog | 44 TR yazının çevirisi yok | Düşük | Yalnız plan | Plan dosyası §8 |
| 9 Teknik | api#372 açık kapı; yük testi; lastmod | Revert = deploy | PR açıldı, merge yok | api#373 açık; yük testi 180/180 200, p90 ≤ 4,3 sn; lastmod `updated_at` izliyor |

Sıradaki ölçüm: 17–18 Ara GSC tarama istatistikleri (14 Ara sonrası 5xx/yanıt süresi), 28 Ara dil özeti tekrar.
