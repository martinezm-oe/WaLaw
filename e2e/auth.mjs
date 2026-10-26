// Prueba de punta a punta del registro, ingreso e invitaciones.
// Requiere: app corriendo (npm run build && npm start) contra un Supabase local
// (npx supabase start) y Playwright disponible. Uso: node e2e/auth.mjs [url]
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const sufijo = Date.now().toString(36);
const ana = { nombre: "Ana Prueba", bufete: `Bufete Prueba ${sufijo}`, email: `ana.${sufijo}@prueba.co`, clave: "ClaveSegura123" };
const carla = { nombre: "Carla Abogada", email: `carla.${sufijo}@prueba.co`, clave: "OtraClave456" };
const beto = { nombre: "Beto Otro", bufete: `Otro Bufete ${sufijo}`, email: `beto.${sufijo}@prueba.co`, clave: "ClaveDeBeto789" };

let fallas = 0;
function esperar(cond, msg) {
  if (cond) console.log("  ok ", msg);
  else {
    console.log("  FALLÓ", msg);
    fallas++;
  }
}

const navegador = await chromium.launch();
const nuevo = async () => (await navegador.newContext({ viewport: { width: 390, height: 844 } })).newPage();

async function registrar(p, u) {
  await p.goto(`${BASE}/registro`);
  await p.fill("#nombre", u.nombre);
  await p.fill("#bufete", u.bufete);
  await p.fill("#email", u.email);
  await p.fill("#password", u.clave);
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/, { timeout: 15000 });
}

// 1. Ana registra su bufete
const pAna = await nuevo();
await registrar(pAna, ana);
esperar(await pAna.getByText("Hola, Ana").isVisible(), "Ana se registra y entra a /app");
esperar(await pAna.getByText(/quedan\s+15 días/).isVisible(), "banner de 15 días de prueba");

// 2. Salir y volver a entrar
await pAna.goto(`${BASE}/app/ajustes`);
await pAna.getByRole("button", { name: "Salir" }).last().click();
await pAna.waitForURL(/\/ingresar/);
await pAna.goto(`${BASE}/app/equipo`);
esperar(/\/ingresar\?siguiente=%2Fapp%2Fequipo/.test(pAna.url()), "sin sesión, /app/equipo manda a ingresar");
await pAna.fill("#email", ana.email);
await pAna.fill("#password", "clave-mala");
await pAna.click("button[type=submit]");
esperar(await pAna.getByText("Correo o contraseña incorrectos.").waitFor({ timeout: 10000 }).then(() => true, () => false), "contraseña mala muestra error claro");
esperar((await pAna.inputValue("#email")) === ana.email, "tras el error el correo sigue escrito");
await pAna.fill("#password", ana.clave);
await pAna.click("button[type=submit]");
await pAna.waitForURL(/\/app\/equipo/);
esperar(true, "después de ingresar vuelve a la página que pedía");

// 3. Ana invita a Carla
await pAna.fill("#email", carla.email);
await pAna.click("button:has-text('Invitar')");
const enlace = await pAna.locator("code").textContent({ timeout: 10000 });
esperar(/\/invitacion\/[0-9a-f]{48}$/.test(enlace ?? ""), "se genera enlace de invitación para copiar");
esperar(await pAna.getByText(carla.email).first().isVisible(), "aparece en invitaciones pendientes");

// 4. Carla acepta
const pCarla = await nuevo();
await pCarla.goto(enlace);
esperar(await pCarla.getByText(`Únete a ${ana.bufete}`).waitFor().then(() => true, () => false), "la invitación muestra el nombre del bufete");
esperar((await pCarla.inputValue("#email")) === carla.email, "el correo viene puesto y no se puede cambiar");
await pCarla.fill("#nombre", carla.nombre);
await pCarla.fill("#password", carla.clave);
await pCarla.click("button[type=submit]");
await pCarla.waitForURL(/\/app$/, { timeout: 15000 });
await pCarla.goto(`${BASE}/app/equipo`);
esperar(await pCarla.getByText(ana.email).isVisible(), "Carla ve a Ana en su equipo");
esperar(!(await pCarla.getByText("Invitar a un abogado").isVisible()), "Carla (abogada) no puede invitar");

// 5. El enlace ya no sirve otra vez
const pOtro = await nuevo();
await pOtro.goto(enlace);
esperar(await pOtro.getByText("Invitación no válida").isVisible(), "la invitación usada ya no sirve");

// 6. Beto (otro bufete) no ve a nadie de Ana
const pBeto = await nuevo();
await registrar(pBeto, beto);
await pBeto.goto(`${BASE}/app/equipo`);
esperar(!(await pBeto.getByText(ana.email).isVisible()), "otro bufete no ve a los miembros de Ana");
esperar(await pBeto.getByText("Miembros (1)").isVisible(), "Beto solo se ve a sí mismo");

// 7. Ana ve 2 miembros
await pAna.goto(`${BASE}/app/equipo`);
esperar(await pAna.getByText("Miembros (2)").isVisible(), "Ana ve 2 miembros");

await pAna.screenshot({ path: process.env.CAPTURA ?? "/tmp/equipo.png", fullPage: true });
await navegador.close();
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE ACCESO PASARON");
