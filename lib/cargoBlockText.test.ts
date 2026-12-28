import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargoBlockText, cargoNeighborhoodCopy } from "./cargoBlockText.ts";

test("İstanbul dışında eski taze çiçek kalıbı kargo ürünleriyle yazılır", () => {
  assert.equal(cargoBlockText("Patnos için taze çiçekler.", true), "Patnos için kargoyla gönderilebilen orkideler, saksı bitkileri ve yapay çiçekler.");
});

test("İstanbul ve elle yazılmış metin aynen kalır", () => {
  assert.equal(cargoBlockText("Kadıköy için taze çiçekler.", false), "Kadıköy için taze çiçekler.");
  for (const t of ["", "Patnos'a orkide gönderin.", "Van için taze çiçekler. Atölyemizde hazırlanır."]) assert.equal(cargoBlockText(t, true), t);
});

test("lokasyon sayfası kalıbı bağ eklemeden önce düzeltir", () => {
  const page = readFileSync(new URL("../app/[...slug]/page.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("cargoBlockText(block.text || '', cargoMode)"));
});

const hood = (over = {}) => ({
  page_type: "neighborhood", content_source: null as string | null, intro_html: null as string | null,
  body_blocks: [{ type: "paragraph", text: "Yerebakan Mahallesi bölgesine aynı gün taze çiçek teslimatı." }],
  faq: [] as unknown[], h1: "Yerebakan Mahallesi Çiçek Gönder", ...over,
});
const AI = { content_source: "ai-content", intro_html: "<p>Aynı gün teslimat</p>", faq: [{ q: "Aynı gün mü?", a: "Evet" }] };

test("İstanbul dışı mahallede aynı gün cümlesi kargo süresiyle yazılır", () => {
  const out = cargoNeighborhoodCopy(hood(), "/adana/feke/yerebakan-mah");
  assert.equal(out.body_blocks[0].text, "Yerebakan Mahallesi için orkide, saksı bitkisi ve yapay çiçek siparişleri kargoyla 1–3 iş gününde teslim edilir.");
  assert.equal(out.h1, "Yerebakan Mahallesi Çiçek Gönder");
});

test("İstanbul dışı mahallede onaysız AI tanıtımı ve soruları gösterilmez, kayıt değişmez", () => {
  const page = hood(AI);
  const out = cargoNeighborhoodCopy(page, "/adana/ceyhan/karakayali-mah");
  assert.equal(out.intro_html, null);
  assert.deepEqual(out.faq, []);
  assert.equal(page.faq.length, 1);
  assert.doesNotMatch(JSON.stringify(out), /aynı gün/i);
});

test("İstanbul, il/ilçe ve operatör onaylı metin aynen kalır", () => {
  const ai = hood(AI);
  for (const p of ["/istanbul/kadikoy/moda-mah", "/kadikoy/moda-cicek-siparisi"]) assert.equal(cargoNeighborhoodCopy(ai, p), ai);
  const district = hood({ ...AI, page_type: "district" });
  assert.equal(cargoNeighborhoodCopy(district, "/adana/ceyhan"), district);
  for (const content_source of ["seo-merkezi", "haiku-approved", "manual", "restore"]) {
    const out = cargoNeighborhoodCopy(hood({ ...AI, content_source }), "/adana/ceyhan/x-mah");
    assert.equal(out.intro_html, AI.intro_html);
    assert.equal(out.faq.length, 1);
  }
});

test("kayıtlı sayfa okunduğu anda düzeltilir (metin ve FAQ şeması aynı kaynaktan)", () => {
  const page = readFileSync(new URL("../app/[...slug]/page.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("if (seo) return cargoNeighborhoodCopy(seo, path);"));
});
