# Fuente: CPNU — Consulta de Procesos Nacional Unificada (Rama Judicial)

> Estado: **spike día 1 terminado (2026-10-26)**. Código: `src/lib/fuentes/cpnu-spike.ts` y ruta
> `GET /api/spike/cpnu?radicado=<23 dígitos>`. Sonda automática: `.github/workflows/sonda-fuentes.yml`.

## Resultado en una línea
**Funciona desde fuera de Colombia** y devuelve datos completos (detalle, partes y todas las
actuaciones), pero **la fuente es inestable**: en 25 minutos estuvo caída o con errores varias veces.

## Cómo se probó
El entorno de nube donde se programa Walaw tiene la red restringida (no deja salir ni a google.com), así
que la prueba se hizo con **GitHub Actions**: servidores de Microsoft Azure en **EE. UU.** (California y
Virginia). Es lo más parecido a Vercel (servidores en EE. UU.). Se hicieron 10 corridas entre las
10:49 y las 11:14 a. m. (hora Colombia).

Radicado de prueba: `05001310300820190045000` (Juzgado 8 Civil del Circuito de Medellín). Se tomó de un
documento publicado en el portal de la Rama Judicial; no se inventó.

## Endpoints (todos verificados ✅)

Base: `https://consultaprocesos.ramajudicial.gov.co:448/api/v2` (puerto **448**, no el 443 normal).
Delante hay un *Microsoft Azure Application Gateway* (firewall). No pide llaves ni sesión.

| # | Endpoint | Para qué | Tiempo observado |
|---|---|---|---|
| 1 | `GET /Procesos/Consulta/NumeroRadicacion?numero={23}&SoloActivos=false&pagina=1` | Buscar por radicado. Lista (puede haber varias entradas: una por instancia/despacho) | 0,2–0,8 s |
| 2 | `GET /Proceso/Detalle/{idProceso}` | Despacho, ponente, tipo/clase/subclase, ubicación | 0,25 s |
| 3 | `GET /Proceso/Sujetos/{idProceso}?pagina=1` | Partes (40 por página) | 0,4 s |
| 4 | `GET /Proceso/Actuaciones/{idProceso}?pagina={n}` | Actuaciones, **40 por página, de la más nueva a la más vieja** | 0,05–1 s por página |
| – | `GET /Procesos/Consulta/NombreRazonSocial?nombre=..&tipoPersona=jur\|nat&...` | Búsqueda por nombre (no la usa el robot) | 2,5 s |

Proceso de prueba completo: **11 llamadas, 7,7 s** (1 búsqueda + detalle + sujetos + 8 páginas de
actuaciones porque tiene 309).

## Respuestas reales (nombres de personas omitidos)

**1. Búsqueda por radicado**
```json
{
  "tipoConsulta": "NumeroRadicacion",
  "procesos": [{
    "idProceso": 105045811, "idConexion": 320,
    "llaveProceso": "05001310300820190045000",
    "fechaProceso": null,
    "fechaUltimaActuacion": "2026-07-22T00:00:00",
    "despacho": "JUZGADO 008 CIVIL DEL CIRCUITO DE MEDELLÍN ",
    "departamento": "ANTIOQUIA",
    "sujetosProcesales": "Demandante/accionante: … | Demandado/indiciado/causante: … \r\n\t\t\t\t\t (Emplazado) | Defensor Privado: …",
    "esPrivado": false, "cantFilas": -1
  }],
  "parametros": { "numero": "05001310300820190045000", "soloActivos": false, "…": null },
  "paginacion": { "cantidadRegistros": 1, "registrosPagina": 20, "cantidadPaginas": 1, "pagina": 1, "paginas": null }
}
```

**2. Detalle**
```json
{
  "idRegProceso": 10504581, "llaveProceso": "05001310300820190045000", "idConexion": 320,
  "esPrivado": false, "fechaProceso": null, "codDespachoCompleto": "050013103008",
  "despacho": "JUZGADO 008 CIVIL DEL CIRCUITO DE MEDELLÍN ", "ponente": "…",
  "tipoProceso": "Codigo General del Proceso CC", "claseProceso": "PROCESOS VERBALES",
  "subclaseProceso": "DECLARACIÓN DE PERTENENCIA", "recurso": null,
  "ubicacion": "Software: Justicia XXI Web", "contenidoRadicacion": "MIGRADO",
  "fechaConsulta": "2026-10-26T11:13:06.373", "ultimaActualizacion": "2026-10-26T10:59:49.577"
}
```

**3. Sujetos** → `{ "paginacion": {…}, "sujetos": [{ "idRegSujeto", "tipoSujeto": "Demandante/accionante",
"esEmplazado": false, "identificacion": null, "nombreRazonSocial": "…", "cant": 4 }] }`

**4. Actuaciones**
```json
{
  "paginacion": { "cantidadRegistros": 309, "registrosPagina": 40, "cantidadPaginas": 8, "pagina": 1 },
  "actuaciones": [
    { "idRegActuacion": 3938637641, "llaveProceso": "05001310300820190045000", "consActuacion": 122597129,
      "fechaActuacion": "2026-07-22T00:00:00", "actuacion": "Fijacion Estado", "anotacion": "",
      "fechaInicial": "2026-07-22T00:00:00", "fechaFinal": "2026-07-22T00:00:00",
      "fechaRegistro": "2026-07-21T00:00:00", "codRegla": "00                              ",
      "conDocumentos": false, "cant": 309 },
    { "…": "…", "fechaActuacion": "2026-07-21T00:00:00", "actuacion": "Auto Decide",
      "anotacion": "auto resuelve nulidad ", "conDocumentos": true }
  ]
}
```

**Otros casos observados**
- Radicado válido que CPNU no tiene → **200** con `"procesos": []`.
- Radicado imposible (23 ceros) → **404** `{"StatusCode":404,"Message":"Error de prueba."}` → Walaw lo trata como "no encontrado".
- Búsqueda por nombre muy amplia → **400** "Hay más de mil registros…".

## JSON limpio que entrega Walaw (`/api/spike/cpnu`) — salida real
```json
{
  "ok": true, "fuente": "cpnu", "radicado": "05001310300820190045000", "encontrado": true,
  "procesos": [{
    "radicado": "05001310300820190045000",
    "despacho": "JUZGADO 008 CIVIL DEL CIRCUITO DE MEDELLÍN",
    "clase": "PROCESOS VERBALES", "tipo": "Codigo General del Proceso CC",
    "ubicacion": "Software: Justicia XXI Web",
    "fechaRadicacion": null, "fechaUltimaActuacion": "2026-07-22",
    "partes": ["4 partes: tipo + nombre"], "totalActuaciones": 309,
    "actuaciones": [
      { "fecha": "2026-07-22", "actuacion": "Fijacion Estado", "anotacion": null,
        "fechaInicioTermino": "2026-07-22", "fechaFinTermino": "2026-07-22",
        "fechaRegistro": "2026-07-21", "tieneDocumentos": false },
      { "fecha": "2026-07-21", "actuacion": "Auto Decide", "anotacion": "auto resuelve nulidad",
        "fechaInicioTermino": null, "fechaFinTermino": null,
        "fechaRegistro": "2026-07-21", "tieneDocumentos": true }
    ]
  }],
  "duracionMs": 7706,
  "llamadas": ["11 llamadas, todas HTTP 200 al primer intento"]
}
```
Si la fuente falla, responde HTTP 502 con `"ok": false, "estado": "no_consultado"` y el error real.
**Nunca inventa datos.**

## Disponibilidad observada (desde EE. UU.)

| Hora (COT) | Resultado |
|---|---|
| 10:49 | ✅ Respuestas JSON en 0,2–0,7 s |
| 10:55 | ⚠️ Búsquedas por nombre → **502 Bad Gateway** |
| 11:01 | ✅ 8 búsquedas por radicado → 200 en ~0,2 s c/u |
| 11:05 | ❌ **Tiempo agotado (40 s)** y luego **503 "The service is unavailable"** |
| 11:09–11:12 | ❌ **502 sostenido** durante 3 minutos, incluso con 3 reintentos (10 s, 20 s, 30 s) |
| 11:13 | ✅ Proceso completo: 11 llamadas, todas 200, 7,7 s |
| 15:06 | ❌ **502 en todo el portal** (API y PDFs) a la vez desde **Vercel (iad1, Washington)** y desde GitHub (Azure). Caída general, no bloqueo a Vercel |

## Lo que esto significa para el robot diario
1. **Revisar es barato.** Cada día: la búsqueda (1 llamada) + la **página 1** de actuaciones (1 llamada,
   las 40 más recientes). El detalle del proceso solo se pide si cambió `fechaUltimaActuacion`.
   ⚠️ No basta con mirar `fechaUltimaActuacion`: un juzgado puede registrar HOY una actuación con fecha
   de días atrás y esa fecha no cambiaría (se habría perdido el aviso). Por eso la página 1 se lee siempre.
   100 procesos ≈ 200 llamadas, en lotes que caben en los 60 s de Vercel.
2. La carga completa (todas las páginas) solo se hace **al registrar** un proceso nuevo.
3. Identificador estable de cada actuación: `idRegActuacion` (y `consActuacion`). Útil junto al hash.
4. Limpiar textos: vienen con espacios y `\r\n\t` sobrantes (ya lo hace el spike).
5. `fechaProceso` puede venir `null` (procesos "MIGRADO"); no usarlo como dato obligatorio.

## Limitaciones y riesgos
1. **Inestabilidad de la fuente (riesgo principal):** 502, 503 y tiempos agotados en ventanas de minutos.
   Solución de diseño: reintentos con espera creciente, marcar "no consultado" y reintentar más tarde
   (varias pasadas entre 4:00 y 7:30 a. m. dentro del mismo cron, o un segundo intento con el plan Pro).
2. **No hay bloqueo por país** desde Azure EE. UU. Desde **Vercel** (región iad1) la conexión llega al
   firewall de la Rama (respondió 502 igual que a GitHub durante la caída de las 15:06). Falta ver un
   `"ok": true` desde Vercel cuando CPNU esté arriba.
3. **Cobertura:** 8 radicados reales de un juzgado de pequeñas causas de Bogotá **no aparecen en CPNU**.
   No todos los despachos publican aquí. Walaw debe decir "no encontrado en esta fuente", no "no existe".
4. **Firewall (Azure Application Gateway):** hoy deja pasar a nuestro robot identificado, pero podría
   empezar a filtrar como SAMAI. Mantener volumen bajo y User-Agent identificable.
5. **Procesos privados** (`esPrivado: true`): CPNU no muestra el detalle. Avisar al abogado.
6. **Procesos con muchas actuaciones**: el spike limita a 10 páginas (400 actuaciones) en la carga inicial.

## Documentos de las actuaciones (verificado 28-oct-2026)

Sonda: `.github/workflows/sonda-documentos.yml` (GitHub Actions, EE. UU.). Código: `src/lib/fuentes/cpnu-documentos.ts`.

| Endpoint | Para qué | Observado |
|---|---|---|
| `GET /Proceso/DocumentosActuacion/{idRegActuacion}` | Lista de documentos de una actuación con `conDocumentos: true` | 200 JSON, 0,4 s |
| `GET /Descarga/Documento/{idRegDocumento}` | El archivo (PDF). Público, sin llaves ni sesión | 200 `application/pdf`, `Content-Disposition: attachment` |

Respuesta real de la lista (actuación "Auto Decide" del 21-jul-2026 del radicado de prueba):
```json
[{ "idRegDocumento": 4003289291, "idConexion": 320, "consActuacion": 122597128,
   "guidDocumento_SXXIW": "23171b6d-…", "nombre": "03AUTODECIDE.pdf",
   "descripcion": "Cargado el: 2026-07-21, tamaño: .59 KB", "tipo": "pdf", "fechaCarga": "2026-07-21T00:00:00" }]
```
- El "tamaño" de `descripcion` **no es confiable** (decía .59 KB y el PDF pesaba 617 KB): Walaw no lo muestra.
- `/Descarga/DocumentoActuacion/{id}` → 404 (no existe).

Cómo lo usa Walaw:
- **Solo a pedido**: la lista se pide cuando el abogado toca "Ver documentos" (`/api/actuaciones/{id}/documentos`,
  con la sesión del usuario, así la seguridad RLS impide ver actuaciones de otro bufete). El robot diario no la pide.
- **No guarda copias**: el botón "Descargar" enlaza directo a `/Descarga/Documento/{id}` de la Rama.
- Si la Rama falla: un reintento y luego mensaje "no respondió" con "Intentar de nuevo". Nunca inventa documentos.
