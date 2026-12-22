/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { WeekPoint } from "@/hooks/useGymData";
import { ConsistencyTracker } from "./ConsistencyTracker";

afterEach(cleanup);

const WEEK: WeekPoint[] = [
  { label: "lun", date: "2026-10-19", count: 1 },
  { label: "mar", date: "2026-10-20", count: 0 },
  { label: "mié", date: "2026-10-21", count: 2 },
  { label: "jue", date: "2026-10-22", count: 0 },
  { label: "vie", date: "2026-10-23", count: 1 },
  { label: "sáb", date: "2026-10-24", count: 0 },
  { label: "dom", date: "2026-10-25", count: 0 },
];

const FOUR_WEEKS: WeekPoint[] = [
  { label: "S1", date: "2026-9-28", count: 3 },
  { label: "S2", date: "2026-10-5", count: 0 },
  { label: "S3", date: "2026-10-12", count: 4 },
  { label: "S4", date: "2026-10-19", count: 5 },
];

describe("ConsistencyTracker", () => {
  it("renderiza 7 días en modo 7D por defecto y cambia a las 4 semanas reales en modo 4S", () => {
    render(<ConsistencyTracker week={WEEK} fourWeeks={FOUR_WEEKS} />);

    expect(screen.getByRole("radio", { name: "7D" }).getAttribute("aria-checked")).toBe("true");
    expect(document.querySelectorAll('[data-active="true"]')).toHaveLength(3);
    expect(document.querySelectorAll('[data-active="false"]')).toHaveLength(4);

    fireEvent.click(screen.getByRole("radio", { name: "4S" }));

    expect(screen.getByRole("radio", { name: "4S" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("S1")).toBeTruthy();
    expect(screen.getByText("S2")).toBeTruthy();
    expect(screen.getByText("S3")).toBeTruthy();
    expect(screen.getByText("S4")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("5")).toBeTruthy();
    expect(document.querySelectorAll('[data-active="true"]')).toHaveLength(3);
    expect(document.querySelectorAll('[data-active="false"]')).toHaveLength(1);
  });

  it("muestra 4 buckets vacíos S1..S4 (count 0) en modo 4S si fourWeeks llega vacío y NUNCA recorta week.slice(0, 4)", () => {
    render(<ConsistencyTracker week={WEEK} fourWeeks={[]} />);

    fireEvent.click(screen.getByRole("radio", { name: "4S" }));

    expect(screen.getByText("S1")).toBeTruthy();
    expect(screen.getByText("S2")).toBeTruthy();
    expect(screen.getByText("S3")).toBeTruthy();
    expect(screen.getByText("S4")).toBeTruthy();
    // Ninguna barra activa (en WEEK había 1 en lun y 2 en mié, que NO deben filtrarse a 4S)
    expect(document.querySelectorAll('[data-active="true"]')).toHaveLength(0);
    expect(document.querySelectorAll('[data-active="false"]')).toHaveLength(4);
  });

  it("no utiliza clases Tailwind from-red-* ni to-red-*", () => {
    const { container } = render(<ConsistencyTracker week={WEEK} fourWeeks={FOUR_WEEKS} />);
    expect(container.innerHTML).not.toMatch(/from-red-|to-red-|bg-red-/);
  });
});
