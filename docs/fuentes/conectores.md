# Conectores de fuentes judiciales

Código: `src/lib/fuentes/`. Todas las fuentes cumplen la misma interfaz:

```ts
conector.consultarProceso(radicado, { completa?, fechaUltimaConocida? })
  → { estado: "ok", datos, actuaciones | null } | { estado: "no_encontrado" } | { estado: "error", error }
```

| Archivo | Qué hace |
|---|---|
| `tipos.ts` | La interfaz común (`Conector`, `DatosProceso`, `ActuacionFuente`). |
| `http.ts` | Cliente respetuoso: User-Agent `WalawBot`, 20 s máximo por llamada, 2 reintentos con espera creciente (1 s, 2 s) ante caídas/429/5xx, pausa de 300 ms entre llamadas. |
| `hash.ts` | Huella de cada actuación según su contenido (fecha, tipo, anotación, fecha de registro). Dos idénticas el mismo día se numeran. |
| `cpnu.ts` | Rama Judicial (CPNU). Une las varias entradas que puede tener un radicado (instancias). |
| `samai.ts` | Por ahora responde "no disponible" sin inventar nada (pendiente decisión de Oscar). |
| `publicaciones.ts` | Publicaciones Procesales: fuente **complementaria** que se activa por proceso (ver `publicaciones.md`). |
| `../vigilancia-fuentes.ts` | Consulta las fuentes complementarias activas (tabla `proceso_fuentes`) después de la principal. |
| `../vigilancia.ts` | Consulta + guarda: actualiza el proceso, inserta actuaciones sin duplicar, registra en `consultas_log` y crea avisos. |

## Cómo ahorra consultas a la Rama
- **Primera vez** (al registrar el proceso): `completa: true` → todas las páginas (hasta 600 actuaciones). No genera avisos.
- **Robot diario**: búsqueda + **página 1** de actuaciones (las 40 más recientes) = 2 llamadas. El detalle solo
  si cambió la fecha de la última actuación. (No se omite la página 1 aunque la fecha no cambie: los juzgados a
  veces registran actuaciones con fecha atrasada.)
- Cada consulta queda en `consultas_log` (resultado, error, duración, cuántas nuevas).

## A quién se avisa
Al responsable del proceso. Si no tiene responsable, a todos los administradores del bufete.

## Pruebas
- `npm test` → 12 pruebas del conector con un **CPNU falso** (`tests/cpnu-falso.ts`, misma estructura que la
  real) + 4 de integración con Supabase local (se saltan si no está corriendo).
- Casos cubiertos: carga completa con paginación, sin cambios (1 llamada), huellas estables, radicado inexistente,
  Rama caída (502 → 3 intentos → error), recuperación tras 1 fallo, proceso privado, fuente que no responde,
  avisos sin duplicar, datos previos intactos cuando la fuente falla.
