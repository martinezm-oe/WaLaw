// Prueba: informe del proceso para imprimir o guardar en PDF (sin alias ni notas, salvo que se pidan).
// Requiere Supabase local + app corriendo (ver scripts/probar-todo.sh).
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
const rest = async (ruta, init = {}) => {
  const r = await fetch(`${SB}/rest/v1/${ruta}`, { ...init, headers: { ...H, Prefer: "return=representation", ...(init.headers ?? {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};

const t = Date.now().toString(36);
const email = `informe.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Inés Informe", bufete: `Bufete Informe ${t}` } }),
  })
).json();
const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = pf.organizacion_id;
// Sin el recorrido de bienvenida (lo prueba e2e/bienvenida.mjs)
await rest(`usuarios?id=eq.${u.id}`, { method: "PATCH", body: JSON.stringify({ bienvenida_vista_en: new Date().toISOString() }) });
const [proc] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify({
    organizacion_id: org,
    radicado: "11001310300120200012300",
    alias: "Cliente moroso - cobrar honorarios",
    despacho: "JUZGADO 001 CIVIL DEL CIRCUITO DE BOGOTÁ",
    partes: "Demandante/accionante: BANCO ANDINO S.A. | Demandado/indiciado/causante: COMERCIALIZADORA DEL NORTE",
    estado_consulta: "ok",
    ultima_consulta: new Date().toISOString(),
  }),
});
const dia = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
await rest("actuaciones", {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: JSON.stringify([
    { organizacion_id: org, proceso_id: proc.id, fecha: dia(-1), actuacion: "Traslado de excepciones", anotacion: "Se corre traslado", fecha_inicio_termino: dia(-1), fecha_fin_termino: dia(5), hash: `i-${t}-1` },
    { organizacion_id: org, proceso_id: proc.id, fecha: dia(-9), actuacion: "Auto que libra mandamiento de pago", anotacion: null, fecha_inicio_termino: null, fecha_fin_termino: null, hash: `i-${t}-2` },
  ]),
});
await rest("notas", { method: "POST", body: JSON.stringify({ organizacion_id: org, proceso_id: proc.id, texto: "Nota secreta del bufete" }) });

const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);
await p.goto(`${BASE}/app/procesos/${proc.id}`);
await p.getByRole("link", { name: "Informe (imprimir o PDF)" }).click();
await p.waitForURL(/\/informe$/);
const cuerpo = () => p.locator("article").innerText();
let texto = await cuerpo();
esperar(texto.includes("BANCO ANDINO S.A. contra COMERCIALIZADORA DEL NORTE"), "el informe se titula con las partes");
esperar(texto.includes("11001-31-03-001-2020-00123-00") && texto.includes("Juzgado 001 Civil del Circuito de Bogotá"), "trae radicado y despacho");
esperar(texto.includes("Actuaciones (2)") && texto.includes("Auto que libra mandamiento de pago"), "trae todas las actuaciones");
esperar(texto.includes("Términos en curso") && texto.includes("Traslado de excepciones: del"), "y los términos en curso");
esperar(!texto.includes("Cliente moroso") && !texto.includes("Nota secreta"), "por defecto, sin nombre interno ni notas (para el cliente)");
await p.getByRole("link", { name: "Incluir nombre interno y notas" }).click();
await p.waitForURL(/internas=1/);
texto = await cuerpo();
esperar(texto.includes("Nombre interno: Cliente moroso") && texto.includes("Nota secreta del bufete"), "con un clic incluye el nombre interno y las notas");
esperar((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, "en el celular no se desborda");

// Al imprimir: sin menú, sin avisos de la prueba y sin los botones
await p.emulateMedia({ media: "print" });
esperar(!(await p.getByRole("button", { name: "Imprimir o guardar PDF" }).isVisible()), "al imprimir no salen los botones");
esperar(!(await p.getByText("de prueba.").first().isVisible()), "ni el aviso de la prueba");
esperar(!(await p.getByRole("navigation").first().isVisible()), "ni el menú");
const pdf = await p.pdf({ format: "Letter" });
esperar(pdf.length > 5000 && pdf.subarray(0, 4).toString() === "%PDF", `se genera un PDF (${Math.round(pdf.length / 1024)} KB)`);
fs.writeFileSync(`${process.env.CAPTURAS ?? "/tmp"}/informe-proceso.pdf`, pdf);

// Si la última revisión falló, el informe lo advierte (nunca datos viejos como si fueran de hoy)
await p.emulateMedia({ media: "screen" });
esperar(/revisada por Walaw: [^)]*20\d\d/.test(texto), "la fecha de revisión lleva el año");
esperar(!texto.includes("Atención:"), "al día: sin advertencia");
await rest(`procesos?id=eq.${proc.id}`, { method: "PATCH", body: JSON.stringify({ estado_consulta: "error", error_consulta: "La Rama no respondió." }) });
await p.goto(`${BASE}/app/procesos/${proc.id}/informe`);
texto = await cuerpo();
esperar(texto.includes("Atención:") && texto.includes("pueden no estar al día"), "con la Rama caída, advierte que puede no estar al día");
esperar(texto.includes("Último intento") && !texto.includes("revisada por Walaw"), "y no dice 'revisada' en el pie");
await p.emulateMedia({ media: "print" });
esperar(await p.getByText("pueden no estar al día").isVisible(), "la advertencia también sale impresa");
await p.emulateMedia({ media: "screen" });
await p.goto(`${BASE}/app/procesos/${proc.id}`);
await p.getByRole("button", { name: /Compartir con el cliente/ }).first().click();
const msj = await p.locator("textarea").first().inputValue();
esperar(!msj.includes("revisada el") && msj.includes("Según la Consulta de Procesos"), "el mensaje al cliente tampoco dice 'revisada el'");

await nav.close();
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DEL INFORME PASARON");
