# Brechas frente a Monolegal — 28 de octubre de 2026

Revisión hecha recorriendo Monolegal (cuenta de prueba de Oscar, sin procesos cargados) y Walaw en
producción (`walaw-ten.vercel.app`). Meta: **demo funcionando casi al 100 % el viernes 30 de octubre**.

Regla de siempre: copiamos la **funcionalidad**, no la marca, textos, logos ni diseño de Monolegal.

## Lo que Walaw ya tiene (igual o mejor)

- Registro individual y carga masiva por Excel, consulta inmediata a la CPNU.
- Lista de procesos con búsqueda, filtros, orden por último cambio, archivados.
- Detalle del proceso con línea de tiempo, partes, datos, "consultar ahora".
- Robot diario de madrugada, procesos no consultados, avisos agrupados por día, correo diario (falta Resend).
- Resumen semanal por correo, dashboard, reportes Excel, acciones masivas (asignar, archivar, eliminar).
- Equipo con roles, notas internas, responsable por proceso, panel del dueño, planes, PWA.
  *(Monolegal no tiene equipo, notas ni responsables: es una ventaja para vender a un bufete).*

## Lo que le falta a Walaw (priorizado para el viernes)

### P0 — imprescindible para la demo

| # | Funcionalidad | Cómo es en Monolegal | Qué hacer en Walaw |
|---|---|---|---|
| 1 | **Pegar radicados en lote** | Caja de texto donde se pegan muchos radicados de 23 dígitos; asistente de 3 pasos (Carga → Búsqueda en las fuentes → Finalización con informe de la carga). | En "Registrar procesos": pestaña "Pegar radicados" (separados por espacio, coma o salto de línea), validación, quitar repetidos/ya registrados, consulta en lote con barra de avance e **informe final** (encontrados, no encontrados, inválidos, repetidos) descargable. Reutilizar la lógica de la carga por Excel. |
| 2 | **"¿Cuáles me faltan?"** (Consultar procesos) | Pegas radicados y te dice cuáles NO están registrados. | Herramienta en Procesos: pegar radicados → tabla "ya vigilado / no registrado / inválido" + botón "Registrar los que faltan". |
| 3 | **Buscador en Avisos** | Avisos agrupados por hoy, ayer y anteriores, con buscador. | Agregar buscador (radicado, alias, texto de la actuación) y grupos Hoy / Ayer / Anteriores. |
| 4 | **Dos revisiones al día** | Dos cortes: ~8:00 a. m. y ~4:30 p. m. | Segundo cron diario (~3:30 p. m. COT) que revise los procesos y genere avisos en la app; el correo diario sigue saliendo solo en la mañana (cuidar el límite de Resend). Vercel Hobby permite varios crons de 1 ejecución diaria cada uno. Actualizar `docs/robot.md`. |
| 5 | **Monitor de consultas** | "Consultas y costos": última consulta (procesos consultados, sin consultar, parciales), gráfica de los últimos 3 meses (consultados / parciales / no consultados), consultas por fuente, **tiempo ahorrado**. | Página "Consultas" para el admin, con datos de `consultas_log`: resultado de la última revisión, gráfica por día del mes, consultas por fuente, tasa de éxito y **horas ahorradas** (ej. 3 min por proceso consultado). Sin cobro por consulta. |
| 6 | **Resumen semanal dentro de la app** | Ventana "Tiempo que ganaste y cambios que recibiste la semana pasada". | Tarjeta o página con el mismo contenido del correo semanal: cambios recibidos, procesos revisados y tiempo ganado. |

### P1 — si hay tiempo antes del viernes

| # | Funcionalidad | Cómo es en Monolegal | Qué hacer en Walaw |
|---|---|---|---|
| 7 | **Varias fuentes por proceso** | Cada proceso puede activar varias fuentes a la vez con interruptores: Unificada (CPNU), Rama Judicial (Justicia XXI), SAMAI, Publicaciones procesales, SIUGJ, Estados electrónicos, Tyba. Recomiendan al menos 2. Acción masiva "Desactivar fuentes". | Modelo: tabla `proceso_fuentes` (proceso, fuente, activa, último resultado). Interruptores en el detalle y en el registro. El robot consulta cada fuente activa, sin duplicar actuaciones. Hacer primero **Publicaciones procesales** (`publicacionesprocesales.ramajudicial.gov.co`, estados electrónicos) si su consulta es pública y respetuosa; investigar SIUGJ y Tyba solo documentando. SAMAI sigue esperando la decisión de Oscar (pendiente 5). |
| 8 | **Documentos de las actuaciones** | Expediente digital. | Si la CPNU entrega la lista de documentos de una actuación, mostrarla en el detalle con enlace para abrir o descargar. No guardar copias. |
| 9 | **Bienvenida guiada** | Recorrido en burbujas en las pantallas clave, video tutorial y "¿Te llamamos?". | Recorrido corto la primera vez (registrar, avisos, reportes) y botón "¿Te llamamos?" que guarde la solicitud (como "Solicitar demo") y la muestre en el Panel del dueño. |
| 10 | **Simulador de precios** | Calculadora: número de procesos + fuentes + frecuencia (todos los días, 2 veces por semana, semanal, mensual) → valor mensual. | En `/planes`: calculadora con el número de procesos que recomiende el plan y el valor mensual o anual. Frecuencia de consulta por proceso solo si sobra tiempo. |

### P2 — después de la demo

- **Superintendencias** (SIC, Supersociedades, Supersalud, Contraloría, Superfinanciera): procesos administrativos con registro aparte.
- Extensión de Chrome, complemento de Excel y app en tiendas. La PWA cubre el celular por ahora.
- Facturación y pagos en línea. Hoy se activa a mano desde el Panel del dueño.

## Pendientes de Oscar que bloquean la demo (de PROGRESO.md)

1. Supabase → URL Configuration y apagar "Confirm email" (pendiente 7).
2. Resend → llave en Vercel (pendiente 4). Sin esto no salen los correos.
3. `CORREOS_DUENOS` en Vercel (pendiente 11).
4. Radicados reales para el bufete demo (pendiente 3).
