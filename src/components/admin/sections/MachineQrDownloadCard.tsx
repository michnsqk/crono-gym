/**
 * MachineQrDownloadCard.tsx — Apple HIG OLED tool inside AdminHub to preview
 * and download individual high-res PNG QR stickers (`/maquina/CG-EQP-XXXX`)
 * or open the full printable sheet for all active Cronos Gym stations.
 */

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer, QrCode } from "lucide-react";
import { equipmentMap } from "@/data/equipmentMap";
import { AppleSelect } from "@/components/ui/AppleSelect";
import { ACCENT, GLASS, SURFACE, TEXT } from "@/design/tokens";
import { hapticLight, hapticSuccess } from "@/lib/pwa/haptics";
import { openPrintableMachineQrSheet } from "@/services/gymOperationsService";

export function MachineQrDownloadCard() {
  const stationOptions = useMemo(
    () =>
      Object.values(equipmentMap)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((m) => ({
          value: m.id,
          label: `${m.id} · ${m.name}`,
        })),
    [],
  );

  const [selectedId, setSelectedId] = useState<string>(
    stationOptions[0]?.value ?? "CG-EQP-0001",
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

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

  return (
    <section
      aria-label="Generador de QR por estación física"
      className="space-y-4 rounded-2xl border p-4"
      style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <QrCode size={18} style={{ color: ACCENT.base }} aria-hidden="true" />
            <h3 className="text-sm font-bold text-white">
              Códigos QR por Estación ({stationOptions.length} equipos)
            </h3>
          </div>
          <p className="mt-1 text-xs" style={{ color: TEXT.secondary }}>
            Descarga el sticker individual de cualquier estación para pegar en la máquina o abre la planilla completa de impresión.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            openPrintableMachineQrSheet();
          }}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-transform duration-150 active:scale-[0.98]"
          style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.borderStrong, color: TEXT.primary }}
        >
          <Printer size={15} aria-hidden="true" />
          <span>Imprimir planilla ({stationOptions.length})</span>
        </button>
      </div>

      <AppleSelect
        value={selectedId}
        onChange={setSelectedId}
        options={stationOptions}
        ariaLabel="Estación física CG-EQP"
      />

      <div className="flex flex-col items-center gap-4 sm:flex-row">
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

        <div className="min-w-0 flex-1 space-y-2">
          <p className="font-mono text-xs font-bold tabular-nums" style={{ color: ACCENT.text }}>
            {selectedId}
          </p>
          <p className="truncate text-sm font-bold text-white">{machineName}</p>
          <p className="truncate font-mono text-[11px]" style={{ color: TEXT.tertiary }}>
            {targetUrl}
          </p>
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={handleDownloadPng}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-transform duration-150 active:scale-[0.98] disabled:opacity-40 sm:w-auto"
            style={{ backgroundColor: ACCENT.base, color: TEXT.onAccent }}
          >
            <Download size={15} aria-hidden="true" />
            <span>Descargar PNG ({selectedId})</span>
          </button>
        </div>
      </div>
    </section>
  );
}
