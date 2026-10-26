# DECISIONES — Walaw

Registro de decisiones técnicas, en lenguaje simple. La más reciente va al final.

## D1 · Next.js 15 (no 16) — 2026-10-26
Usamos Next.js 15.5, una versión estable y muy probada con Supabase y Vercel. Tiene todo lo que
necesitamos (App Router, rutas API, middleware). Subir de versión después es fácil.

## D2 · shadcn/ui configurado a mano — 2026-10-26
shadcn/ui no es una librería que se instala: son archivos de componentes que se copian al proyecto.
Normalmente se descargan con un comando, pero el entorno de nube donde trabajo no deja salir a esa
página. Por eso escribí `components.json` y los componentes (`button`, `card`) a mano. El resultado
es idéntico y en el futuro el comando `npx shadcn add ...` funcionará normal en un computador.

## D3 · Fuentes tipográficas del sistema — 2026-10-26
En vez de descargar fuentes de Google, usamos la fuente nativa de cada dispositivo (San Francisco en
iPhone, Roboto en Android, Segoe en Windows). Carga más rápido, se ve profesional y no depende de un
servicio externo.

## D4 · Modo demo mientras no haya Supabase — 2026-10-26
Si las llaves de Supabase no existen, la app no se rompe: detecta que falta la configuración
(`src/lib/supabase/env.ts`) y sigue funcionando. Así puedo avanzar sin esperar las cuentas.

## D5 · Service worker "primero la red" — 2026-10-26
La app es instalable en el celular (PWA). El service worker solo guarda en caché archivos estáticos
(íconos, estilos). Los datos de procesos SIEMPRE se piden frescos: un abogado nunca debe ver una
actuación vieja creyendo que es la actual. Sin internet se muestra una página "Sin conexión".

## D6 · Paleta azul marino sobria — 2026-10-26
Sector legal: colores sobrios (azul marino + blanco + grises), ícono propio con una "W" simple.
No se copia marca de ningún competidor.
