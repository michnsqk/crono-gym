/**
 * imagePdfBuilder.ts — Minimal, dependency-free multi-page PDF 1.4 generator
 * embedding JPEG page images scaled cleanly onto A4/Letter media boxes.
 */

export interface PdfImagePage {
  jpegBytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * Builds a valid multi-page PDF Blob embedding one JPEG image per page,
 * centered and scaled proportionally to fit within `pageW x pageH` points.
 */
export function buildMultiPageImagePdf(
  pages: readonly PdfImagePage[],
  pageW = 595,
  pageH = 842,
): Blob {
  if (pages.length === 0) {
    throw new Error("Se requiere al menos una página para generar el PDF");
  }

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const totalObjs = 2 + pages.length * 3;
  const offsets: number[] = new Array(totalObjs + 1).fill(0);
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    cursor += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };
  const startObj = (id: number) => {
    offsets[id] = cursor;
    pushStr(`${id} 0 obj\n`);
  };

  pushStr("%PDF-1.4\n");

  // 1: Catalog
  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages tree
  const kidRefs = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${kidRefs}] /Count ${pages.length} >>\nendobj\n`);

  // 3..N: Page, Image XObject, Content stream per page
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const pageObjId = 3 + i * 3;
    const imgObjId = 4 + i * 3;
    const contentObjId = 5 + i * 3;

    const scale = Math.min(pageW / page.width, pageH / page.height);
    const drawW = Math.round(page.width * scale);
    const drawH = Math.round(page.height * scale);
    const drawX = Math.round((pageW - drawW) / 2);
    const drawY = Math.round((pageH - drawH) / 2);

    const contentStream = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
    const contentBytes = enc.encode(contentStream);

    startObj(pageObjId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );

    startObj(imgObjId);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`,
    );
    pushBytes(page.jpegBytes);
    pushStr("\nendstream\nendobj\n");

    startObj(contentObjId);
    pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr("endstream\nendobj\n");
  }

  const xrefStart = cursor;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const merged = new Uint8Array(cursor);
  let pos = 0;
  for (const part of chunks) {
    merged.set(part, pos);
    pos += part.length;
  }

  return new Blob([merged], { type: "application/pdf" });
}
