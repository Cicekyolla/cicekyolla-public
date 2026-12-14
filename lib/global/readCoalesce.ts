// ============================================================================
// EK (14 Ara 2026 — GLOBAL KAPASİTE P0): Global yüzey okumalarında istek birleştirme.
//
// Sorun (canlı ölçüm, 14 Ara): tek istekte 2–3 sn açılan locale sayfaları 8 eşzamanlı
// istekte (Googlebot gibi) 45 sn+ zaman aşımı ve 500/502/525 veriyordu. Her render aynı
// paylaşılan uçları (envanter, katalog, ilçe listesi, vitrin paketi…) yeniden çekiyor;
// N paralel render = N kat API yükü.
//
// Çözüm (additive, sözleşme korunur):
//  • Aynı anda uçuştaki AYNI okuma tek fetch'e iner (singleflight) — tazelik kaybı SIFIR.
//  • Yalnız BAŞARILI yanıt GLOBAL_READ_FRESH_MS (10 sn) süreç içinde tutulur; hata/null tutulmaz.
//  • Ham gövde metni saklanır, her çağırana ayrı JSON.parse → paylaşılan nesne mutasyonu yok.
//  • Data Cache / revalidate YOK: fetch'ler no-store kalır (globalNoStore sözleşmesi).
//    Admin kaydının public'e yansıması en kötü 10 sn gecikir (önceden 0).
// ============================================================================

export const GLOBAL_READ_FRESH_MS = 10_000;
const MAX_ENTRIES = 1_000;

type Fresh = { at: number; text: string };

export interface ReadCoalescer {
  /** key için metni getirir; load() null dönerse sonuç saklanmaz. */
  read(key: string, load: () => Promise<string | null>): Promise<string | null>;
  clear(): void;
  size(): number;
}

export function createReadCoalescer(freshMs = GLOBAL_READ_FRESH_MS, now: () => number = Date.now): ReadCoalescer {
  const fresh = new Map<string, Fresh>();
  const inflight = new Map<string, Promise<string | null>>();
  return {
    read(key, load) {
      const hit = fresh.get(key);
      if (hit && now() - hit.at < freshMs) return Promise.resolve(hit.text);
      if (hit) fresh.delete(key);
      const pending = inflight.get(key);
      if (pending) return pending;
      const p = (async () => {
        try {
          const text = await load();
          if (text !== null && freshMs > 0) {
            if (fresh.size >= MAX_ENTRIES) {
              const oldest = fresh.keys().next().value;
              if (oldest !== undefined) fresh.delete(oldest);
            }
            fresh.set(key, { at: now(), text });
          }
          return text;
        } finally {
          inflight.delete(key);
        }
      })();
      inflight.set(key, p);
      return p;
    },
    clear() {
      fresh.clear();
    },
    size() {
      return fresh.size;
    },
  };
}

/** Süreç geneli tek örnek (Global yüzey okumaları). */
export const globalReads: ReadCoalescer = createReadCoalescer();
