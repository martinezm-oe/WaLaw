"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { generarLlavesVapid } from "@/lib/vapid";

/**
 * Genera las llaves VAPID de las notificaciones EN EL NAVEGADOR del dueño: la privada nunca pasa por
 * Walaw ni por ningún chat. El dueño las copia directo a Vercel.
 */
export function GeneradorLlaves() {
  const [llaves, setLlaves] = useState<{ publica: string; privada: string } | null>(null);
  const [copiada, setCopiada] = useState<string | null>(null);

  async function generar() {
    setLlaves(await generarLlavesVapid());
  }

  const fila = (nombre: string, valor: string, tipo: string) => (
    <div className="grid gap-1">
      <p className="text-xs font-medium">
        Key: <code className="rounded bg-muted px-1">{nombre}</code> · Type: <strong>{tipo}</strong>
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded border bg-muted/40 px-2 py-1 text-xs" data-llave={nombre}>
          {valor}
        </code>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard?.writeText(valor).catch(() => {});
            setCopiada(nombre);
            setTimeout(() => setCopiada(null), 2000);
          }}
          aria-label={`Copiar ${nombre}`}
        >
          {copiada === nombre ? <Check aria-hidden /> : <Copy aria-hidden />}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="grid gap-3 text-sm">
      {!llaves ? (
        <Button onClick={generar} className="justify-self-start">
          <KeyRound aria-hidden /> Generar llaves
        </Button>
      ) : (
        <>
          <ol className="ml-5 list-decimal space-y-1 text-muted-foreground">
            <li>En Vercel → Environment Variables, agrega estas dos (Production y Preview).</li>
            <li>Luego Deployments → ⋯ → Redeploy. No cierres esta página antes de copiarlas: no se guardan.</li>
          </ol>
          {fila("NEXT_PUBLIC_VAPID_PUBLIC_KEY", llaves.publica, "Config")}
          {fila("VAPID_PRIVATE_KEY", llaves.privada, "Secret")}
        </>
      )}
    </div>
  );
}
