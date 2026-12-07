/**
 * MachineQrDownloadCard.tsx — Apple HIG OLED tool inside AdminHub to preview
 * and download individual high-res PNG QR stickers (`/maquina/CG-EQP-XXXX`)
 * or download the full paginated PDF sheet for all active Cronos Gym stations.
 */

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Download, FileText, Printer, QrCode } from "lucide-react";
import { equipmentMap } from "@/data/equipmentMap";
import { AppleSelect } from "@/components/ui/AppleSelect";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import {
  downloadMachineQrSheetPdf,
  getPrintableQrStations,
  openPrintableMachineQrSheet,
} from "@/services/gymOperationsService";

export function MachineQrDownloadCard() {
  const stationOptions = useMemo(
    () =>
      getPrintableQrStations().map((m) => ({
        value: m.id,
        label: `${m.id} · ${m.name}`,
      })),
    [],
  );

  const [selectedId, setSelectedId] = useState<string>(
    stationOptions[0]?.value ?? "CG-EQP-0001",
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<string>("");
  const [pdfError, setPdfError] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://cronogym.vercel.app";
  const targetUrl = `${origin}/maquina/${selectedId}`;
  const machineName = equipmentMap[selectedId]?.name ?? selectedId;

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(targetUrl, {
      width: 512,
      margin: 2,
      color: {
        dark: SURFACE.base,
        light: TEXT.primary,
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [targetUrl]);

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    hapticSuccess();
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `qr-${selectedId.toLowerCase()}.png`;
    a.click();
  };

  const handleDownloadPdfSheet = async () => {
    if (pdfBusy) return;
    hapticLight();
    setPdfBusy(true);
    setPdfError(null);
    setPdfProgress("");
    try {
      await downloadMachineQrSheetPdf({
        baseOrigin: origin,
        onProgress: (currentPage, totalPages) => {
          setPdfProgress(`${currentPage}/${totalPages}`);
        },
      });
      hapticSuccess();
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "No se pudo generar la planilla PDF.",
      );
    } finally {
      setPdfBusy(false);
      setPdfProgress("");
    }
  };

  return (
    <section
      aria-label="Generador de QR por estación física"
      className="min-w-0 w-full max-w-full space-y-4 overflow-hidden rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex min-w-0 w-full max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <QrCode size={18} className="shrink-0" style={{ color: ACCENT.base }} aria-hidden="true" />
            <h3 className="w-full break-words text-sm font-bold text-white">
              Códigos QR por Estación ({stationOptions.length} equipos)
            </h3>
          </div>
          <p className="mt-1 break-words text-xs" style={{ color: TEXT.secondary }}>
            Descarga el sticker individual en PNG o descarga la planilla completa paginada en PDF lista para imprimir.
          </p>
        </div>

        <div className="flex min-w-0 w-full max-w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleDownloadPdfSheet()}
            className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-50 sm:flex-initial"
            style={{
              backgroundColor: SURFACE.l2,
              borderColor: GLASS.borderStrong,
              color: TEXT.primary,
            }}
          >
            <FileText size={15} className="shrink-0" aria-hidden="true" />
            <span className="truncate font-mono tabular-nums">
              {pdfBusy
                ? `Generando PDF${pdfProgress ? ` (${pdfProgress})` : ""}...`
                : `Descargar PDF (${stationOptions.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticLight();
              openPrintableMachineQrSheet();
            }}
            aria-label="Abrir vista de impresión de planilla"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: SURFACE.l2,
              borderColor: GLASS.border,
              color: TEXT.secondary,
            }}
          >
            <Printer size={15} className="shrink-0" aria-hidden="true" />
            <span>Imprimir</span>
          </button>
        </div>
      </div>

      {pdfError && (
        <p role="alert" className="break-words text-xs font-medium" style={{ color: STATUS.error.text }}>
          {pdfError}
        </p>
      )}

      <div className="min-w-0 w-full max-w-full">
        <AppleSelect
          value={selectedId}
          onChange={setSelectedId}
          options={stationOptions}
          ariaLabel="Estación física CG-EQP"
        />
      </div>

      <div className="flex min-w-0 w-full max-w-full flex-col items-center gap-4 sm:flex-row">
        <div
          className="flex h-36 w-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl border p-2"
          style={{ backgroundColor: TEXT.primary, borderColor: GLASS.borderStrong }}
        >
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Código QR para ${machineName}`}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-xs" style={{ color: TEXT.inverse }}>
              Generando QR…
            </span>
          )}
        </div>

        <div className="flex min-w-0 w-full max-w-full flex-1 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
          <p className="w-full font-mono text-xs font-bold tabular-nums" style={{ color: ACCENT.text }}>
            {selectedId}
          </p>
          <p className="w-full break-words text-sm font-bold text-white">{machineName}</p>
          <p
            className="w-full max-w-full truncate font-mono text-xs"
            style={{ color: TEXT.tertiary }}
            title={targetUrl}
          >
            {targetUrl}
          </p>
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={handleDownloadPng}
            className="inline-flex h-12 w-full max-w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-transform active:scale-[0.98] disabled:opacity-40 sm:w-auto"
            style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
          >
            <Download size={15} className="shrink-0" aria-hidden="true" />
            <span className="truncate font-mono tabular-nums">Descargar PNG ({selectedId})</span>
          </button>
        </div>
      </div>
    </section>
  );
}
