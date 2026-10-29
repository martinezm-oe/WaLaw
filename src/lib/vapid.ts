/** Llaves VAPID (P-256) con Web Crypto: sirve en el navegador del dueño y en las pruebas. */
const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export async function generarLlavesVapid() {
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publica = await crypto.subtle.exportKey("raw", par.publicKey);
  const privada = (await crypto.subtle.exportKey("jwk", par.privateKey)).d!;
  return { publica: b64url(publica), privada };
}
