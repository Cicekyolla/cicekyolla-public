// Çalıştırma: node --test lib/recipientStep.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstMissingRecipientField } from "./recipientStep.ts";

const oku = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("alıcı adımı: ilk eksik alan sırayla ad → telefon → adres; telefon boş olabilir", () => {
  assert.equal(firstMissingRecipientField({ name: " ", phone: "", address: "" }), "name");
  assert.equal(firstMissingRecipientField({ name: "Test", phone: "12", address: "x" }), "phone");
  assert.equal(firstMissingRecipientField({ name: "Test", phone: "", address: "  " }), "address");
  assert.equal(firstMissingRecipientField({ name: "Test", phone: "", address: "x" }), null);
});

test("KAYNAK: misafir düğmesi giriş bağlantılarından önce; ikisi de yerinde", () => {
  const gate = oku("../components/checkout/AccountGate.tsx");
  const g = gate.indexOf("data-gate-guest");
  assert.ok(g > 0 && g < gate.indexOf('t("co.gate.login")') && g < gate.indexOf('t("co.gate.register")'));
});

test("KAYNAK: alıcı adımında adres isteğe bağlı bölümlerden önce", () => {
  const w = oku("../components/checkout/CheckoutWizard.tsx");
  const adres = w.indexOf('<Card title={t("co.openAddress")}');
  assert.ok(adres > 0 && adres < w.indexOf('<OptionalCard title={t("co.forWhom")}') && adres < w.indexOf('<OptionalCard title={t("co.deliveryNoteTitle")}'));
});
