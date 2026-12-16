# Integración de funcionalidades de "Insolvencia OS" en Walaw — 16-dic-2026

Revisión del repositorio `Yeiker2008/Insolvencia` (Python + Streamlit + Google Sheets/Drive), a pedido de Oscar.
**No se copia código**: se reconstruyen en Walaw (Next.js + Supabase, con RLS y pruebas) las funcionalidades útiles.

## Lo que tiene Insolvencia OS
| Módulo | Qué hace | ¿Va a Walaw? |
|---|---|---|
| Clientes / Ficha | Datos del deudor (cédula, contacto, ingresos, deuda), fases, papelera | **Sí** (Fase 1): clientes ligados a sus procesos |
| Mensajes WhatsApp | Plantillas para escribirle al cliente | **Sí** (Fase 1), junto a "Compartir con el cliente" |
| Rastreador | Botones a Rama, RUES, SIMIT y Procuraduría (manual) | **Sí** (Fase 1): accesos rápidos desde la ficha del cliente |
| Vencimientos / Agenda / Audiencias | Fechas que registra el equipo, calendario, .ics | **Sí** (Fase 2): agenda propia + términos publicados |
| Contratos, poderes, memoriales | Word/PDF desde plantillas | **Sí** (Fase 3): documentos con los datos del proceso y del cliente |
| Tareas / Kanban por fases | Trabajo interno del equipo | Fase 5 |
| Finanzas | Honorarios, abonos, recibos | Fase 5 |
| Acreedores por clase + simulador de pago | Específico de insolvencia de persona natural | Fase 6 (módulo opcional) |
| Bóveda en Drive | Documentos del cliente | Más adelante (Supabase Storage) |
| Multi-firma, licencias | Varias firmas y cobro | Walaw ya lo tiene (bufetes, planes, panel del dueño) |

**Consultas**: Insolvencia OS no consulta la Rama (solo abre los portales). Walaw ya vigila la CPNU a diario. Mejora
propuesta (Fase 4): **buscar procesos por nombre o razón social** en la CPNU (todos los procesos de un cliente) y
vigilarlos con un clic.

## Orden de trabajo
1. Clientes (ficha, procesos del cliente, WhatsApp, accesos rápidos).
2. Agenda (audiencias, citas y vencimientos propios + términos publicados, .ics).
3. Documentos desde plantillas (poder, memoriales) con datos del proceso y del cliente.
4. Búsqueda de procesos por nombre en la CPNU (verificar el servicio con la Rama real antes).
5. Tareas y honorarios/abonos.
6. Módulo de insolvencia (acreedores por clase, simulador).

## Hallazgo de seguridad en el repositorio revisado (para Oscar)
El repositorio `Yeiker2008/Insolvencia` es **público** y contiene archivos CSV con datos de clientes (cédula, teléfono,
correo) y usuarios con **contraseñas en texto plano**. Recomendado: hacerlo privado, cambiar las contraseñas y borrar
esos archivos del historial. Este documento no reproduce ningún dato de esos archivos.
