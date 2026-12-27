import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargoBlockText } from "./cargoBlockText.ts";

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
