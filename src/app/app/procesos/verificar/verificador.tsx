"use client";

import { Check, Copy, ListChecks, Loader2, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { radicadoLegible, titulo } from "@/lib/formato";
import { leerRadicadosPegados, MAX_RADICADOS_PEGADOS } from "@/lib/pegar-radicados";

import { verificarRadicados, type FilaVerificacion, type Verificacion } from "../pegar/acciones";
import { AsistentePegar } from "../pegar/asistente";

type Usuario = { id: string; nombre: string };
type Filtro = "todos" | FilaVerificacion["estado"] | "invalido";

const ESTADOS: Record<FilaVerificacion["estado"], { texto: string; tono: string }> = {
  no_registrado: { texto: "No registrado", tono: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
  vigilado: { texto: "Ya vigilado", tono: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" },
  archivado: { texto: "Archivado (sin vigilancia)", tono: "bg-muted text-muted-foreground" },
};

function plural(n: number, uno: string, varios: string) {
  return `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
}

export function Verificador({ usuarios, yo }: { usuarios: Usuario[]; yo: string }) {
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState<Verificacion | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [copiado, setCopiado] = useState(false);
  const [registrar, setRegistrar] = useState<string | null>(null);
  const [verificando, iniciar] = useTransition();
  const lectura = useMemo(() => leerRadicadosPegados(texto), [texto]);

  if (registrar !== null) {
    return (
      <div className="grid gap-4">
        <Alerta tipo="info">
          Estos son los radicados que te faltan. Revísalos y Walaw los registra y los busca en la fuente.{" "}
          <button type="button" className="font-medium underline" onClick={() => setRegistrar(null)}>
            Volver a la verificación
          </button>
        </Alerta>
        <AsistentePegar usuarios={usuarios} yo={yo} textoInicial={registrar} />
      </div>
    );
  }

  function verificar() {
    iniciar(async () => {
      setResultado(await verificarRadicados(texto));
      setFiltro("todos");
      setCopiado(false);
    });
  }

  const filas = resultado?.filas ?? [];
  const faltan = filas.filter((f) => f.estado === "no_registrado");
  const cuenta = {
    todos: filas.length + (resultado?.invalidos.length ?? 0),
    no_registrado: faltan.length,
    vigilado: filas.filter((f) => f.estado === "vigilado").length,
    archivado: filas.filter((f) => f.estado === "archivado").length,
    invalido: resultado?.invalidos.length ?? 0,
  };
  const filtros: { id: Filtro; texto: string }[] = [
    { id: "todos", texto: "Todos" },
    { id: "no_registrado", texto: "No registrados" },
    { id: "vigilado", texto: "Ya vigilados" },
    { id: "archivado", texto: "Archivados" },
    { id: "invalido", texto: "Inválidos" },
  ];
  const visibles = filtro === "todos" ? filas : filtro === "invalido" ? [] : filas.filter((f) => f.estado === filtro);
  const verInvalidos = filtro === "todos" || filtro === "invalido";

  async function copiarFaltantes() {
    try {
      await navigator.clipboard.writeText(faltan.map((f) => f.radicado).join("\n"));
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="grid gap-2">
        <Label htmlFor="radicados">Radicados</Label>
        <textarea
          id="radicados"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setResultado(null);
          }}
          rows={7}
          spellCheck={false}
          autoComplete="off"
          placeholder={"05001310300820190045000\n11001-31-03-001-2020-00123-00"}
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          aria-describedby="radicados-conteo"
        />
        <p id="radicados-conteo" className="text-sm" aria-live="polite">
          <strong>{plural(lectura.validos.length, "radicado válido", "radicados válidos")}</strong>
          {lectura.invalidos.length > 0 && ` · ${plural(lectura.invalidos.length, "inválido", "inválidos")}`}
          {lectura.repetidos.length > 0 && ` · ${plural(lectura.repetidos.length, "repetido", "repetidos")}`}
          {lectura.excedentes > 0 && ` · solo se verifican los primeros ${MAX_RADICADOS_PEGADOS}`}
        </p>
        <Button
          type="button"
          size="lg"
          onClick={verificar}
          disabled={verificando || lectura.validos.length + lectura.invalidos.length === 0}
          className="sm:justify-self-start"
        >
          {verificando ? <Loader2 className="animate-spin" aria-hidden /> : <ListChecks aria-hidden />}
          {verificando ? "Verificando…" : "Verificar"}
        </Button>
      </div>

      {resultado?.error && <Alerta tipo="error">{resultado.error}</Alerta>}

      {resultado && !resultado.error && (
        <section className="grid gap-4" aria-labelledby="resultado-verificacion">
          <h2 id="resultado-verificacion" className="sr-only">
            Resultado
          </h2>
          <div role="status" className="rounded-lg border bg-muted/30 p-4">
            {faltan.length > 0 ? (
              <p>
                Te {faltan.length === 1 ? "falta" : "faltan"}{" "}
                <strong>{plural(faltan.length, "proceso por registrar", "procesos por registrar")}</strong> de{" "}
                {plural(filas.length, "radicado verificado", "radicados verificados")}.
              </p>
            ) : filas.length > 0 ? (
              <p className="flex items-center gap-2">
                <Check className="size-4 text-emerald-700" aria-hidden />
                <span>
                  <strong>No te falta ninguno:</strong> Walaw ya tiene registrados todos los radicados que pegaste.
                </span>
              </p>
            ) : (
              <p>No había radicados válidos para verificar.</p>
            )}
            {faltan.length > 0 && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Button type="button" onClick={() => setRegistrar(faltan.map((f) => f.radicado).join("\n"))}>
                  <Plus aria-hidden /> Registrar los que faltan
                </Button>
                <Button type="button" variant="outline" onClick={copiarFaltantes}>
                  {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
                  {copiado ? "Copiados" : "Copiar los que faltan"}
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar resultado">
            {filtros.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltro(f.id)}
                aria-pressed={filtro === f.id}
                className={`rounded-full border px-3 py-1 text-xs ${filtro === f.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}
              >
                {f.texto} ({cuenta[f.id].toLocaleString("es-CO")})
              </button>
            ))}
          </div>

          <ul className="divide-y rounded-lg border text-sm">
            {visibles.map((f) => (
              <li key={f.radicado} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  {f.id ? (
                    <Link href={`/app/procesos/${f.id}`} className="break-all font-mono text-xs font-medium hover:underline">
                      {radicadoLegible(f.radicado)}
                    </Link>
                  ) : (
                    <span className="break-all font-mono text-xs font-medium">{radicadoLegible(f.radicado)}</span>
                  )}
                  {(f.alias || f.despacho) && (
                    <p className="truncate text-xs text-muted-foreground">{f.alias || titulo(f.despacho)}</p>
                  )}
                </div>
                <span className={`shrink-0 self-start rounded-full px-2 py-0.5 text-xs font-medium sm:self-center ${ESTADOS[f.estado].tono}`}>
                  {ESTADOS[f.estado].texto}
                </span>
              </li>
            ))}
            {verInvalidos &&
              resultado.invalidos.map((i, n) => (
                <li key={`inv-${n}`} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <span className="break-all font-mono text-xs">{i.valor}</span>
                    <p className="text-xs text-muted-foreground">{i.motivo}</p>
                  </div>
                  <span className="shrink-0 self-start rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-900 dark:bg-red-950 dark:text-red-200 sm:self-center">
                    Inválido
                  </span>
                </li>
              ))}
            {visibles.length === 0 && !(verInvalidos && resultado.invalidos.length > 0) && (
              <li className="px-3 py-4 text-center text-muted-foreground">Nada en este filtro.</li>
            )}
          </ul>
          {resultado.repetidos > 0 && (
            <p className="text-xs text-muted-foreground">
              {plural(resultado.repetidos, "radicado venía repetido", "radicados venían repetidos")} en la lista; se muestra una
              vez.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
