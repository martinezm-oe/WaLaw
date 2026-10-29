"use client";

import { useEffect } from "react";

/**
 * Tras registrar un proceso, Next.js conserva la posición de la página anterior: en el celular el abogado
 * bajaba hasta "Registrar proceso" y aterrizaba en medio de las actuaciones, sin ver la confirmación.
 * Este componente lleva la vista al inicio una sola vez, al abrir la página.
 */
export function SubirAlInicio() {
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);
  return null;
}
