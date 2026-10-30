# Historial de versiones

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Fechas en hora de Colombia.

## [Sin publicar] — candidata a v1.0.0

Primera versión de Walaw para bufetes en Colombia.

### Vigilancia
- Registro de procesos por radicado (23 dígitos) y carga masiva desde Excel con plantilla.
- Conector con la Consulta de Procesos de la Rama Judicial (CPNU): datos del despacho, partes y
  actuaciones; une varias instancias de un mismo radicado.
- Robot diario desde las 4:00 a. m.: reintentos ante caídas de la Rama hasta las 7:15 a. m., nunca
  inventa datos ("No consultado" con su motivo), detecta actuaciones registradas con fecha atrasada.
- Detección de cambios de formato de la Rama y vigía diario en GitHub que avisa por correo.
- Correos a las 7:40 a. m. a más tardar, aunque el robot no haya terminado.

### Avisos y correos
- Avisos en la app por responsable (o a los administradores si el proceso no tiene responsable).
- Correo diario agrupado (uno por abogado, no uno por actuación) y resumen semanal los lunes.

### Trabajo diario
- Tablero de inicio, lista con filtros y búsqueda, detalle con línea de tiempo, notas internas,
  responsables, acciones masivas, archivar/reactivar.
- Reportes en Excel: procesos, actuaciones por periodo e informe de registro por abogado (sin tope de filas).
- Aplicación instalable en el celular (PWA) y revisada para pantallas de 390 px con nombres largos.
- Centro de ayuda dentro de la app.
- Al tocar el menú o un proceso se ve que la página está cargando (barra arriba e ícono que gira).

### Cuentas, equipo y negocio
- Registro con 15 días de prueba, invitaciones (también por WhatsApp), roles administrador/abogado.
- Límites por plan (procesos activos y personas); prueba con los límites del plan Profesional.
- Panel del dueño: activar/renovar planes por meses, extender pruebas, suspender, solicitudes de demo
  y estado del robot de la última semana. Suscripciones con fecha de vencimiento automática.
- Página pública, planes, solicitud de demo y vista previa al compartir en WhatsApp.

### Datos personales y seguridad
- Política de tratamiento de datos (Ley 1581 de 2012) y términos de uso, con aceptación registrada.
- El administrador puede eliminar el bufete con todos sus datos.
- Seguridad a nivel de base de datos (RLS): cada bufete solo ve lo suyo; solo el administrador elimina.
- 0 vulnerabilidades conocidas en dependencias de producción.

### Pendiente antes de publicar
- Datos del responsable en la política de datos y los términos (Oscar).
- Correo con dominio propio (Resend).
