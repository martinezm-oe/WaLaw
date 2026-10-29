"use client";

import { Bell, BellOff, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

import { guardarAparato, probarNotificacion, quitarAparato } from "./push";

type Estado = "cargando" | "no-soportado" | "iphone-sin-instalar" | "bloqueado" | "activo" | "inactivo";

/** La llave pública VAPID viene en base64url; el navegador la pide como bytes. */
function bytesDeLlave(base64: string) {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const crudo = atob((base64 + relleno).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(crudo, (c) => c.charCodeAt(0));
}

const nombreDelAparato = () => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return "iPhone / iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "Navegador";
};

/** Ajustes → "Notificaciones en este aparato": activar, probar y desactivar. */
export function NotificacionesCelular({ llavePublica }: { llavePublica: string }) {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "exito" | "error" | "info"; texto: string } | null>(null);

  useEffect(() => {
    (async () => {
      const iphone = /iPhone|iPad/.test(navigator.userAgent);
      const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setEstado(iphone && !instalada ? "iphone-sin-instalar" : "no-soportado");
        return;
      }
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setEstado(sub ? "activo" : "inactivo");
    })().catch(() => setEstado("no-soportado"));
  }, []);

  async function activar() {
    setOcupado(true);
    setMensaje(null);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "bloqueado" : "inactivo");
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDeLlave(llavePublica) });
      const r = await guardarAparato(JSON.parse(JSON.stringify(sub)), nombreDelAparato());
      if (!r.ok) {
        await sub.unsubscribe();
        setMensaje({ tipo: "error", texto: r.error ?? "No se pudo activar." });
        return;
      }
      setEstado("activo");
      const prueba = await probarNotificacion();
      setMensaje({
        tipo: "exito",
        texto: prueba.enviados > 0 ? "Listo. Te enviamos una notificación de prueba." : "Listo. Las notificaciones quedaron activadas.",
      });
    } catch {
      setMensaje({ tipo: "error", texto: "Este navegador no dejó activar las notificaciones. Intenta de nuevo." });
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await quitarAparato(sub.endpoint);
        await sub.unsubscribe();
      }
      setEstado("inactivo");
      setMensaje({ tipo: "info", texto: "Este aparato ya no recibirá notificaciones." });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="grid gap-3 text-sm" data-estado-push={estado}>
      <p className="text-muted-foreground">
        Walaw te avisa en este aparato cuando haya actuaciones nuevas (en la mañana y en la tarde), aunque no tengas la app abierta.
      </p>
      {estado === "cargando" && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Cargando" />}
      {estado === "iphone-sin-instalar" && (
        <Alerta tipo="info">
          En iPhone, primero instala Walaw: en Safari toca <strong>Compartir</strong> → <strong>Agregar a pantalla de inicio</strong>,
          ábrela desde ese ícono y vuelve aquí.
        </Alerta>
      )}
      {estado === "no-soportado" && <Alerta tipo="info">Este navegador no permite notificaciones. Prueba con Chrome, Edge o Safari.</Alerta>}
      {estado === "bloqueado" && (
        <Alerta tipo="info">
          Bloqueaste las notificaciones para Walaw en este navegador. Actívalas en la configuración del sitio (el candado junto a la
          dirección) y vuelve a intentarlo.
        </Alerta>
      )}
      {estado === "inactivo" && (
        <Button onClick={activar} disabled={ocupado} className="justify-self-start">
          {ocupado ? <Loader2 className="animate-spin" aria-hidden /> : <Bell aria-hidden />} Activar notificaciones
        </Button>
      )}
      {estado === "activo" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
            <Bell className="size-4" aria-hidden /> Activadas en este aparato
          </span>
          <Button variant="outline" size="sm" onClick={desactivar} disabled={ocupado}>
            <BellOff aria-hidden /> Desactivar
          </Button>
        </div>
      )}
      {mensaje && <Alerta tipo={mensaje.tipo}>{mensaje.texto}</Alerta>}
    </div>
  );
}
