"use client";

import { CheckCircle2, ClipboardPaste, Download, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { radicadoLegible, titulo } from "@/lib/formato";
import { leerRadicadosPegados, MAX_RADICADOS_PEGADOS } from "@/lib/pegar-radicados";

import { estadoDeLaCarga, registrarPegados, revisarPegado, type FilaInforme, type Revision } from "./acciones";
import { MOTIVOS, RESULTADOS, type Omitido } from "./tipos";

type Usuario = { id: string; nombre: string };
type Paso = "carga" | "busqueda" | "informe";

const SELECT = "h-10 w-full rounded-md border bg-background px-3 text-sm";
const PASOS: { id: Paso; nombre: string }[] = [
  { id: "carga", nombre: "Carga" },
  { id: "busqueda", nombre: "Búsqueda" },
  { id: "informe", nombre: "Informe" },
];

function plural(n: number, uno: string, varios: string) {
  return `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
}

function Pasos({ actual }: { actual: Paso }) {
  const i = PASOS.findIndex((p) => p.id === actual);
  return (
    <ol className="mb-6 grid grid-cols-3 gap-2 text-xs sm:text-sm" aria-label="Pasos de la carga">
      {PASOS.map((p, n) => (
        <li
          key={p.id}
          aria-current={n === i ? "step" : undefined}
          className={`flex items-center gap-2 border-t-4 pt-2 ${n <= i ? "border-primary font-medium" : "border-muted text-muted-foreground"}`}
        >
          <span
            className={`grid size-6 shrink-0 place-items-center rounded-full text-xs ${n < i ? "bg-primary text-primary-foreground" : n === i ? "border-2 border-primary" : "border"}`}
            aria-hidden
          >
            {n < i ? "✓" : n + 1}
          </span>
          {p.nombre}
        </li>
      ))}
    </ol>
  );
}

function ListaOmitidos({ omitidos }: { omitidos: Omitido[] }) {
  if (omitidos.length === 0) return null;
  return (
    <details className="rounded-md border">
      <summary className="cursor-pointer bg-muted/50 px-3 py-2 text-sm font-medium">
        {plural(omitidos.length, "radicado no se registrará", "radicados no se registrarán")} (ver por qué)
      </summary>
      <ul className="max-h-64 divide-y overflow-y-auto text-sm">
        {omitidos.map((o, i) => (
          <li key={i} className="px-3 py-2">
            <span className="block break-all font-mono text-xs">{radicadoLegible(o.radicado)}</span>
            {MOTIVOS[o.motivo]}
            {o.detalle && <span className="text-muted-foreground"> · {o.detalle}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function AsistentePegar({
  usuarios,
  yo,
  textoInicial = "",
}: {
  usuarios: Usuario[];
  yo: string;
  /** Radicados ya cargados en la caja (p. ej. desde "¿Cuáles me faltan?") */
  textoInicial?: string;
}) {
  const [paso, setPaso] = useState<Paso>("carga");
  const [texto, setTexto] = useState(textoInicial);
  const [fuente, setFuente] = useState("cpnu");
  const [responsable, setResponsable] = useState(yo);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revisando, iniciarRevision] = useTransition();

  // Búsqueda
  const [ids, setIds] = useState<string[]>([]);
  const [omitidos, setOmitidos] = useState<Omitido[]>([]);
  const [hechos, setHechos] = useState(0);
  const [encontrados, setEncontrados] = useState(0);
  const [fuenteCaida, setFuenteCaida] = useState(false);
  const corriendo = useRef(false);

  // Informe
  const [informe, setInforme] = useState<FilaInforme[]>([]);

  const lectura = useMemo(() => leerRadicadosPegados(texto), [texto]);

  function revisar() {
    setError(null);
    iniciarRevision(async () => {
      const r = await revisarPegado(texto, fuente);
      if (r.error) setError(r.error);
      setRevision(r.error ? null : r);
    });
  }

  async function registrarYBuscar() {
    if (corriendo.current) return;
    corriendo.current = true;
    setError(null);
    setPaso("busqueda");
    setHechos(0);
    setEncontrados(0);
    setFuenteCaida(false);
    const r = await registrarPegados(texto, fuente, responsable).catch(() => null);
    if (!r || r.error) {
      setError(r?.error ?? "No se pudieron registrar los procesos. Intenta de nuevo.");
      setPaso("carga");
      setRevision(null);
      corriendo.current = false;
      return;
    }
    const nuevos = r.registrados.map((x) => x.id);
    setIds(nuevos);
    setOmitidos(r.omitidos);

    // Primera consulta, de a 3 por llamada (respeto con la fuente y con el tiempo límite)
    let quedan = nuevos.length;
    while (quedan > 0) {
      const res = await fetch("/api/procesos/consultar-pendientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: nuevos }),
      }).catch(() => null);
      if (!res?.ok) {
        setFuenteCaida(true);
        break;
      }
      const d = (await res.json()) as { procesados: number; restantes: number; resultados: { estado: string }[] };
      if (d.procesados === 0) break;
      setHechos((h) => h + d.procesados);
      setEncontrados((e) => e + d.resultados.filter((x) => x.estado === "ok").length);
      quedan = d.restantes;
    }

    setInforme(await estadoDeLaCarga(nuevos).catch(() => []));
    setPaso("informe");
    corriendo.current = false;
  }

  function empezarDeNuevo() {
    setTexto("");
    setRevision(null);
    setIds([]);
    setOmitidos([]);
    setInforme([]);
    setError(null);
    setPaso("carga");
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Pasos actual={paso} />

      {paso === "carga" && (
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="radicados">Radicados</Label>
            <textarea
              id="radicados"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setRevision(null);
              }}
              rows={9}
              spellCheck={false}
              autoComplete="off"
              placeholder={"05001310300820190045000\n11001-31-03-001-2020-00123-00, 76001400300520210033400"}
              className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              aria-describedby="radicados-ayuda radicados-conteo"
            />
            <p id="radicados-ayuda" className="text-xs text-muted-foreground">
              Uno por línea o separados por espacio, coma o punto y coma. Con o sin guiones. Hasta{" "}
              {MAX_RADICADOS_PEGADOS} por tanda.
            </p>
            <p id="radicados-conteo" className="text-sm" aria-live="polite">
              <strong>{plural(lectura.validos.length, "radicado válido", "radicados válidos")}</strong>
              {lectura.invalidos.length > 0 && ` · ${plural(lectura.invalidos.length, "inválido", "inválidos")}`}
              {lectura.repetidos.length > 0 && ` · ${plural(lectura.repetidos.length, "repetido", "repetidos")}`}
              {lectura.excedentes > 0 && ` · ${lectura.excedentes} sobran (máximo ${MAX_RADICADOS_PEGADOS})`}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="fuente">Fuente</Label>
              <select
                id="fuente"
                value={fuente}
                onChange={(e) => {
                  setFuente(e.target.value);
                  setRevision(null);
                }}
                className={SELECT}
              >
                <option value="cpnu">Rama Judicial (CPNU)</option>
                <option value="samai" disabled>SAMAI (Consejo de Estado) — próximamente</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="responsable">Responsable de todos</Label>
              <select id="responsable" value={responsable} onChange={(e) => setResponsable(e.target.value)} className={SELECT}>
                <option value="">Sin responsable</option>
                {usuarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre}
                    {u.id === yo ? " (yo)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <Alerta tipo="error">{error}</Alerta>}

          {!revision ? (
            <Button
              type="button"
              size="lg"
              onClick={revisar}
              disabled={revisando || lectura.validos.length === 0}
              className="sm:justify-self-start"
            >
              {revisando ? <Loader2 className="animate-spin" aria-hidden /> : <ClipboardPaste aria-hidden />}
              {revisando ? "Revisando…" : "Revisar radicados"}
            </Button>
          ) : (
            <div className="grid gap-3 rounded-lg border bg-muted/30 p-4" role="status">
              {revision.nuevos.length > 0 ? (
                <p>
                  <strong>{plural(revision.nuevos.length, "radicado nuevo", "radicados nuevos")}</strong> para registrar y
                  buscar en la fuente.
                </p>
              ) : (
                <p>
                  <strong>No hay radicados nuevos:</strong> todos ya estaban registrados o no son válidos.
                </p>
              )}
              {revision.limite && (
                <Alerta tipo="info">
                  Solo caben {plural(revision.disponibles, "proceso más", "procesos más")} en tu plan; los demás no se
                  registrarán. {revision.limite}
                </Alerta>
              )}
              <ListaOmitidos omitidos={revision.omitidos} />
              <div className="flex flex-col gap-2 sm:flex-row">
                {revision.nuevos.length > 0 && revision.disponibles > 0 && (
                  <Button type="button" size="lg" onClick={registrarYBuscar}>
                    <Search aria-hidden /> Registrar y buscar{" "}
                    {plural(Math.min(revision.nuevos.length, revision.disponibles), "proceso", "procesos")}
                  </Button>
                )}
                <Button type="button" variant="outline" size="lg" onClick={() => setRevision(null)}>
                  Corregir la lista
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {paso === "busqueda" && (
        <div className="grid gap-3 rounded-lg border bg-primary/5 p-4" role="status" aria-live="polite">
          <p className="flex items-center gap-2 font-medium">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {ids.length === 0
              ? "Registrando los procesos…"
              : `Buscando en la fuente: ${hechos.toLocaleString("es-CO")} de ${ids.length.toLocaleString("es-CO")}`}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-primary/10">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${ids.length ? Math.round((hechos / ids.length) * 100) : 0}%` }}
            />
          </div>
          {hechos > 0 && <p className="text-sm">{plural(encontrados, "encontrado", "encontrados")} hasta ahora.</p>}
          <p className="text-xs text-muted-foreground">
            Los procesos ya quedaron registrados. Si cierras esta página, el robot de Walaw termina la búsqueda esta
            madrugada.
          </p>
        </div>
      )}

      {paso === "informe" && (
        <Informe
          informe={informe}
          ids={ids}
          omitidos={omitidos}
          fuenteCaida={fuenteCaida}
          onOtra={empezarDeNuevo}
        />
      )}
    </div>
  );
}

function Informe({
  informe,
  ids,
  omitidos,
  fuenteCaida,
  onOtra,
}: {
  informe: FilaInforme[];
  ids: string[];
  omitidos: Omitido[];
  fuenteCaida: boolean;
  onOtra: () => void;
}) {
  const cuenta = (e: string) => informe.filter((f) => f.estado === e).length;
  const tarjetas = [
    { n: cuenta("ok"), texto: "Encontrados y vigilados", tono: "text-emerald-700 dark:text-emerald-400" },
    { n: cuenta("no_encontrado"), texto: "No encontrados en la fuente", tono: "text-amber-700 dark:text-amber-400" },
    { n: cuenta("error") + cuenta("pendiente"), texto: "Por consultar (el robot sigue)", tono: "text-muted-foreground" },
    { n: omitidos.filter((o) => o.motivo === "registrado").length, texto: "Ya estaban registrados", tono: "text-muted-foreground" },
    { n: omitidos.filter((o) => o.motivo === "invalido").length, texto: "Inválidos", tono: "text-red-700 dark:text-red-400" },
    { n: omitidos.filter((o) => o.motivo === "repetido").length, texto: "Repetidos en lo pegado", tono: "text-muted-foreground" },
  ];
  const sinCupo = omitidos.filter((o) => o.motivo === "sin_cupo").length;

  return (
    <div className="grid gap-5">
      <Alerta tipo="exito" className="flex items-start gap-2">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Carga terminada: se registraron <strong>{plural(ids.length, "proceso", "procesos")}</strong>. Desde ahora Walaw
          los revisa cada madrugada y cada tarde.
        </span>
      </Alerta>
      {fuenteCaida && (
        <Alerta tipo="info">La fuente no respondió durante la búsqueda. Los que faltan se consultan en la próxima revisión.</Alerta>
      )}
      {cuenta("no_encontrado") > 0 && (
        <Alerta tipo="info" data-prueba="aviso-no-encontrados">
          {cuenta("no_encontrado") === 1
            ? "1 radicado no aparece en la Rama Judicial."
            : `${cuenta("no_encontrado").toLocaleString("es-CO")} radicados no aparecen en la Rama Judicial.`}{" "}
          Revisa los 23 dígitos: si hay un error, elimínalo desde Procesos (filtro &quot;No encontrados&quot;). Si el radicado
          está bien (p. ej. un proceso recién repartido), déjalo: Walaw lo vuelve a buscar en cada revisión.
        </Alerta>
      )}
      {sinCupo > 0 && (
        <Alerta tipo="info">{plural(sinCupo, "radicado no cupo", "radicados no cupieron")} en tu plan y no se registraron.</Alerta>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tarjetas.map((t) => (
          <div key={t.texto} className="rounded-lg border p-3">
            <dt className="text-xs text-muted-foreground">{t.texto}</dt>
            <dd className={`text-2xl font-semibold ${t.tono}`}>{t.n.toLocaleString("es-CO")}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-2 sm:flex-row">
        <form method="post" action="/app/procesos/pegar/informe">
          <input type="hidden" name="datos" value={JSON.stringify({ ids, omitidos })} />
          <Button type="submit" variant="outline" className="w-full sm:w-auto">
            <Download aria-hidden /> Descargar informe (Excel)
          </Button>
        </form>
        <Button asChild>
          <Link href="/app/procesos">Ver mis procesos</Link>
        </Button>
        <Button type="button" variant="ghost" onClick={onOtra}>
          Pegar otra tanda
        </Button>
      </div>

      {informe.length > 0 && (
        <section aria-labelledby="detalle-carga">
          <h2 id="detalle-carga" className="mb-2 text-sm font-medium">
            Procesos registrados
          </h2>
          <ul className="divide-y rounded-lg border text-sm">
            {informe.map((f) => (
              <li key={f.id} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link href={`/app/procesos/${f.id}`} className="break-all font-mono text-xs font-medium hover:underline">
                    {radicadoLegible(f.radicado)}
                  </Link>
                  {f.despacho && <p className="truncate text-xs text-muted-foreground">{titulo(f.despacho)}</p>}
                </div>
                <span
                  className={`shrink-0 text-xs font-medium ${f.estado === "ok" ? "text-emerald-700 dark:text-emerald-400" : f.estado === "no_encontrado" ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}
                >
                  {RESULTADOS[f.estado] ?? f.estado}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ListaOmitidosFinal omitidos={omitidos} />
    </div>
  );
}

function ListaOmitidosFinal({ omitidos }: { omitidos: Omitido[] }) {
  if (omitidos.length === 0) return null;
  return (
    <section aria-labelledby="no-registrados">
      <h2 id="no-registrados" className="mb-2 text-sm font-medium">
        No registrados
      </h2>
      <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border text-sm">
        {omitidos.map((o, i) => (
          <li key={i} className="px-3 py-2">
            <span className="block break-all font-mono text-xs">{radicadoLegible(o.radicado)}</span>
            {MOTIVOS[o.motivo]}
            {o.detalle && <span className="text-muted-foreground"> · {o.detalle}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
