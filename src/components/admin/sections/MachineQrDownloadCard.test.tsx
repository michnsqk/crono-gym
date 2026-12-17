/**
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { APP_BASE_URL } from "@/lib/appUrl";
import { MachineQrDownloadCard } from "./MachineQrDownloadCard";
import * as gymOps from "@/services/gymOperationsService";

vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn(async () => "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB"),
    toCanvas: vi.fn(async () => undefined),
  },
}));

describe("MachineQrDownloadCard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("unifies the station count across heading and PDF button (75 active stations, excluding CG-EQP-0058)", async () => {
    const stations = gymOps.getPrintableQrStations();
    expect(stations.length).toBe(75);
    expect(stations.some((s) => s.id === "CG-EQP-0058")).toBe(false);

    render(<MachineQrDownloadCard />);

    expect(
      screen.getByRole("heading", { name: `Códigos QR por Estación (${stations.length} equipos)` }),
    ).toBeTruthy();

    expect(
      screen.getByRole("button", { name: new RegExp(`Descargar PDF \\(${stations.length}\\)`, "i") }),
    ).toBeTruthy();

    await waitFor(() => {
      const pngBtn = screen.getByRole("button", { name: /Descargar PNG \(CG-EQP-0001\)/i });
      expect((pngBtn as HTMLButtonElement).disabled).toBe(false);
    });
  });

  it("applies anti-overflow classes on card, URL, and h-12 PNG download button", async () => {
    render(<MachineQrDownloadCard />);

    const card = screen.getByLabelText("Generador de QR por estación física");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).toContain("overflow-hidden");

    const urlNode = screen.getByText(/\/maquina\/CG-EQP-0001$/i);
    expect(urlNode.textContent).toBe(`${APP_BASE_URL}/maquina/CG-EQP-0001`);
    expect(urlNode.className).toContain("truncate");
    expect(urlNode.className).toContain("max-w-full");

    await waitFor(() => {
      const pngBtn = screen.getByRole("button", { name: /Descargar PNG \(CG-EQP-0001\)/i });
      expect(pngBtn.className).toContain("w-full");
      expect(pngBtn.className).toContain("h-12");
      expect(pngBtn.className).toContain("max-w-full");
    });
  });

  it("shows loading state and disables duplicate clicks while generating the PDF sheet", async () => {
    let resolvePdf!: (count: number) => void;
    const pdfPromise = new Promise<number>((resolve) => {
      resolvePdf = resolve;
    });

    const downloadSpy = vi
      .spyOn(gymOps, "downloadMachineQrSheetPdf")
      .mockImplementation(async (opts) => {
        opts?.onProgress?.(2, 9);
        return pdfPromise;
      });

    render(<MachineQrDownloadCard />);

    const pdfBtn = screen.getByRole("button", { name: /Descargar PDF \(75\)/i }) as HTMLButtonElement;

    act(() => {
      fireEvent.click(pdfBtn);
    });

    expect(pdfBtn.disabled).toBe(true);
    expect(pdfBtn.textContent).toContain("Generando PDF (2/9)...");

    // Second click while busy should not trigger a duplicate call
    fireEvent.click(pdfBtn);
    expect(downloadSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePdf(75);
      await pdfPromise;
    });

    expect(pdfBtn.disabled).toBe(false);
    expect(pdfBtn.textContent).toContain("Descargar PDF (75)");
  });

  it("keeps desktop print view available as a secondary action", () => {
    const printSpy = vi
      .spyOn(gymOps, "openPrintableMachineQrSheet")
      .mockImplementation(() => undefined);

    render(<MachineQrDownloadCard />);

    const printBtn = screen.getByRole("button", {
      name: /Abrir vista de impresión de planilla/i,
    });
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalledTimes(1);
  });
});
