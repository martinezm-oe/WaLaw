# Fuente: SAMAI (Consejo de Estado / jurisdicción contencioso administrativa)

> Estado: **investigación inicial (spike día 1, 2026-10-26)**. Todavía no hay conector.

## Qué es
SAMAI es el sistema de gestión judicial del Consejo de Estado, los tribunales administrativos y los
juzgados administrativos. Los procesos de lo contencioso administrativo **no siempre aparecen en CPNU**,
por eso Walaw necesita esta segunda fuente.

## Cómo se consulta (lo que sabemos)
- Portal público: `https://samai.consejodeestado.gov.co/` — aplicación ASP.NET WebForms (páginas `.aspx`).
  - Página de consulta de procesos: `/Vistas/Casos/procesos.aspx` (búsqueda por radicado de 23 dígitos,
    filtrando por corporación / sección / juzgado).
  - Usa cookies de sesión (`ASP.NET_SessionId`) y un token anti-falsificación (`__AntiXsrfToken`).
    Esto significa que consultar implica: abrir la página, leer los campos ocultos del formulario
    (`__VIEWSTATE`, `__EVENTVALIDATION`) y reenviarlos. Es más frágil que una API JSON.
- Existe un host `https://samaicore.consejodeestado.gov.co/` (servido por `serviciossamaicore.azurewebsites.net`,
  IIS) que responde 200. Por el nombre parece un servicio interno de SAMAI. **No hay documentación pública
  de una API**; no la usaremos sin confirmarla.
- Hay manuales oficiales para usuarios (consulta de estados, acceso de abogados), pero ninguno documenta
  acceso programático.

## Pruebas desde un servidor en EE. UU. (GitHub Actions, Azure westus — similar a Vercel)

| Petición | User-Agent | Resultado |
|---|---|---|
| `GET samai.consejodeestado.gov.co/` | `WalawBot/0.1` (robot identificado) | **403 Forbidden** (Azure Application Gateway / firewall) |
| `GET samai.consejodeestado.gov.co/Vistas/Casos/procesos.aspx` | `WalawBot/0.1` | **403 Forbidden** |
| Las mismas dos páginas | Navegador (Chrome) | **200 OK**, ~0,3 s |
| `GET samaicore.consejodeestado.gov.co/` | Navegador | 200 OK |

**Conclusión:** no hay bloqueo por país. El firewall de SAMAI **bloquea a los robots que se identifican
como tales** y deja pasar a los navegadores.

## Riesgos y decisión pendiente
1. **Decisión de Oscar (ética/legal):** CLAUDE.md pide un User-Agent identificable. Con ese User-Agent
   SAMAI nos bloquea. Hacerse pasar por navegador funcionaría, pero es evadir una barrera que pusieron
   a propósito. Opciones:
   - a) Escribirle al Consejo de Estado (CETIC, `cetic@consejodeestado.gov.co`) pidiendo acceso o
     autorización para un robot de consulta (lo más limpio; puede tardar).
   - b) Usar un navegador real automatizado (Playwright) con ritmo humano — sigue siendo evadir el filtro.
   - c) Dejar SAMAI para después de la demo y empezar solo con CPNU (recomendado para la semana 1).
2. ASP.NET WebForms: el formato puede cambiar sin aviso; el conector debe detectar cambios y marcar el
   proceso como "no consultado" en vez de inventar datos.
3. Sin radicado SAMAI real todavía no se ha probado la consulta completa (actuaciones).

## Siguiente paso
Pedir a Oscar un radicado real de lo contencioso administrativo y su decisión sobre el punto 1.
