import type { MetadataRoute } from "next";

/** Los buscadores pueden indexar la página pública, nunca la app ni las APIs. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/planes"], disallow: ["/app", "/api", "/invitacion", "/auth"] },
  };
}
