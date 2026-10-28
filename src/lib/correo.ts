import "server-only";

/**
 * Envío de correos con Resend (https://resend.com) usando su API HTTP.
 * Si no hay RESEND_API_KEY, no falla: devuelve { enviado: false } y la app muestra
 * una alternativa (por ejemplo, el enlace de invitación para copiar).
 */
export type Correo = {
  para: string | string[];
  asunto: string;
  html: string;
  texto?: string;
  /** A dónde llegan las respuestas (p. ej. el correo de Walaw para hablar de planes) */
  responderA?: string;
};

const REMITENTE = process.env.CORREO_REMITENTE ?? "Walaw <onboarding@resend.dev>";

export function correoConfigurado() {
  return Boolean(process.env.RESEND_API_KEY);
}

// Solo pruebas: permite apuntar a un Resend falso
const RESEND_URL = process.env.RESEND_API_URL ?? "https://api.resend.com";

function aResend(correo: Correo) {
  return {
    from: REMITENTE,
    to: Array.isArray(correo.para) ? correo.para : [correo.para],
    subject: correo.asunto,
    html: correo.html,
    text: correo.texto,
    ...(correo.responderA ? { reply_to: correo.responderA } : {}),
  };
}

/** Envía hasta 100 correos en una sola llamada (API "batch" de Resend). */
export async function enviarCorreosEnLote(correos: Correo[]): Promise<{ enviados: number; error?: string }> {
  const llave = process.env.RESEND_API_KEY;
  if (!llave) return { enviados: 0, error: "Correo no configurado (falta RESEND_API_KEY)" };
  let enviados = 0;
  for (let i = 0; i < correos.length; i += 100) {
    const lote = correos.slice(i, i + 100);
    try {
      const res = await fetch(`${RESEND_URL}/emails/batch`, {
        method: "POST",
        headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
        body: JSON.stringify(lote.map(aResend)),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) return { enviados, error: `Resend respondió ${res.status}: ${(await res.text()).slice(0, 200)}` };
      enviados += lote.length;
    } catch (err) {
      return { enviados, error: err instanceof Error ? err.message : String(err) };
    }
  }
  return { enviados };
}

export async function enviarCorreo(correo: Correo): Promise<{ enviado: boolean; error?: string }> {
  const llave = process.env.RESEND_API_KEY;
  if (!llave) return { enviado: false, error: "Correo no configurado (falta RESEND_API_KEY)" };

  try {
    const res = await fetch(`${RESEND_URL}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
      body: JSON.stringify(aResend(correo)),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { enviado: false, error: `Resend respondió ${res.status}: ${(await res.text()).slice(0, 200)}` };
    return { enviado: true };
  } catch (err) {
    return { enviado: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Escapa texto para meterlo en HTML de un correo. */
export function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Plantilla base sobria para todos los correos de Walaw. */
export function plantillaCorreo(titulo: string, cuerpoHtml: string) {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f5f6f8;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1e2a4a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb">
<tr><td style="padding:20px 24px;border-bottom:1px solid #e5e7eb;font-weight:600;font-size:18px">Walaw</td></tr>
<tr><td style="padding:24px"><h1 style="font-size:18px;margin:0 0 12px">${esc(titulo)}</h1>${cuerpoHtml}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280">Walaw · Vigilancia de procesos judiciales · Colombia</td></tr>
</table></td></tr></table></body></html>`;
}
