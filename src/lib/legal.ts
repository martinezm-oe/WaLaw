/**
 * Datos legales de Walaw (política de tratamiento de datos y términos de uso).
 * ⚠️ Los campos en null están PENDIENTES: Oscar debe darlos (ver PROGRESO.md). Mientras tanto
 * las páginas muestran "pendiente de completar" en ese lugar, sin inventar datos.
 */

/** Cambiar esta fecha cada vez que cambie el texto: queda guardada en la aceptación de cada usuario. */
export const VERSION_DOCUMENTOS = "2026-10-27";

export const RESPONSABLE: {
  nombre: string | null;
  documento: string | null;
  domicilio: string | null;
  correo: string | null;
} = {
  nombre: null, // Nombre completo o razón social de quien opera Walaw
  documento: null, // Cédula o NIT
  domicilio: null, // Ciudad y dirección de notificaciones
  correo: null, // Correo para consultas y reclamos de datos personales
};

/** Proveedores que guardan o procesan datos por cuenta de Walaw (encargados). */
export const PROVEEDORES = [
  { nombre: "Supabase", uso: "base de datos y acceso de usuarios", pais: "Estados Unidos" },
  { nombre: "Vercel", uso: "alojamiento de la aplicación", pais: "Estados Unidos" },
  { nombre: "Resend", uso: "envío de correos", pais: "Estados Unidos" },
] as const;
