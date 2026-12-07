import { describe, expect, it } from "vitest";
import { buildMultiPageImagePdf } from "./imagePdfBuilder";

async function readBlobAscii(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return new TextDecoder("latin1").decode(new Uint8Array(buffer));
}

describe("buildMultiPageImagePdf", () => {
  it("throws when pages is empty", () => {
    expect(() => buildMultiPageImagePdf([])).toThrow(
      "Se requiere al menos una página para generar el PDF",
    );
  });

  it("builds a valid 1-page PDF blob", async () => {
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const blob = buildMultiPageImagePdf([
      { jpegBytes: fakeJpeg, width: 1240, height: 1754 },
    ]);

    expect(blob.type).toBe("application/pdf");
    const pdfText = await readBlobAscii(blob);
    expect(pdfText.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdfText).toContain("/Count 1");
    expect(pdfText).toContain("/Kids [3 0 R]");
    expect(pdfText).toContain("/Size 6");
    expect(pdfText).toContain("xref\n0 6\n");
    expect(pdfText.endsWith("%%EOF")).toBe(true);
  });

  it("builds a valid multi-page PDF blob with 3 pages", async () => {
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0x01, 0xff, 0xd9]);
    const blob = buildMultiPageImagePdf([
      { jpegBytes: fakeJpeg, width: 1240, height: 1754 },
      { jpegBytes: fakeJpeg, width: 1240, height: 1754 },
      { jpegBytes: fakeJpeg, width: 1240, height: 1754 },
    ]);

    expect(blob.type).toBe("application/pdf");
    const pdfText = await readBlobAscii(blob);
    expect(pdfText.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdfText).toContain("/Count 3");
    expect(pdfText).toContain("/Kids [3 0 R 6 0 R 9 0 R]");
    expect(pdfText).toContain("/Size 12");
    expect(pdfText).toContain("xref\n0 12\n");
    expect(pdfText.endsWith("%%EOF")).toBe(true);
  });
});
