import type { MetadataRoute } from "next";

import { urlSitio } from "@/lib/sitio";

/** Los buscadores pueden indexar la página pública, nunca la app ni las APIs. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/planes", "/registro", "/privacidad", "/terminos"], disallow: ["/app", "/api", "/invitacion", "/auth"] },
    sitemap: `${urlSitio()}/sitemap.xml`,
  };
}
