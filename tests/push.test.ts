import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import webpush from "web-push";

import { mensajeAvisos } from "@/lib/push-mensajes";
import { enviarPush } from "@/lib/push";
import { generarLlavesVapid } from "@/lib/vapid";

beforeAll(async () => {
  const { publica, privada } = await generarLlavesVapid();
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = publica;
  process.env.VAPID_PRIVATE_KEY = privada;
});
afterEach(() => vi.restoreAllMocks());

/** Llaves de un "navegador" de prueba (el aparato que recibe). */
async function aparato() {
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const raw = Buffer.from(await crypto.subtle.exportKey("raw", par.publicKey)).toString("base64url");
  return { p256dh: raw, auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url") };
}

/** Base de datos falsa: solo lo que usa enviarPush. */
function dbFalsa(subs: { id: string; usuario_id: string; endpoint: string; p256dh: string; auth: string }[]) {
  const borrados: string[] = [];
  const db = {
    from: () => ({
      select: () => ({ in: async (_c: string, ids: string[]) => ({ data: subs.filter((s) => ids.includes(s.usuario_id)) }) }),
      delete: () => ({ in: async (_c: string, ids: string[]) => void borrados.push(...ids) }),
    }),
  };
  return { db: db as unknown as Parameters<typeof enviarPush>[0], borrados };
}

describe("llaves VAPID", () => {
  it("genera llaves que la librería de envío acepta", async () => {
    const { publica, privada } = await generarLlavesVapid();
    expect(Buffer.from(publica, "base64url")).toHaveLength(65);
    expect(Buffer.from(privada, "base64url")).toHaveLength(32);
    expect(() => webpush.setVapidDetails("mailto:x@y.co", publica, privada)).not.toThrow();
  });
});

describe("enviarPush", () => {
  it("cifra el mensaje como lo exige el estándar (aes128gcm + VAPID)", async () => {
    const a = await aparato();
    const pedido = webpush.generateRequestDetails(
      { endpoint: "https://push.example/abc", keys: a },
      JSON.stringify(mensajeAvisos(2, ["Ejecutivo"])),
      {
        TTL: 3600,
        vapidDetails: { subject: "mailto:x@y.co", publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! },
      }
    );
    expect(pedido.headers["Content-Encoding"]).toBe("aes128gcm");
    expect(String(pedido.headers.Authorization)).toMatch(/^vapid t=.+, k=/);
    expect((pedido.body as Buffer).length).toBeGreaterThan(50);
    expect((pedido.body as Buffer).toString()).not.toContain("Ejecutivo"); // va cifrado
  });

  it("envía a cada aparato y borra los que ya no existen (410)", async () => {
    const espia = vi.spyOn(webpush, "sendNotification").mockImplementation(async (sub) => {
      if (sub.endpoint.endsWith("/vencido")) throw Object.assign(new Error("Gone"), { statusCode: 410 });
      if (sub.endpoint.endsWith("/caido")) throw Object.assign(new Error("Error"), { statusCode: 500 });
      return { statusCode: 201, body: "", headers: {} };
    });
    const [a, b, c] = [await aparato(), await aparato(), await aparato()];
    const { db, borrados } = dbFalsa([
      { id: "s1", usuario_id: "u1", endpoint: "https://push.example/ok", ...a },
      { id: "s2", usuario_id: "u1", endpoint: "https://push.example/vencido", ...b },
      { id: "s3", usuario_id: "u2", endpoint: "https://push.example/caido", ...c },
    ]);
    const r = await enviarPush(db, new Map([["u1", mensajeAvisos(2, ["Ejecutivo"])], ["u2", mensajeAvisos(1, ["Verbal"])]]));
    expect(r).toEqual({ enviados: 1, fallidos: 1 });
    expect(borrados).toEqual(["s2"]);
    const [, carga, opciones] = espia.mock.calls[0];
    expect(JSON.parse(String(carga))).toMatchObject({ titulo: "2 actuaciones nuevas", url: "/app/notificaciones" });
    expect(opciones).toMatchObject({ TTL: 6 * 3600 });
  });

  it("sin llaves VAPID no envía nada", async () => {
    const antes = process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    const espia = vi.spyOn(webpush, "sendNotification");
    const { db } = dbFalsa([]);
    expect(await enviarPush(db, new Map([["u1", mensajeAvisos(1, ["X"])]]))).toEqual({ enviados: 0, fallidos: 0 });
    expect(espia).not.toHaveBeenCalled();
    process.env.VAPID_PRIVATE_KEY = antes;
  });
});

describe("mensajeAvisos", () => {
  it("una sola notificación con el total y los procesos", () => {
    expect(mensajeAvisos(1, ["Ejecutivo"])).toMatchObject({ titulo: "1 actuación nueva", cuerpo: "En Ejecutivo" });
    expect(mensajeAvisos(5, ["A", "B", "C", "D"]).cuerpo).toBe("En 4 de tus procesos: A, B y 2 más");
  });
});
