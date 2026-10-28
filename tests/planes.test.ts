import { describe, expect, it } from "vitest";

import { PLANES, simularPlan } from "@/lib/planes";

const precio = (id: string) => PLANES.find((p) => p.id === id)!.mensual;

describe("simulador de precios", () => {
  it("elige el plan más económico que cubre los procesos", () => {
    expect(simularPlan(80, 2)?.plan.id).toBe("basico");
    expect(simularPlan(100, 2)?.plan.id).toBe("basico");
    expect(simularPlan(101, 2)?.plan.id).toBe("profesional");
    expect(simularPlan(1500, 2)?.plan.id).toBe("firma");
  });

  it("también mira cuántas personas lo usarán", () => {
    expect(simularPlan(50, 5)?.plan.id).toBe("profesional");
    expect(simularPlan(50, 40)?.plan.id).toBe("firma");
  });

  it("más de lo que cubre el plan más grande: plan a la medida (null)", () => {
    expect(simularPlan(2001, 1)).toBeNull();
  });

  it("calcula anual, ahorro, costo por proceso y horas de revisión a mano", () => {
    const s = simularPlan(300, 3)!;
    expect(s.mensual).toBe(precio("profesional"));
    expect(s.anual).toBe(precio("profesional") * 10);
    expect(s.ahorroAnual).toBe(precio("profesional") * 2);
    expect(s.porProceso).toBe(Math.round(precio("profesional") / 300));
    // 300 procesos × 3 min × 22 días hábiles = 330 horas
    expect(s.horasManuales).toBe(330);
  });

  it("valores raros no rompen el cálculo", () => {
    expect(simularPlan(0, 0)?.plan.id).toBe("basico");
    expect(simularPlan(Number.NaN, Number.NaN)?.plan.id).toBe("basico");
  });
});
