import type { MetadataRoute } from "next";

import { urlSitio } from "@/lib/sitio";
import { VERSION_DOCUMENTOS } from "@/lib/legal";

/** Páginas públicas que los buscadores pueden mostrar. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = urlSitio();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/planes`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/registro`, changeFrequency: "yearly", priority: 0.6 },
    { url: `${base}/privacidad`, lastModified: VERSION_DOCUMENTOS, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/terminos`, lastModified: VERSION_DOCUMENTOS, changeFrequency: "yearly", priority: 0.2 },
  ];
}
