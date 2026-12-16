/** Utilidades de clientes: WhatsApp, plantillas de mensajes y portales oficiales (sin dependencias del servidor). */
import { fechaCorta, radicadoLegible, resumenPartes, titulo } from "@/lib/formato";

/** Número para wa.me: solo dígitos y con indicativo de Colombia (57) si es un celular local de 10 dígitos. */
export function telefonoWhatsApp(telefono: string | null | undefined) {
  const d = (telefono ?? "").replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("3")) return `57${d}`;
  if (d.length >= 11) return d;
  return null;
}

export function enlaceWhatsApp(telefono: string | null | undefined, texto: string) {
  const numero = telefonoWhatsApp(telefono);
  return `https://wa.me/${numero ?? ""}?text=${encodeURIComponent(texto)}`;
}

type ProcesoDelCliente = {
  radicado: string;
  despacho: string | null;
  partes: string | null;
  ultima: { fecha: string | null; actuacion: string } | null;
};

export type Plantilla = { id: string; titulo: string; texto: string };

/** Mensajes listos (y editables) para escribirle al cliente. Sin alias ni notas internas del bufete. */
export function plantillasCliente(nombre: string, procesos: ProcesoDelCliente[]): Plantilla[] {
  const primer = nombre.trim().split(/\s+/)[0] ?? "";
  const estado = procesos.length
    ? procesos
        .map((p) => {
          const quien = resumenPartes(p.partes) || titulo(p.despacho) || "Proceso";
          const ultima = p.ultima ? `${fechaCorta(p.ultima.fecha)} — ${p.ultima.actuacion}` : "sin actuaciones registradas todavía";
          return `• ${quien} (radicado ${radicadoLegible(p.radicado)}): ${ultima}.`;
        })
        .join("\n")
    : "Todavía no tenemos procesos registrados a su nombre.";
  return [
    {
      id: "estado",
      titulo: "Cómo van sus procesos",
      texto: `Buen día, ${primer}. Le cuento cómo van sus procesos según la Consulta de Procesos de la Rama Judicial:\n\n${estado}\n\nCualquier novedad se la informaremos de inmediato.`,
    },
    {
      id: "documentos",
      titulo: "Pedir documentos",
      texto: `Buen día, ${primer}. Para avanzar con su caso necesitamos los siguientes documentos:\n\n• \n• \n\nPuede enviarlos por este medio o al correo del despacho. Muchas gracias.`,
    },
    {
      id: "cita",
      titulo: "Recordar una cita o audiencia",
      texto: `Buen día, ${primer}. Le recordamos su cita/audiencia el día ____ a las ____ en ____. Por favor confírmenos su asistencia.`,
    },
    {
      id: "bienvenida",
      titulo: "Bienvenida",
      texto: `Buen día, ${primer}. Le damos la bienvenida. A partir de hoy vigilamos a diario sus procesos en la Rama Judicial y le avisaremos de cualquier novedad. Quedamos atentos a sus inquietudes.`,
    },
  ];
}

/** Portales oficiales para consultar a mano (piden captcha: no se automatizan). */
export const PORTALES = [
  { nombre: "Rama Judicial (procesos por nombre)", url: "https://consultaprocesos.ramajudicial.gov.co/Procesos/NombreRazonSocial" },
  { nombre: "Procuraduría (antecedentes)", url: "https://www.procuraduria.gov.co/Pages/Generacion-de-Antecedentes.aspx" },
  { nombre: "RUES (registro mercantil)", url: "https://www.rues.org.co/" },
  { nombre: "SIMIT (multas de tránsito)", url: "https://www.fcm.org.co/simit/" },
] as const;
