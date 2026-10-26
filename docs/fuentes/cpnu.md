# Fuente: CPNU — Consulta de Procesos Nacional Unificada (Rama Judicial)

> Estado: **spike día 1 (2026-10-26)**. Código: `src/lib/fuentes/cpnu-spike.ts` y ruta
> `GET /api/spike/cpnu?radicado=<23 dígitos>`. Sonda automática: `.github/workflows/sonda-fuentes.yml`.

## Cómo se probó
El entorno de nube donde se programa Walaw tiene la red restringida (no deja salir ni a google.com), así
que la prueba se hizo con **GitHub Actions**: servidores de Microsoft Azure en **EE. UU.** (San José,
California y Boydton, Virginia). Es la situación más parecida a Vercel (servidores en EE. UU.).
Se hicieron 9 corridas entre las 10:49 y las 11:12 a. m. (hora Colombia).

## Endpoints

Base: `https://consultaprocesos.ramajudicial.gov.co:448/api/v2` (puerto **448**, no el 443 normal).
Delante hay un *Microsoft Azure Application Gateway* (el mismo tipo de firewall que usa SAMAI).

| # | Endpoint | Para qué | Verificado |
|---|---|---|---|
| 1 | `GET /Procesos/Consulta/NumeroRadicacion?numero={23}&SoloActivos=false&pagina=1` | Buscar por radicado. Devuelve una lista: puede haber varias entradas (una por instancia/despacho) | ✅ Responde desde EE. UU. |
| 2 | `GET /Procesos/Consulta/NombreRazonSocial?nombre=..&tipoPersona=jur\|nat&SoloActivos=false&codificacionDespacho=&pagina=1` | Buscar por nombre de una parte (no lo necesita el robot) | ✅ Responde (ver límites) |
| 3 | `GET /Proceso/Detalle/{idProceso}` | Despacho, ponente, tipo/clase/subclase, recurso, ubicación | ⏳ Pendiente (falta radicado con datos) |
| 4 | `GET /Proceso/Sujetos/{idProceso}?pagina=1` | Partes (demandante, demandado...) | ⏳ Pendiente |
| 5 | `GET /Proceso/Actuaciones/{idProceso}?pagina={n}` | Actuaciones, paginadas | ⏳ Pendiente |

Los endpoints 3–5 y sus campos están tomados de cómo funciona el portal público; el código los usa pero
**todavía no los hemos visto responder con un proceso real**. La sonda imprime las respuestas crudas en
cuanto encuentre un radicado con datos (paso "Respuestas crudas de CPNU").

## Lo que devuelve (observado)

**Radicado con formato válido que CPNU no tiene → HTTP 200 con lista vacía:**
```json
{"tipoConsulta":"NumeroRadicacion","procesos":[],
 "parametros":{"numero":"11001418903220230100111","nombre":null,"tipoPersona":null,"idSujeto":null,
               "ponente":null,"claseProceso":null,"codificacionDespacho":null, ...}}
```

**Radicado "imposible" (23 ceros) → HTTP 404:** `{"StatusCode":404,"Message":"Error de prueba."}`
→ el conector trata el 404 como "no encontrado".

**Búsqueda por nombre demasiado amplia → HTTP 400:**
`{"StatusCode":400,"Message":"Hay más de mil registros con los criterios especificados, favor intentarlo de nuevo con criterios más específicos."}`

Campos que esperamos en cada proceso del endpoint 1 (según el portal): `idProceso`, `idConexion`,
`llaveProceso` (el radicado), `fechaProceso`, `fechaUltimaActuacion`, `despacho`, `departamento`,
`sujetosProcesales` (texto "Demandante: X | Demandado: Y"), `esPrivado`.
En actuaciones: `consActuacion`, `fechaActuacion`, `actuacion`, `anotacion`, `fechaInicial`,
`fechaFinal` (términos), `fechaRegistro`, `conDocumentos`.

## JSON limpio que entrega Walaw (`/api/spike/cpnu`)
```jsonc
{
  "ok": true, "fuente": "cpnu", "radicado": "…23 dígitos…", "encontrado": true,
  "procesos": [{
    "idProcesoCpnu": 0, "radicado": "…", "esPrivado": false,
    "despacho": "…", "departamento": "…", "ponente": "…", "tipo": "…", "clase": "…", "subclase": "…",
    "recurso": "…", "ubicacion": "…", "fechaRadicacion": "AAAA-MM-DD", "fechaUltimaActuacion": "AAAA-MM-DD",
    "partes": [{ "tipo": "Demandante", "nombre": "…" }], "partesTexto": "…",
    "actuaciones": [{ "fecha": "AAAA-MM-DD", "actuacion": "…", "anotacion": "…",
                      "fechaInicioTermino": null, "fechaFinTermino": null, "fechaRegistro": "AAAA-MM-DD",
                      "tieneDocumentos": false }],
    "totalActuaciones": 0
  }],
  "consultadoEn": "ISO-8601", "duracionMs": 0,
  "llamadas": [{ "url": "…", "status": 200, "duracionMs": 0, "intento": 1 }]
}
```
Si la fuente falla, responde HTTP 502 con `"ok": false, "estado": "no_consultado"` y el error real
(`status`, `causa`). **Nunca inventa datos.** (Los valores de arriba son la forma, no datos reales.)

## Tiempos y disponibilidad observados (desde EE. UU.)

| Hora (COT) | Resultado |
|---|---|
| 10:49 | ✅ 404/400 en JSON, **0,2–0,7 s** por llamada; búsqueda por nombre 2,5 s |
| 10:55 | ⚠️ Búsquedas por nombre → **502 Bad Gateway** (firewall/gateway) |
| 11:01 | ✅ 8 búsquedas por radicado → 200 JSON en ~0,2 s c/u (pausas de 3 s) |
| 11:05 | ❌ **Tiempo agotado (40 s)** y luego **503 "The service is unavailable"** |
| 11:09–11:12 | ❌ **502 Bad Gateway sostenido** durante 3 minutos, incluso con 3 reintentos (10 s, 20 s, 30 s) |

## Limitaciones y riesgos
1. **Inestabilidad de la fuente:** en 23 minutos vimos la API sana, con 502, con 503 y sin responder.
   El robot DEBE tener reintentos con espera creciente y marcar "no consultado" para reintentar después
   (ya está en el diseño del robot diario). Consultar de madrugada (4:00 a. m.) probablemente ayuda.
2. **No hay bloqueo por país** (al menos hoy, desde Azure EE. UU.). Falta confirmarlo desde Vercel
   (AWS); lo hará Oscar abriendo la ruta del spike cuando conecte Vercel.
3. **Cobertura:** 8 radicados reales (tomados de un estado público de un juzgado de pequeñas causas de
   Bogotá) **no aparecen en CPNU**. No todos los despachos publican en CPNU; algunos usan otros sistemas
   (SAMAI, TYBA, Justicia XXI web). Walaw debe decir claramente "no encontrado en esta fuente".
4. **Firewall (Azure Application Gateway):** igual que en SAMAI, puede empezar a filtrar robots.
   Mantener volumen bajo: 1 consulta por proceso al día, pausas entre llamadas, User-Agent identificable.
5. **Procesos privados** (`esPrivado: true`): CPNU no muestra su detalle. Hay que avisarle al abogado.
6. **Límites de Vercel Hobby:** función de máx. 60 s. Un proceso con muchas actuaciones = varias páginas
   (varias llamadas). El robot debe procesar por lotes pequeños.

## Pendiente para cerrar el spike al 100 %
- Ver una respuesta real de Detalle/Sujetos/Actuaciones (necesitamos que CPNU esté arriba y un radicado
  que exista en CPNU; lo ideal es uno real que dé Oscar).
- Probar desde Vercel (`https://<proyecto>.vercel.app/api/spike/cpnu?radicado=...`).
