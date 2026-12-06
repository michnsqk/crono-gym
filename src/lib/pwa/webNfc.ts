/**
 * webNfc.ts — Fail-silent Web NFC reader for physical `CG-EQP-XXXX` machine tags.
 * Gracefully degrades to unsupported on browsers/platforms without NDEFReader (e.g. iOS Safari).
 */

interface NdefRecordLike {
  recordType?: string;
  data?: DataView;
}

interface NdefReadingEventLike {
  message?: {
    records?: NdefRecordLike[];
  };
}

interface NdefReaderLike {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  onreading: ((event: NdefReadingEventLike) => void) | null;
  onreadingerror: (() => void) | null;
}

export function isWebNfcSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as unknown as { NDEFReader?: unknown }).NDEFReader === "function"
  );
}

export function extractEquipmentIdFromNfcText(rawText: string): string | null {
  const match = rawText.toUpperCase().match(/CG-EQP-\d{4}/);
  return match ? match[0] : null;
}

export async function startMachineNfcScan(
  onEquipmentDetected: (equipmentId: string) => void,
): Promise<() => void> {
  if (!isWebNfcSupported()) {
    return () => {};
  }

  const Ctor = (window as unknown as { NDEFReader: new () => NdefReaderLike }).NDEFReader;
  const controller = new AbortController();

  try {
    const reader = new Ctor();
    reader.onreading = (event) => {
      const records = event.message?.records ?? [];
      const decoder = new TextDecoder();
      for (const rec of records) {
        if (!rec.data) continue;
        const decoded = decoder.decode(rec.data);
        const eqId = extractEquipmentIdFromNfcText(decoded);
        if (eqId) {
          onEquipmentDetected(eqId);
          break;
        }
      }
    };
    reader.onreadingerror = () => {
      // Fail-silent on unreadable tag.
    };
    await reader.scan({ signal: controller.signal });
  } catch {
    // Permission denied, cancelled, or unsupported in embedded webview: fail silent.
  }

  return () => {
    controller.abort();
  };
}
