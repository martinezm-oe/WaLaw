import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { EstadoProceso } from "@/components/app/estado-proceso";
import { fechaCorta } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { TeLlamamos } from "./te-llamamos";

export const metadata: Metadata = { title: "Ayuda" };

type Tema = { id: string; titulo: string; preguntas: { p: string; r: React.ReactNode }[] };

const TEMAS: Tema[] = [
  {
    id: "robot",
    titulo: "Cómo vigila Walaw tus procesos",
    preguntas: [
      {
        p: "¿Cuándo revisa Walaw mis procesos?",
        r: (
          <>
            Todas las madrugadas, desde las 4:00 a. m. (hora de Colombia), Walaw consulta cada proceso en la Consulta de Procesos
            de la Rama Judicial. Si la Rama falla, lo reintenta hasta las 7:15 a. m. Antes de las 8:00 a. m. te llega el correo
            con lo nuevo. Hacia las 3:00 p. m. hace una segunda revisión: lo que encuentre aparece enseguida en Avisos (sin
            correo, para no llenarte la bandeja) y va incluido en el correo de la mañana siguiente.
          </>
        ),
      },
      {
        p: "¿Qué significa cada estado de un proceso?",
        r: (
          <ul className="grid gap-2">
            <li className="flex items-start gap-2">
              <EstadoProceso estado="ok" /> Walaw lo consultó bien en la última revisión.
            </li>
            <li className="flex items-start gap-2">
              <EstadoProceso estado="pendiente" /> Recién registrado: aún no se ha hecho su primera consulta.
            </li>
            <li className="flex items-start gap-2">
              <EstadoProceso estado="error" /> La Rama Judicial no respondió. Walaw lo reintenta solo; el motivo aparece en el
              proceso. Mientras tanto, revisa ese proceso directamente en la Rama.
            </li>
            <li className="flex items-start gap-2">
              <EstadoProceso estado="no_encontrado" /> La Rama no tiene un proceso con ese radicado. Revisa los 23 dígitos y la
              fuente. Walaw lo sigue buscando en cada revisión, por si es un proceso recién repartido.
            </li>
          </ul>
        ),
      },
      {
        p: "¿Walaw me avisa los términos?",
        r: "Cuando el despacho publica en la Consulta de Procesos la fecha en que inicia y finaliza un término (por ejemplo, un traslado), Walaw la muestra en el proceso, en la tarjeta “Términos publicados” del Inicio y en el correo de la mañana el día antes y el día en que vence. Con “Agregar a mi calendario” los pasas a Google Calendar, Outlook o el iPhone. Walaw no calcula términos: son las fechas que publicó el despacho; verifícalas siempre en el expediente.",
      },
      {
        p: "¿Qué es una actuación “Nueva”?",
        r: "Es una actuación que Walaw detectó en una revisión diaria y que no estaba antes. Se resalta durante 7 días. Cuando registras un proceso, su historial completo se carga sin marcarse como nuevo, para no llenarte de avisos.",
      },
      {
        p: "¿Walaw reemplaza revisar el expediente?",
        r: "No. Walaw te dice qué cambió para que sepas dónde mirar. Los términos se cuentan según la ley y lo que publique el despacho, no según la hora del aviso. Si un proceso aparece como “No consultado”, revísalo directamente en la Rama.",
      },
      {
        p: "¿Dónde veo el resumen de mi semana?",
        r: "En Inicio, toca “Tu semana”. Ahí ves los cambios que recibiste en los últimos 7 días, tus procesos con movimiento, cuántas consultas hizo Walaw y el tiempo que te ahorró. Si eres administrador, también el resumen del bufete. Los lunes te llega lo mismo por correo.",
      },
      {
        p: "¿Cómo sé si Walaw sí está consultando mis procesos?",
        r: "Si eres administrador del bufete, entra a Consultas (en el menú o con el botón “Monitor de consultas” de Inicio). Ahí ves cuántos procesos se consultaron hoy, cuáles no se pudieron consultar, las consultas de los últimos 30 días por día y por fuente, qué porcentaje salió bien y un estimado del tiempo que el equipo se ahorró (3 minutos por proceso consultado).",
      },
      {
        p: "¿Cómo veo los documentos de una actuación (autos, oficios)?",
        r: "En el detalle del proceso, las actuaciones que tienen documentos muestran “Ver documentos”. Al tocarlo, Walaw consulta en ese momento la Rama Judicial y te muestra la lista con el botón “Descargar”, que baja el PDF oficial directamente de la Rama. Walaw no guarda copias. Si la Rama no responde, toca “Intentar de nuevo” en unos minutos.",
      },
      {
        p: "¿Por qué no aparece una actuación que ya está en el expediente?",
        r: "Walaw solo ve lo que el despacho publica en la Consulta de Procesos de la Rama Judicial. Si el juzgado no la ha registrado ahí (o la publica tarde), Walaw no puede verla. Los procesos con reserva tampoco aparecen.",
      },
    ],
  },
  {
    id: "procesos",
    titulo: "Registrar y organizar procesos",
    preguntas: [
      {
        p: "¿Cómo registro un proceso?",
        r: (
          <>
            En <Link href="/app/procesos/nuevo">Procesos → Registrar proceso</Link>, pega el radicado de 23 dígitos (puede tener
            guiones o espacios) y dale un nombre interno para reconocerlo, por ejemplo “Ejecutivo Banco X”. Walaw lo consulta de
            inmediato.
          </>
        ),
      },
      {
        p: "¿Puedo pegar una lista de radicados?",
        r: (
          <>
            Sí. En <Link href="/app/procesos/pegar">Pegar radicados</Link> copia la lista desde Excel, Word, un correo o
            WhatsApp (uno por línea, o separados por espacio o coma; con o sin guiones). Walaw quita los repetidos y los que ya
            tienes, los busca en la Rama Judicial y al final te muestra un informe que puedes descargar en Excel: cuáles se
            encontraron, cuáles no y por qué se saltó cada uno.
          </>
        ),
      },
      {
        p: "¿Cómo sé cuáles procesos me faltan por registrar?",
        r: (
          <>
            En <Link href="/app/procesos/verificar">¿Cuáles me faltan?</Link> pega tu lista de radicados (la de tu Excel de
            control, por ejemplo). Walaw te dice cuáles ya vigila, cuáles están archivados y cuáles no están registrados, sin
            registrar nada. Con el botón “Registrar los que faltan” los agregas en un paso.
          </>
        ),
      },
      {
        p: "¿Cómo subo muchos procesos con Excel?",
        r: (
          <>
            En <Link href="/app/procesos/nuevo">Registrar proceso</Link> descarga la plantilla, pega tus radicados en la columna
            “Radicado” y súbela. Importante: la columna del radicado debe estar en formato <strong>Texto</strong>; si Excel lo
            convierte en número, lo daña (aparece como 1,10013E+22) y Walaw te avisará en qué filas pasó.
          </>
        ),
      },
      {
        p: "¿Archivar o eliminar?",
        r: "Archiva los procesos terminados: dejan de vigilarse y no cuentan en el límite de tu plan, pero conservan su historial y puedes reactivarlos. Eliminar borra el proceso con todas sus actuaciones y notas, y solo lo puede hacer el administrador.",
      },
      {
        p: "¿Quién recibe los avisos de un proceso?",
        r: "El responsable asignado al proceso. Si no tiene responsable, los reciben los administradores del bufete. Puedes cambiar el responsable en el detalle del proceso o a varios a la vez desde la lista.",
      },
      {
        p: "¿Puedo dejar notas en un proceso?",
        r: "Sí. En el detalle de cada proceso hay notas internas: solo las ve tu equipo, nunca se publican.",
      },
      {
        p: "¿Cómo le cuento al cliente cómo va su proceso?",
        r: "En el detalle del proceso: “Compartir con el cliente” arma un mensaje con las partes, el radicado, el despacho y las 3 últimas actuaciones, que puedes editar y enviar por WhatsApp o copiar. “Informe (imprimir o PDF)” genera un documento con todos los datos y actuaciones para imprimir o guardar en PDF. Ninguno de los dos incluye el nombre interno ni las notas del bufete (en el informe puedes incluirlos si lo necesitas).",
      },
    ],
  },
  {
    id: "equipo",
    titulo: "Equipo, correo y celular",
    preguntas: [
      {
        p: "¿Cómo invito a otra persona del bufete?",
        r: (
          <>
            El administrador entra a <Link href="/app/equipo">Equipo</Link>, escribe el correo y da clic en Invitar. Si el correo
            no llega, Walaw muestra un enlace para copiarlo y enviarlo por WhatsApp. La invitación vence en 7 días.
          </>
        ),
      },
      {
        p: "¿Puedo dejar de recibir el correo diario?",
        r: (
          <>
            Sí, en <Link href="/app/ajustes">Ajustes</Link> desmarca “Recibir correos de Walaw” (deja de llegar el correo diario y el resumen de los
            lunes). Los avisos seguirán apareciendo en la app.
          </>
        ),
      },
      {
        p: "¿Puedo recibir notificaciones en el celular?",
        r: "Sí. En Ajustes → “Notificaciones en este aparato” toca “Activar notificaciones”. Walaw te avisará después de cada revisión (la de la mañana y la de la tarde) cuando haya actuaciones nuevas, aunque no tengas la app abierta. En iPhone, primero instala Walaw (“Agregar a pantalla de inicio”) y ábrela desde ese ícono. Cada aparato se activa aparte.",
      },
      {
        p: "¿Cómo instalo Walaw en el celular?",
        r: (
          <ul className="grid gap-1">
            <li>
              <strong>iPhone:</strong> abre Walaw en Safari, toca el botón Compartir y luego “Agregar a pantalla de inicio”.
            </li>
            <li>
              <strong>Android:</strong> abre Walaw en Chrome, toca el menú (⋮) y luego “Instalar aplicación” o “Agregar a la
              pantalla principal”.
            </li>
          </ul>
        ),
      },
    ],
  },
  {
    id: "cuenta",
    titulo: "Plan, datos y cuenta",
    preguntas: [
      {
        p: "¿Qué pasa cuando termina la prueba gratis?",
        r: (
          <>
            Walaw deja de vigilar los procesos y de enviar avisos, y te lo dice claramente. Tus datos siguen guardados y los
            puedes ver y descargar. Para seguir, elige un <Link href="/planes">plan</Link>.
          </>
        ),
      },
      {
        p: "¿Cuántos procesos y personas puedo tener?",
        r: (
          <>
            Depende del plan; en <Link href="/app/procesos">Procesos</Link> y <Link href="/app/equipo">Equipo</Link> ves cuántos
            usas. Los procesos archivados no cuentan.
          </>
        ),
      },
      {
        p: "¿Dónde anoto audiencias y citas?",
        r: (
          <>
            En <Link href="/app/agenda">Agenda</Link> registras audiencias, citas con clientes y vencimientos, con fecha, hora,
            lugar o enlace, proceso, cliente y responsable. Todo el equipo la ve, y con «Llevar a mi calendario» pasas los
            compromisos a Google Calendar, Outlook o el iPhone. También agendas desde cada proceso y desde la ficha del cliente.
            Al lado ves los términos que publicaron los despachos.
          </>
        ),
      },
      {
        p: "¿Cómo organizo mis procesos por cliente?",
        r: (
          <>
            En <Link href="/app/clientes">Clientes</Link> creas la ficha de cada cliente (cédula, teléfono, correo) y le ligas sus
            procesos. Desde la ficha le escribes por WhatsApp con mensajes listos (por ejemplo, cómo van sus procesos) y tienes a
            mano los portales oficiales para consultarlo. En cada proceso también puedes escoger el cliente.
          </>
        ),
      },
      {
        p: "¿Cómo descargo mi información?",
        r: (
          <>
            En <Link href="/app/reportes">Reportes</Link> puedes descargar en Excel tus procesos, las actuaciones de un periodo y
            el informe por abogado.
          </>
        ),
      },
      {
        p: "¿Quién ve la información de mi bufete?",
        r: (
          <>
            Solo las personas de tu bufete. La base de datos impide que un bufete vea datos de otro. Más detalles en la{" "}
            <Link href="/privacidad">política de tratamiento de datos</Link>.
          </>
        ),
      },
      {
        p: "¿Me pueden ayudar por teléfono?",
        r: "Sí. Arriba en esta página, en “¿Te llamamos?”, deja tu número y el horario que prefieras. Te llamamos para ayudarte a cargar tus procesos o resolver dudas, normalmente el mismo día hábil.",
      },
      {
        p: "¿Cómo elimino la cuenta del bufete?",
        r: "El administrador puede hacerlo en Ajustes → Eliminar el bufete. Se borran todos los datos y las cuentas del equipo; descarga antes los reportes si quieres conservar algo.",
      },
    ],
  },
];

export default async function AyudaPage() {
  const { userId } = await obtenerSesion();
  const supabase = await createClient();
  // Si ya pidió una llamada que no se ha atendido, se le recuerda (sin impedir pedir otra)
  const { data: pendiente } = await supabase
    .from("solicitudes_llamada")
    .select("creada_en")
    .eq("usuario_id", userId)
    .is("atendida_en", null)
    .order("creada_en", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <>
      <Encabezado titulo="Ayuda" descripcion="Respuestas rápidas sobre cómo funciona Walaw." />
      <div className="mb-8 grid max-w-3xl gap-3">
        <section id="llamada" className="scroll-mt-6" aria-label="¿Te llamamos?">
          <TeLlamamos pendiente={pendiente ? fechaCorta(pendiente.creada_en) : null} />
        </section>
        <p className="text-sm">
          <Link href="/app?recorrido=1" className="font-medium text-primary underline-offset-4 hover:underline">
            Ver otra vez el recorrido de bienvenida
          </Link>
        </p>
      </div>
      <nav aria-label="Temas de ayuda" className="mb-6 flex flex-wrap gap-2">
        {TEMAS.map((t) => (
          <a key={t.id} href={`#${t.id}`} className="rounded-full border px-3 py-1 text-sm hover:bg-accent">
            {t.titulo}
          </a>
        ))}
      </nav>
      <div className="grid max-w-3xl gap-8">
        {TEMAS.map((t) => (
          <section key={t.id} id={t.id} className="scroll-mt-6">
            <h2 className="mb-3 text-lg font-semibold tracking-tight">{t.titulo}</h2>
            <div className="divide-y rounded-xl border">
              {t.preguntas.map((q) => (
                <details key={q.p} className="group p-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                    {q.p}
                    <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>
                      +
                    </span>
                  </summary>
                  <div className="mt-2 text-sm text-muted-foreground [&_a]:font-medium [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline">
                    {q.r}
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
