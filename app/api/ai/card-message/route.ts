import { forwardToApi } from "@/lib/apiProxyHeaders";

/**
 * AI kart mesajı proxy'si → `POST /api/public/card-message`.
 *
 * Bu uç ücretli AI çağırır ve API tarafında hız sınırlıdır. Kimlik başlıkları
 * gönderilmezse tüm ziyaretçiler tek bir paylaşılan kovaya düşer; bu yüzden
 * istek diğer uçlarla AYNI tek yoldan (lib/apiProxyHeaders) geçer.
 *
 * Gövde ve yanıt sözleşmesi DEĞİŞMEDİ; hata yine 502 `{error:'proxy_error'}`.
 */
export async function POST(request: Request) {
  return forwardToApi(request, {
    path: "/api/public/card-message",
    method: "POST",
    contentType: "application/json",
    body: await request.text(),
  });
}
