import { deflateRawSync, deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { extractIndexableTextFromBuffer } from "@/lib/rag-service";

function buildMinimalZipWithDocxXml(filename: string, xmlContent: string): Buffer {
  const nameBuf = Buffer.from(filename, "utf8");
  const rawBuf = Buffer.from(xmlContent, "utf8");
  const compressed = deflateRawSync(rawBuf);

  const localHeader = Buffer.alloc(30 + nameBuf.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(0, 6);
  localHeader.writeUInt16LE(8, 8);
  localHeader.writeUInt32LE(compressed.length, 18);
  localHeader.writeUInt32LE(rawBuf.length, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);
  nameBuf.copy(localHeader, 30);

  const cdOffset = localHeader.length + compressed.length;
  const cdHeader = Buffer.alloc(46 + nameBuf.length);
  cdHeader.writeUInt32LE(0x02014b50, 0);
  cdHeader.writeUInt16LE(20, 4);
  cdHeader.writeUInt16LE(20, 6);
  cdHeader.writeUInt16LE(0, 8);
  cdHeader.writeUInt16LE(8, 10);
  cdHeader.writeUInt32LE(compressed.length, 20);
  cdHeader.writeUInt32LE(rawBuf.length, 24);
  cdHeader.writeUInt16LE(nameBuf.length, 28);
  cdHeader.writeUInt32LE(0, 42);
  nameBuf.copy(cdHeader, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdHeader.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([localHeader, compressed, cdHeader, eocd]);
}

describe("extractIndexableTextFromBuffer (.docx & .pdf)", () => {
  it("mengekstrak paragraf teks dari arsip ZIP word/document.xml pada .docx", () => {
    const docxXml = `<?xml version="1.0" encoding="UTF-8"?>
      <w:document>
        <w:body>
          <w:p><w:r><w:t>Pedoman Kerukunan Cirebon</w:t></w:r></w:p>
          <w:p><w:r><w:t>Hargai tetangga &amp; dialog damai.</w:t></w:r></w:p>
        </w:body>
      </w:document>`;
    const buf = buildMinimalZipWithDocxZip(docxXml);
    const extracted = extractIndexableTextFromBuffer(buf, ".docx");
    expect(extracted).toContain("Pedoman Kerukunan Cirebon");
    expect(extracted).toContain("Hargai tetangga & dialog damai.");
  });

  it("mengekstrak teks dari stream FlateDecode pada .pdf", () => {
    const pdfCommands = "BT /F1 12 Tf 72 720 Td (Fakta Historis Cirebon 2026) Tj [(Mari jaga ) -10 (persaudaraan)] TJ ET";
    const compressedStream = deflateSync(Buffer.from(pdfCommands, "latin1"));
    const pdfBuffer = Buffer.concat([
      Buffer.from("%PDF-1.4\n1 0 obj\n<< /Length " + compressedStream.length + " /Filter /FlateDecode >>\nstream\n", "latin1"),
      compressedStream,
      Buffer.from("\nendstream\nendobj\n%%EOF", "latin1"),
    ]);

    const extracted = extractIndexableTextFromBuffer(pdfBuffer, ".pdf");
    expect(extracted).toContain("Fakta Historis Cirebon 2026");
    expect(extracted).toContain("Mari jaga persaudaraan");
  });
});

function buildMinimalZipWithDocxZip(xml: string): Buffer {
  return buildMinimalZipWithDocxXml("word/document.xml", xml);
}
