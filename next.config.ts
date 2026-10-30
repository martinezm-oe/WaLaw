import type { NextConfig } from "next";

// Encabezados de seguridad básicos para todas las páginas
const seguridad = [
  { key: "X-Frame-Options", value: "DENY" }, // nadie puede meter Walaw dentro de otra página
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: seguridad }];
  },
  // Direcciones que la gente escribe por costumbre (antes daban "página no encontrada")
  async redirects() {
    return [
      ...["/login", "/entrar", "/iniciar-sesion", "/signin"].map((source) => ({ source, destination: "/ingresar", permanent: false })),
      ...["/signup", "/registrarse", "/crear-cuenta"].map((source) => ({ source, destination: "/registro", permanent: false })),
    ];
  },
};

export default nextConfig;
