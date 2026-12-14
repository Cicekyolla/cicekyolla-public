import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { titleForTemplate } from "./titleBrand.ts";

test("blog yazısı başlığı markayı tek kez basar (titleForTemplate bağlı)", () => {
  const src = readFileSync("app/blog/[slug]/page.tsx", "utf8");
  assert.ok(src.includes("title:titleForTemplate(post.seoTitle||post.title)"));
  assert.deepEqual(titleForTemplate("Kasım Ayında Hangi Çiçekler Var? | ÇiçekYolla"), { absolute: "Kasım Ayında Hangi Çiçekler Var? | ÇiçekYolla" });
  assert.equal(titleForTemplate("Şakayık Çiçeği Anlamı"), "Şakayık Çiçeği Anlamı");
});
