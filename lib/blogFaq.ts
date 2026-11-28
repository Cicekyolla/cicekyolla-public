// lib/blogFaq.ts — blog içeriğinden SSS çıkarımı (ADDITIVE, 29 Kas 2026). SAF modül: ağ / Next yok
// (lib/blogFaq.test.ts). Admin'de birebir kopyası vardır (src/app/lib/blogFaq.ts) — editördeki
// "X soru algılandı" önizlemesi ile sitede basılan FAQPage AYNI kuraldan çıkar.
//
// Kalıp (yayındaki yazılarda zaten kullanılan):
//   ## Sık sorulan sorular
//
//   **Soru?**
//   Cevap metni.
//
// Bölüm bir sonraki "## " başlığında biter. Yalnız cevabı olan sorular alınır; metin sayfada
// GÖRÜNEN hâliyle (işaretleme temizlenmiş düz metin) verilir — sayfada olmayan soru üretilmez.

export type BlogFaqItem = { q: string; a: string };

/** Dil → SSS başlığı. Çeviri aracı (API blogTools.ts BLOG_FAQ_HEADING) başlığı birebir böyle yazar. */
export const BLOG_FAQ_HEADING: Record<string, string> = {
  tr: "Sık sorulan sorular",
  en: "Frequently asked questions", de: "Häufig gestellte Fragen", fr: "Questions fréquentes",
  nl: "Veelgestelde vragen", it: "Domande frequenti", es: "Preguntas frecuentes", pt: "Perguntas frequentes",
  az: "Tez-tez verilən suallar", ru: "Часто задаваемые вопросы", ar: "الأسئلة الشائعة",
  zh: "常见问题", ja: "よくある質問", ko: "자주 묻는 질문",
};

/**
 * Elle yazılmış yaygın biçimler. 29 Kas 2026'da yayındaki 55 TR + 377 Global yazının başlıkları
 * tarandı; SSS bölümü olarak kullanılan yazımların tamamı burada.
 */
const EXTRA_HEADINGS = [
  "Sık sorulanlar", "Sıkça sorulan sorular", "SSS", "FAQ", "FAQs", "Frequently asked questions (FAQ)",
  "Short FAQ", "Quick answers",
  "Questions fréquemment posées", "Foire aux questions", "Preguntas más frecuentes", "Preguntas rápidas",
  "Domande frequenti (FAQ)", "Häufige Fragen", "Perguntas mais frequentes", "Perguntas rápidas",
  "Qısa suallar və cavablar", "Qısa suallar",
  "Вопросы и ответы", "Частые вопросы", "Короткие ответы",
  "أسئلة شائعة", "أسئلة سريعة", "أسئلة قصيرة", "常見問題", "よくあるご質問",
];

function norm(s: string): string {
  return s
    .replace(/[*_`]/g, "")
    .replace(/İ/g, "i").replace(/I/g, "i").replace(/ı/g, "i")
    .toLowerCase()
    .replace(/[\s:：.?？!！]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADING_SET = new Set([...Object.values(BLOG_FAQ_HEADING), ...EXTRA_HEADINGS].map(norm));

/** Konu ekli başlıklar ("Häufige Fragen zur Blumenpflege"): bilinen başlık + boşluk ile başlayanlar. */
const HEADING_PREFIXES = [...HEADING_SET].filter((h) => h.length >= 10);

export function isFaqHeading(text: string): boolean {
  const n = norm(text);
  return HEADING_SET.has(n) || HEADING_PREFIXES.some((h) => n.startsWith(`${h} `));
}

/** İşaretlemeyi sayfada görünen düz metne indirir. */
export function plainText(s: string): string {
  return s
    .replace(/\[\[[^\]\n]*\]\]/g, "")
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const QUESTION_RE = /^\*\*([^*\n]+)\*\*\s*(.*)$/;

export function extractBlogFaq(content: string): BlogFaqItem[] {
  if (typeof content !== "string" || !content.includes("##")) return [];
  const items: BlogFaqItem[] = [];
  let inFaq = false;
  let cur: { q: string; a: string[]; open: boolean } | null = null;
  const push = () => {
    if (cur) {
      const q = plainText(cur.q);
      const a = plainText(cur.a.join(" "));
      if (q && a) items.push({ q, a });
    }
    cur = null;
  };

  for (const raw of content.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("## ")) {
      if (inFaq) { push(); break; }
      if (isFaqHeading(line.slice(3))) inFaq = true;
      continue;
    }
    if (!inFaq) continue;
    if (!line) {
      // Boş satır: cevabı başlamış soru kapanır; cevabı henüz yoksa bir sonraki paragraf cevaptır.
      if (cur && cur.a.length > 0) cur.open = false;
      continue;
    }
    const m = QUESTION_RE.exec(line);
    if (m) {
      push();
      cur = { q: m[1], a: m[2] ? [m[2]] : [], open: true };
      continue;
    }
    if (/^\[\[[^\]\n]*\]\]$/.test(line)) continue; // kısa kod cevap metni değildir
    if (cur && cur.open) cur.a.push(line.replace(/^[-•]\s+/, ""));
  }
  push();
  return items;
}

/** FAQPage JSON-LD. Soru yoksa null (boş yapı basılmaz). */
export function blogFaqJsonLd(items: BlogFaqItem[]): Record<string, unknown> | null {
  if (items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((it) => ({
      "@type": "Question",
      name: it.q,
      acceptedAnswer: { "@type": "Answer", text: it.a },
    })),
  };
}

/** Yazı için basılacak FAQPage: anahtar açık + en az bir soru. Aksi hâlde null → çıktı bugünküyle aynı. */
export function blogPostFaqJsonLd(post: { content: string; faqSchema?: boolean }): Record<string, unknown> | null {
  if (post.faqSchema !== true) return null;
  return blogFaqJsonLd(extractBlogFaq(post.content));
}
