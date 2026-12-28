// lib/recipientStep.ts — checkout ALICI adımı: devam etmek için ilk eksik/geçersiz alan (saf).
// Kurallar sipariş gönderimindekiyle aynı: ad ve açık adres zorunlu, telefon isteğe bağlı (doluysa geçerli olmalı).
import { isValidRecipientPhone } from "./senderPhone.ts";

export type RecipientField = "name" | "phone" | "address";

export function firstMissingRecipientField(v: { name: string; phone: string; address: string }): RecipientField | null {
  if (!v.name.trim()) return "name";
  if (!isValidRecipientPhone(v.phone)) return "phone";
  if (!v.address.trim()) return "address";
  return null;
}
