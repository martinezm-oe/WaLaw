/**
 * Tipos de las tablas de Supabase (ver supabase/migrations/).
 * Si cambia una migración, actualiza aquí el tipo correspondiente.
 */

export type Rol = "admin" | "abogado";
export type Fuente = "cpnu" | "samai";
/** Fuentes que se pueden activar además de la principal (tabla proceso_fuentes) */
export type FuenteComplementaria = "publicaciones";
export type EstadoConsulta = "ok" | "error" | "pendiente" | "no_encontrado";
export type Plan = "prueba" | "basico" | "profesional" | "firma";
export type EstadoSuscripcion = "prueba" | "activa" | "vencida" | "cancelada";

export type Organizacion = {
  id: string;
  nombre: string;
  plan: Plan;
  estado_suscripcion: EstadoSuscripcion;
  fecha_fin_prueba: string;
  /** Último día pagado (AAAA-MM-DD, hora de Colombia). null = sin vencimiento */
  suscripcion_hasta: string | null;
  creada_en: string;
};

export type Usuario = {
  id: string;
  organizacion_id: string;
  nombre: string;
  email: string;
  rol: Rol;
  recibir_correos: boolean;
  /** null = mostrarle el recorrido de bienvenida (undefined si la migración 011 aún no llega) */
  bienvenida_vista_en?: string | null;
  creado_en: string;
};

export type Invitacion = {
  id: string;
  organizacion_id: string;
  email: string;
  rol: Rol;
  token: string;
  invitada_por: string | null;
  aceptada_en: string | null;
  expira_en: string;
  creada_en: string;
};

export type Cliente = {
  id: string;
  organizacion_id: string;
  nombre: string;
  documento: string | null;
  telefono: string | null;
  email: string | null;
  notas: string | null;
  creado_en: string;
};

export type TipoEvento = "audiencia" | "cita" | "vencimiento" | "otro";

export type Evento = {
  id: string;
  organizacion_id: string;
  tipo: TipoEvento;
  titulo: string;
  inicio: string;
  todo_el_dia: boolean;
  duracion_min: number;
  lugar: string | null;
  notas: string | null;
  proceso_id: string | null;
  cliente_id: string | null;
  responsable_id: string | null;
  creado_por: string | null;
  creado_en: string;
};

export type Proceso = {
  id: string;
  organizacion_id: string;
  cliente_id: string | null;
  radicado: string;
  fuente: Fuente;
  alias: string | null;
  responsable_id: string | null;
  id_proceso_fuente: number | null;
  despacho: string | null;
  departamento: string | null;
  ponente: string | null;
  tipo: string | null;
  clase: string | null;
  subclase: string | null;
  partes: string | null;
  es_privado: boolean;
  fecha_ultima_actuacion: string | null;
  estado_consulta: EstadoConsulta;
  error_consulta: string | null;
  intentos_fallidos: number;
  ultima_consulta: string | null;
  ultimo_cambio: string | null;
  archivado: boolean;
  robot_reservado_hasta: string | null;
  historial_incompleto: boolean;
  creado_en: string;
};

export type Actuacion = {
  id: string;
  organizacion_id: string;
  proceso_id: string;
  fecha: string | null;
  actuacion: string;
  anotacion: string | null;
  fecha_inicio_termino: string | null;
  fecha_fin_termino: string | null;
  fecha_registro: string | null;
  con_documentos: boolean;
  id_fuente: number | null;
  hash: string;
  es_nueva: boolean;
  /** null = fuente principal; "publicaciones" = Publicaciones Procesales */
  origen: FuenteComplementaria | null;
  /** Enlace público al documento (fuentes complementarias) */
  enlace: string | null;
  creada_en: string;
};

export type ProcesoFuente = {
  id: string;
  organizacion_id: string;
  proceso_id: string;
  fuente: FuenteComplementaria;
  activa: boolean;
  estado_consulta: "ok" | "error" | "pendiente";
  error_consulta: string | null;
  ultima_consulta: string | null;
  ultimo_intento: string | null;
  creada_en: string;
};

export type Notificacion = {
  id: string;
  organizacion_id: string;
  usuario_id: string;
  proceso_id: string;
  actuacion_id: string | null;
  leida: boolean;
  enviada_email: boolean;
  creada_en: string;
};

export type Nota = {
  id: string;
  organizacion_id: string;
  proceso_id: string;
  autor_id: string | null;
  texto: string;
  creada_en: string;
};

export type ConsultaLog = {
  id: number;
  organizacion_id: string;
  proceso_id: string | null;
  fuente: string;
  resultado: "ok" | "error" | "no_encontrado";
  error: string | null;
  duracion_ms: number | null;
  actuaciones_nuevas: number;
  creada_en: string;
};

export type HorarioLlamada = "manana" | "tarde" | "cualquiera";

export type SolicitudLlamada = {
  id: string;
  organizacion_id: string;
  usuario_id: string | null;
  nombre: string;
  email: string;
  telefono: string;
  horario: HorarioLlamada;
  motivo: string | null;
  atendida_en: string | null;
  creada_en: string;
};
