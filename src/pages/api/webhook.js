export const prerender = false;

export async function POST({ request, url }) {
  const body = await request.json().catch(() => ({}));
  const id = url.searchParams.get("data.id") ?? body.data?.id;
  if (!/^\d+$/.test(String(id))) return new Response("ok");

  // Se consulta a Mercado Pago: no se confía en el aviso
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${id}`, {
    headers: { Authorization: `Bearer ${import.meta.env.MP_ACCESS_TOKEN}` },
  });
  if (!res.ok) return new Response("error", { status: 500 });
  const pago = await res.json();
  
  const [producto, email, extra] = (pago.external_reference ?? "").split("|");
  const minimo = extra === "extra" ? 6400 : 4900;
  if (pago.status !== "approved" || producto !== "squishies" || pago.transaction_amount < minimo)
    return new Response("ok");

  const adjuntos = [{ filename: "squishies-de-verano.pdf", path: import.meta.env.PDF_URL }];
  if (extra === "extra")
    adjuntos.push({ filename: "squishies-para-pintar.pdf", path: import.meta.env.PDF_EXTRA_URL });

  const envio = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${import.meta.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `pago-${id}`,
    },
    body: JSON.stringify({
      from: import.meta.env.MAIL_FROM,
      to: email,
      subject: "Tus Squishies de Verano",
      text: "¡Gracias por tu compra! Te adjuntamos el PDF.",
      attachments: [{ filename: "squishies-de-verano.pdf", path: import.meta.env.PDF_URL }],
    }),
  });
  return new Response(envio.ok ? "ok" : "error", { status: envio.ok ? 200 : 500 });
}