# Publicaciones Procesales (Rama Judicial)

Portal: https://publicacionesprocesales.ramajudicial.gov.co — los despachos publican allí sus
**estados, edictos y traslados** con los documentos que notifican (autos, sentencias). Walaw lo usa
como **fuente complementaria**: el abogado la activa por proceso (detalle del proceso → *Fuentes vigiladas*,
o en lote desde la lista de procesos).

## Cómo se consulta (verificado el 28-oct-2026 desde la nube)

- Página pública, `robots.txt` permite todo (`Disallow:` vacío). Sin captcha ni bloqueo al User-Agent
  `WalawBot/1.0` (el mismo de la CPNU).
- **No hay búsqueda por radicado.** Se busca por **despacho** (los 12 primeros dígitos del radicado,
  que son justo el código del despacho del portal) y por rango de fechas:
  `GET /web/publicaciones-procesales/inicio?p_p_id=…PortletV2_INSTANCE_BIyXQFHVaYaq&…_action=busqueda&…_idDespacho=050013103008&…_fechaInicio=AAAA-MM-DD&…_fechaFin=AAAA-MM-DD&…_delta=50`
  → HTML con una tarjeta por publicación (título, fecha, enlace "Ver detalle").
- El **detalle** de cada publicación lista sus documentos con enlace público
  `/c/document_library/get_file?uuid=…&groupId=…`.
- Muchos despachos nombran los documentos con el número del proceso: `2026-00373 Auto Apertura Liquidacion.pdf`.
  Walaw busca en el **nombre** de cada documento el año y el consecutivo del radicado (`2019-00450`,
  `2019-450`, `201900450`, el radicado completo…). **No lee los PDF** ni guarda copias: solo nombre, fecha y enlace.
- Limitación honesta: si el despacho solo publica el listado del estado en un PDF (sin un documento por
  proceso), Walaw no lo detecta. Por eso es complementaria y la CPNU sigue siendo la principal.
- Tiempos medidos: 0,8–1,2 s por búsqueda o detalle. Una búsqueda de 28 días tardó 54 s y devolvió 502
  una vez (el portal es lento a ratos): por eso los rangos son cortos (15 días al activar, 5 días en cada revisión).

## Respeto con la fuente

- Una búsqueda por **despacho** y rango, reutilizada 10 minutos (caché): diez procesos del mismo juzgado = 1 búsqueda.
- Pausa de 0,5 s entre llamadas, 20 s máximo por llamada, 2 reintentos con espera creciente (1,5 s y 3 s).
- Máximo 3 páginas de resultados y 40 detalles por búsqueda.
- Si la página no tiene la forma esperada, se registra "cambió de formato" (no "sin novedades").

## Qué pasa en Walaw

- Primera revisión (al activarla): últimos 15 días, **sin avisos** (es historial).
- Cada revisión del robot (madrugada y 3:00 p. m.) y "Consultar ahora": últimos 5 días; lo nuevo se guarda
  como actuación con enlace "Abrir documento" y genera aviso (y sale en el correo diario).
- Si el portal falla, el proceso **no** queda "no consultado" (eso depende de la CPNU): el error se ve en la
  tarjeta *Fuentes vigiladas* y queda en `consultas_log` (fuente `publicaciones`, visible en el monitor de Consultas).

Código: `src/lib/fuentes/publicaciones.ts`, `src/lib/vigilancia-fuentes.ts`. Pruebas: `tests/publicaciones.test.ts`,
`tests/vigilancia-fuentes.test.ts`, `e2e/fuentes.mjs` (portal falso en `tests/publicaciones-falso.ts`).

## Otras fuentes del portal de la Rama (solo investigadas)

- **SAMAI**: sigue esperando la decisión de Oscar (ver `samai.md`).
- **SIUGJ** y **Tyba**: no se investigaron en esta sesión (prioridad: dejar una fuente complementaria sólida para la demo).
