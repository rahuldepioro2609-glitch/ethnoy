// ELTNOY Document Utility Pack (₹300/year annual add-on for every Organisation Dashboard).
// Pure Node 22 binary converters (Word .docx <-> PDF, Images -> PDF, Merge PDF, Text -> PDF/Word)
// with zero external binaries or extra npm dependencies.
// Pack state is stored in `website_content.draft_json -> 'docUtilityPack'` (private to the institute
// and Super Admin; never exposed publicly) so it works immediately on existing PostgreSQL grants.
import { randomUUID } from 'node:crypto';
import { deflateRawSync, deflateSync, inflateRawSync, inflateSync } from 'node:zlib';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent, runAuditedTransaction } from './audit.js';
import { pool } from './db.js';
import {
  DOC_UTILITY_CREDITS_PER_FILE,
  DOC_UTILITY_FREE_FILES,
  DOC_UTILITY_GST_RATE,
  DOC_UTILITY_MAX_BATCH_FILES,
  DOC_UTILITY_MAX_FILE_BYTES,
  DOC_UTILITY_PLANS,
  computeDocUtilityExpiryIso,
  resolveDocUtilityPack,
  type DocUtilityConversionKind,
  type DocUtilityPackRecord,
  type DocUtilityPendingPurchase,
  type DocUtilityPlanId,
} from '../src/utils/docUtility.js';
import { requireCenterOwnerOnly, requireCenterPermission } from './centerRbac.js';

type Row = Record<string, unknown>;
interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}
export interface DocUtilityPool extends QueryClient {
  connect(): Promise<QueryClient & { release(): void }>;
}

const CENTER = [requireAuth, requireRoles('center')] as const;
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_INFLATE_BYTES = 24 * 1024 * 1024;
const MAX_PNG_PIXELS = 25_000_000;

const safeRequisitionUrlSchema = z.string().trim().max(500).refine(
  (v) => v === '' || /^https?:\/\//i.test(v),
  'Requisition form URL must start with http:// or https://.',
).optional();

const activateRequestSchema = z.union([
  z.object({
    mode: z.literal('free_trial'),
    requisitionFormUrl: safeRequisitionUrlSchema,
  }).strict(),
  z.object({
    mode: z.literal('purchase').optional(),
    planId: z.enum(['credits_300', 'credits_600', 'credits_900', 'unlimited_yearly', '6_months', '1_year']).default('credits_300'),
    utrNumber: z.string().trim().min(6, 'Enter a valid UPI / Bank UTR (min 6 characters).').max(60),
    payerName: z.string().trim().min(2, 'Enter payer name.').max(120),
    paymentDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD payment date.'),
    requisitionFormUrl: safeRequisitionUrlSchema,
  }).strict(),
]);

const decisionSchema = z.object({
  action: z.enum(['approve', 'reject', 'revoke']),
  note: z.string().trim().max(300).optional(),
}).strict();

const convertFileSchema = z.object({
  name: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().max(120).optional(),
  base64: z.string().min(1),
}).strict();

const convertRequestSchema = z.object({
  kind: z.enum(['images_to_pdf', 'pdf_to_jpg', 'docx_to_pdf', 'pdf_to_docx', 'merge_pdf', 'image_convert', 'text_to_pdf', 'text_to_docx']),
  title: z.string().trim().max(140).optional(),
  text: z.string().max(400_000).optional(),
  files: z.array(convertFileSchema).max(DOC_UTILITY_MAX_BATCH_FILES).optional(),
  clientOutputName: z.string().trim().max(160).optional(),
  clientOutputBytes: z.coerce.number().int().min(1).max(20_000_000).optional(),
}).strict();

// ============================================================================
// PURE NODE ZIP / OOXML HELPERS (for reading & writing valid .docx files)
// ============================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipArchive(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const uncompressed = entry.data;
    const compressed = deflateRawSync(uncompressed);
    const checksum = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDir.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, endRecord]);
}

export function extractZipEntry(zip: Buffer, targetPath: string): Buffer | null {
  // Locate End of Central Directory (EOCD) signature 0x06054b50 from end of buffer
  const minOffset = Math.max(0, zip.length - 65557);
  let eocdOffset = -1;
  for (let i = zip.length - 22; i >= minOffset; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const entryCount = zip.readUInt16LE(eocdOffset + 10);
  let cursor = zip.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < entryCount && cursor + 46 <= zip.length; i++) {
    if (zip.readUInt32LE(cursor) !== 0x02014b50) break;
    const compressionMethod = zip.readUInt16LE(cursor + 10);
    const compressedSize = zip.readUInt32LE(cursor + 20);
    const nameLen = zip.readUInt16LE(cursor + 28);
    const extraLen = zip.readUInt16LE(cursor + 30);
    const commentLen = zip.readUInt16LE(cursor + 32);
    const localHeaderOffset = zip.readUInt32LE(cursor + 42);
    const name = zip.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');

    if (name === targetPath) {
      if (localHeaderOffset + 30 > zip.length) return null;
      const localNameLen = zip.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = zip.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const rawData = zip.subarray(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) return Buffer.from(rawData);
      if (compressionMethod === 8) return inflateRawSync(rawData, { maxOutputLength: MAX_INFLATE_BYTES });
      return null;
    }
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&');
}

interface TextBlock {
  text: string;
  heading: boolean;
}

export function extractParagraphsFromDocx(docxBuffer: Buffer): TextBlock[] {
  const xmlBuf = extractZipEntry(docxBuffer, 'word/document.xml');
  if (!xmlBuf) {
    throw new Error('Invalid Word (.docx) file: word/document.xml not found.');
  }
  const xml = xmlBuf.toString('utf8');
  const blocks: TextBlock[] = [];
  const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let match: RegExpExecArray | null;
  while ((match = pRegex.exec(xml)) !== null) {
    const inner = match[1];
    const isHeading = /w:pStyle[^>]*w:val="Heading/i.test(inner) || /w:pStyle[^>]*w:val="Title"/i.test(inner);
    const withBreaks = inner
      .replace(/<w:tab\b[^>]*\/>/g, '    ')
      .replace(/<w:br\b[^>]*\/>/g, '\n');
    const runs: string[] = [];
    const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(withBreaks)) !== null) {
      runs.push(decodeXmlEntities(tMatch[1]));
    }
    const line = runs.join('').replace(/\s+\n/g, '\n').trim();
    if (line) {
      blocks.push({ text: line, heading: isHeading });
    }
  }
  return blocks;
}

export function buildDocxFromBlocks(blocks: TextBlock[], title = 'Document'): Buffer {
  const safeBlocks = blocks.length > 0 ? blocks : [{ text: title || 'Empty document', heading: false }];
  const bodyXml = safeBlocks.map((block) => {
    const styleXml = block.heading ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' : '';
    const lines = block.text.split(/\r?\n/);
    const runXml = lines.map((line, idx) => {
      const br = idx > 0 ? '<w:br/>' : '';
      const bold = block.heading ? '<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>' : '<w:rPr><w:sz w:val="22"/></w:rPr>';
      return `<w:r>${bold}${br}<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`;
    }).join('');
    return `<w:p>${styleXml}${runXml}</w:p>`;
  }).join('');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="200" w:after="100"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="0B2545"/><w:sz w:val="28"/></w:rPr>
  </w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return buildZipArchive([
    { name: '[Content_Types].xml', data: Buffer.from(contentTypes, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rels, 'utf8') },
    { name: 'word/_rels/document.xml.rels', data: Buffer.from(docRels, 'utf8') },
    { name: 'word/styles.xml', data: Buffer.from(styles, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(documentXml, 'utf8') },
  ]);
}

// ============================================================================
// PURE NODE PDF GENERATOR & TEXT EXTRACTOR
// ============================================================================

function toPdfAscii(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfLiteral(text: string): string {
  return toPdfAscii(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapTextLine(text: string, maxChars: number): string[] {
  const clean = toPdfAscii(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
      if (word.length > maxChars) {
        let rest = word.slice(maxChars);
        while (rest.length > 0) {
          lines.push(current);
          current = rest.slice(0, maxChars);
          rest = rest.slice(maxChars);
        }
      }
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function assemblePdf(objects: Array<string | Buffer>): Buffer {
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'binary')];
  const offsets: number[] = [0];
  let byteOffset = parts[0].length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(byteOffset);
    const objNum = i + 1;
    const header = Buffer.from(`${objNum} 0 obj\n`, 'binary');
    const body = typeof objects[i] === 'string' ? Buffer.from(objects[i] as string, 'binary') : (objects[i] as Buffer);
    const footer = Buffer.from('\nendobj\n', 'binary');
    parts.push(header, body, footer);
    byteOffset += header.length + body.length + footer.length;
  }

  const xrefStart = byteOffset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  parts.push(Buffer.from(xrefLines.join('') + trailer, 'binary'));
  return Buffer.concat(parts);
}

export function buildPdfFromBlocks(blocks: TextBlock[], title = 'Document'): Buffer {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN_X = 50;
  const TOP_Y = 785;
  const BOTTOM_Y = 58;

  interface PositionedLine {
    text: string;
    bold: boolean;
    size: number;
    y: number;
  }

  const pages: PositionedLine[][] = [[]];
  let curPage = pages[0];
  let y = TOP_Y;

  const pushLine = (text: string, bold: boolean, size: number, leading: number) => {
    if (y - leading < BOTTOM_Y) {
      curPage = [];
      pages.push(curPage);
      y = TOP_Y;
    }
    curPage.push({ text, bold, size, y });
    y -= leading;
  };

  if (title.trim()) {
    for (const line of wrapTextLine(title.trim(), 56)) {
      pushLine(line, true, 15, 22);
    }
    y -= 6;
  }

  const safeBlocks = blocks.length > 0 ? blocks : [{ text: 'No text content found.', heading: false }];
  for (const block of safeBlocks) {
    const fontSize = block.heading ? 12.5 : 10.5;
    const leading = block.heading ? 18 : 15;
    const maxChars = block.heading ? 66 : 82;
    for (const rawLine of block.text.split(/\r?\n/)) {
      const wrapped = wrapTextLine(rawLine, maxChars);
      for (const w of wrapped) {
        pushLine(w, block.heading, fontSize, leading);
      }
    }
    y -= block.heading ? 4 : 6;
  }

  // Object layout:
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold
  // For each page i: (5 + 2*i) = Page object, (6 + 2*i) = Content stream
  const pageObjNums: number[] = [];
  const pageObjects: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    const pageObjNum = 5 + i * 2;
    const contentObjNum = 6 + i * 2;
    pageObjNums.push(pageObjNum);

    const cmds: string[] = [];
    // Subtle top rule on page 1
    if (i === 0) {
      cmds.push(`0.05 0.48 0.21 RG 1.5 w ${MARGIN_X} ${TOP_Y + 18} m ${PAGE_W - MARGIN_X} ${TOP_Y + 18} l S`);
    }
    for (const ln of pages[i]) {
      const font = ln.bold ? '/F2' : '/F1';
      cmds.push(`BT ${font} ${ln.size} Tf 0.07 0.14 0.27 rg ${MARGIN_X} ${ln.y.toFixed(2)} Td (${escapePdfLiteral(ln.text)}) Tj ET`);
    }
    // Footer page number
    cmds.push(`BT /F1 8.5 Tf 0.45 0.50 0.58 rg ${PAGE_W - 110} 28 Td (Page ${i + 1} of ${pages.length}) Tj ET`);
    const streamStr = cmds.join('\n');
    const streamBytes = Buffer.byteLength(streamStr, 'binary');

    pageObjects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
    );
    pageObjects.push(
      `<< /Length ${streamBytes} >>\nstream\n${streamStr}\nendstream`,
    );
  }

  const objects: Array<string | Buffer> = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    ...pageObjects,
  ];
  return assemblePdf(objects);
}

function unescapePdfString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') { out += '\n'; i++; }
      else if (next === 'r') { out += '\r'; i++; }
      else if (next === 't') { out += '\t'; i++; }
      else if (next === '(' || next === ')' || next === '\\') { out += next; i++; }
      else if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0] ?? '0';
        out += String.fromCharCode(parseInt(oct, 8));
        i += oct.length;
      } else {
        out += next;
        i++;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  const buf = Buffer.from(padded, 'hex');
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < buf.length; i += 2) {
      out += String.fromCharCode((buf[i] << 8) | buf[i + 1]);
    }
    return out;
  }
  return buf.toString('latin1');
}

function extractTextFromPdfContentStream(content: string): string[] {
  const lines: string[] = [];
  const btRegex = /BT([\s\S]*?)ET/g;
  let btMatch: RegExpExecArray | null;
  while ((btMatch = btRegex.exec(content)) !== null) {
    const chunk = btMatch[1];
    const parts: string[] = [];
    // Match TJ arrays [(...) -20 (...)] TJ or single literal (...) Tj or hex <...> Tj
    const opRegex = /\[((?:\\.|[^\]])*?)\]\s*TJ|\(((?:\\.|[^\\)])*)\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]+)>\s*(?:Tj|'|")/g;
    let opMatch: RegExpExecArray | null;
    while ((opMatch = opRegex.exec(chunk)) !== null) {
      if (opMatch[1] !== undefined) {
        const innerRegex = /\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]+)>/g;
        let inMatch: RegExpExecArray | null;
        while ((inMatch = innerRegex.exec(opMatch[1])) !== null) {
          if (inMatch[1] !== undefined) parts.push(unescapePdfString(inMatch[1]));
          else if (inMatch[2] !== undefined) parts.push(decodePdfHexString(inMatch[2]));
        }
      } else if (opMatch[2] !== undefined) {
        parts.push(unescapePdfString(opMatch[2]));
      } else if (opMatch[3] !== undefined) {
        parts.push(decodePdfHexString(opMatch[3]));
      }
    }
    const line = parts.join('').replace(/\s+/g, ' ').trim();
    if (line && !/^Page \d+ of \d+$/i.test(line)) {
      lines.push(line);
    }
  }
  return lines;
}

export function extractBlocksFromPdf(pdfBuffer: Buffer): TextBlock[] {
  const header = pdfBuffer.subarray(0, 8).toString('latin1');
  if (!header.startsWith('%PDF-')) {
    throw new Error('Invalid PDF file: missing %PDF- header.');
  }
  const raw = pdfBuffer.toString('latin1');
  const extractedLines: string[] = [];
  const streamRegex = /<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\n?endstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(raw)) !== null) {
    const dict = match[1];
    const streamBody = match[2];
    if (/\/Subtype\s*\/Image/.test(dict)) continue;

    let decoded = streamBody;
    if (/\/Filter\s*(?:\[\s*)?\/FlateDecode/.test(dict)) {
      try {
        const compressed = Buffer.from(streamBody, 'latin1');
        decoded = inflateSync(compressed, { maxOutputLength: MAX_INFLATE_BYTES }).toString('latin1');
      } catch {
        continue;
      }
    }
    const lines = extractTextFromPdfContentStream(decoded);
    extractedLines.push(...lines);
  }

  return extractedLines.map((line, idx) => ({
    text: line,
    heading: idx === 0 && line.length <= 90,
  }));
}

// ============================================================================
// IMAGES (JPEG / PNG) -> MULTI-PAGE A4 PDF
// ============================================================================

interface DecodedImageForPdf {
  width: number;
  height: number;
  filter: 'DCTDecode' | 'FlateDecode';
  colorSpace: 'DeviceRGB' | 'DeviceGray';
  data: Buffer;
}

function parseJpegForPdf(buf: Buffer): DecodedImageForPdf {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error('Invalid JPEG image.');
  }
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) { offset++; continue; }
    const marker = buf[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    const segLen = buf.readUInt16BE(offset + 2);
    if (
      marker === 0xc0 || marker === 0xc1 || marker === 0xc2
      || marker === 0xc3 || marker === 0xc5 || marker === 0xc9
    ) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      const components = buf[offset + 9];
      return {
        width,
        height,
        filter: 'DCTDecode',
        colorSpace: components === 1 ? 'DeviceGray' : 'DeviceRGB',
        data: buf,
      };
    }
    offset += 2 + segLen;
  }
  throw new Error('Could not read JPEG dimensions.');
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function parsePngForPdf(buf: Buffer): DecodedImageForPdf {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(sig)) {
    throw new Error('Invalid PNG image.');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 2;
  const idatChunks: Buffer[] = [];

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const chunkData = buf.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }

  if (!width || !height || bitDepth !== 8 || ![0, 2, 4, 6].includes(colorType)) {
    throw new Error('Unsupported PNG format. Please use standard 8-bit RGB/RGBA/Grayscale PNG or JPG.');
  }
  if (width > 12_000 || height > 12_000 || width * height > MAX_PNG_PIXELS) {
    throw new Error('PNG dimensions exceed the maximum allowed limit (25 megapixels).');
  }

  const bpp = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 4 ? 2 : 4;
  const raw = inflateSync(Buffer.concat(idatChunks), { maxOutputLength: MAX_INFLATE_BYTES });
  const stride = width * bpp;
  const recon = Buffer.alloc(height * stride);

  let inPos = 0;
  for (let row = 0; row < height; row++) {
    const filterType = raw[inPos++];
    const rowStart = row * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[inPos++];
      const left = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const up = row > 0 ? recon[rowStart - stride + x] : 0;
      const upLeft = (row > 0 && x >= bpp) ? recon[rowStart - stride + x - bpp] : 0;
      let out = val;
      if (filterType === 1) out = (val + left) & 0xff;
      else if (filterType === 2) out = (val + up) & 0xff;
      else if (filterType === 3) out = (val + ((left + up) >> 1)) & 0xff;
      else if (filterType === 4) out = (val + paethPredictor(left, up, upLeft)) & 0xff;
      recon[rowStart + x] = out;
    }
  }

  // Convert to clean 3-channel RGB (compositing alpha over white)
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    if (colorType === 2) {
      rgb[i * 3] = recon[i * 3];
      rgb[i * 3 + 1] = recon[i * 3 + 1];
      rgb[i * 3 + 2] = recon[i * 3 + 2];
    } else if (colorType === 6) {
      const a = recon[i * 4 + 3] / 255;
      rgb[i * 3] = Math.round(recon[i * 4] * a + 255 * (1 - a));
      rgb[i * 3 + 1] = Math.round(recon[i * 4 + 1] * a + 255 * (1 - a));
      rgb[i * 3 + 2] = Math.round(recon[i * 4 + 2] * a + 255 * (1 - a));
    } else if (colorType === 0) {
      const g = recon[i];
      rgb[i * 3] = g;
      rgb[i * 3 + 1] = g;
      rgb[i * 3 + 2] = g;
    } else {
      const g = recon[i * 2];
      const a = recon[i * 2 + 1] / 255;
      const blended = Math.round(g * a + 255 * (1 - a));
      rgb[i * 3] = blended;
      rgb[i * 3 + 1] = blended;
      rgb[i * 3 + 2] = blended;
    }
  }

  return {
    width,
    height,
    filter: 'FlateDecode',
    colorSpace: 'DeviceRGB',
    data: deflateSync(rgb),
  };
}

export function buildPdfFromImages(images: Array<{ name: string; data: Buffer }>): Buffer {
  if (images.length === 0) {
    throw new Error('Upload at least one JPG or PNG image.');
  }
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN = 36;
  const MAX_W = PAGE_W - MARGIN * 2;
  const MAX_H = PAGE_H - MARGIN * 2;

  const decodedImages = images.map((img) => {
    if (img.data[0] === 0xff && img.data[1] === 0xd8) return parseJpegForPdf(img.data);
    if (img.data[0] === 0x89 && img.data[1] === 0x50) return parsePngForPdf(img.data);
    throw new Error(`Unsupported image "${img.name}". Use JPG or PNG.`);
  });

  // 1: Catalog, 2: Pages
  // For each image i:
  //   pageObj = 3 + i*3
  //   imgObj  = 4 + i*3
  //   content = 5 + i*3
  const pageNums: number[] = [];
  const objects: Array<string | Buffer> = [];
  for (let i = 0; i < decodedImages.length; i++) {
    const img = decodedImages[i];
    const pageObj = 3 + i * 3;
    const imgObj = 4 + i * 3;
    const contentObj = 5 + i * 3;
    pageNums.push(pageObj);

    const scale = Math.min(MAX_W / img.width, MAX_H / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const drawX = (PAGE_W - drawW) / 2;
    const drawY = (PAGE_H - drawH) / 2;

    const streamStr = `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm /Im0 Do Q`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>`,
    );
    const imgDict = Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /${img.colorSpace} /BitsPerComponent 8 /Filter /${img.filter} /Length ${img.data.length} >>\nstream\n`,
      'binary',
    );
    objects.push(Buffer.concat([imgDict, img.data, Buffer.from('\nendstream', 'binary')]));
    objects.push(`<< /Length ${Buffer.byteLength(streamStr, 'binary')} >>\nstream\n${streamStr}\nendstream`);
  }

  return assemblePdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageNums.length} >>`,
    ...objects,
  ]);
}

export function extractEmbeddedJpegsFromPdf(pdfBuffer: Buffer): Buffer[] {
  const header = pdfBuffer.subarray(0, 8).toString('latin1');
  if (!header.startsWith('%PDF-')) {
    throw new Error('Invalid PDF file: missing %PDF- header.');
  }
  const jpegs: Buffer[] = [];
  const raw = pdfBuffer.toString('latin1');
  const streamRegex = /<<([\s\S]*?)>>\s*stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(raw)) !== null) {
    const dict = match[1];
    if (!/\/Filter\s*(?:\[\s*)?\/DCTDecode/.test(dict)) continue;
    const start = match.index + match[0].length;
    const endIdx = raw.indexOf('endstream', start);
    if (endIdx <= start) continue;
    let sliceEnd = endIdx;
    while (sliceEnd > start && (pdfBuffer[sliceEnd - 1] === 0x0a || pdfBuffer[sliceEnd - 1] === 0x0d)) {
      sliceEnd--;
    }
    const candidate = pdfBuffer.subarray(start, sliceEnd);
    if (candidate.length > 10 && candidate[0] === 0xff && candidate[1] === 0xd8) {
      jpegs.push(Buffer.from(candidate));
    }
    if (jpegs.length >= 20) break;
  }
  return jpegs;
}

export function mergePdfsTextSafe(pdfs: Array<{ name: string; data: Buffer }>, title = 'Merged Document'): Buffer {
  if (pdfs.length < 2) {
    throw new Error('Upload at least 2 PDF files to merge.');
  }
  const allBlocks: TextBlock[] = [];
  for (let i = 0; i < pdfs.length; i++) {
    const blocks = extractBlocksFromPdf(pdfs[i].data);
    allBlocks.push({ text: `${i + 1}. ${pdfs[i].name.replace(/\.pdf$/i, '')}`, heading: true });
    if (blocks.length > 0) {
      allBlocks.push(...blocks);
    } else {
      allBlocks.push({ text: '(No selectable text found in this PDF page)', heading: false });
    }
  }
  return buildPdfFromBlocks(allBlocks, title);
}

// ============================================================================
// DATABASE PERSISTENCE (website_content.draft_json -> 'docUtilityPack')
// ============================================================================

async function loadInstituteDocUtilityPack(
  db: QueryClient,
  instituteId: string,
  lockForUpdate = false,
): Promise<{ pack: ReturnType<typeof resolveDocUtilityPack> }> {
  const { rows } = await db.query(
    `SELECT draft_json->'docUtilityPack' AS doc_utility_pack
     FROM website_content
     WHERE institute_id = $1
     LIMIT 1${lockForUpdate ? ' FOR UPDATE' : ''}`,
    [instituteId],
  );
  return {
    pack: resolveDocUtilityPack(rows[0]?.doc_utility_pack),
  };
}

async function saveInstituteDocUtilityPack(
  db: QueryClient,
  instituteId: string,
  nextPack: DocUtilityPackRecord,
): Promise<void> {
  await db.query(
    `INSERT INTO website_content (institute_id, draft_json, updated_at)
     VALUES ($1, jsonb_build_object('docUtilityPack', $2::jsonb), NOW())
     ON CONFLICT (institute_id) DO UPDATE SET
       draft_json = jsonb_set(
         COALESCE(website_content.draft_json, '{}'::jsonb),
         '{docUtilityPack}',
         $2::jsonb,
         true
       ),
       updated_at = NOW()`,
    [instituteId, JSON.stringify(nextPack)],
  );
}

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    void handler(request, response).catch(next);
  };
}

function sanitizeBaseName(name: string, fallback: string): string {
  const cleaned = name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

export function createDocUtilityRouter(database: DocUtilityPool = pool): Router {
  const router = express.Router();
  const convertLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many document conversions in one minute. Please wait a moment.' },
  });

  // 1. Organisation checks its ₹300/year Document Utility Pack status
  router.get('/center/doc-utility/status', ...CENTER, requireCenterPermission('doc_utility:use'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const { pack } = await loadInstituteDocUtilityPack(database, user.id);
    response.set('Cache-Control', 'no-store').json({
      pack,
      paymentGateway: {
        upiId: String(process.env.ELTNOY_UPI_ID || '').trim(),
        upiPayeeName: String(process.env.ELTNOY_UPI_PAYEE_NAME || '').trim(),
      },
    });
  }));

  // 2. Organisation activates 5-file free trial OR submits credit / yearly unlimited UPI purchase (18% GST)
  router.post('/center/doc-utility/activate-request', ...CENTER, requireCenterOwnerOnly, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const parsed = activateRequestSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request details.' });
      return;
    }
    const nowIso = new Date().toISOString();

    if ('mode' in parsed.data && parsed.data.mode === 'free_trial') {
      const reqUrl = parsed.data.requisitionFormUrl;
      const txResult = await runAuditedTransaction(database, async (client) => {
        const { pack } = await loadInstituteDocUtilityPack(client, user.id, true);
        if (pack.trialActivated || pack.isUnlimitedActive) {
          return { conflict: true as const };
        }
        const nextPack: DocUtilityPackRecord = {
          status: 'active',
          planId: pack.planId,
          validityDays: pack.validityDays,
          feePaise: pack.feePaise,
          utrNumber: pack.utrNumber,
          payerName: pack.payerName,
          paymentDate: pack.paymentDate,
          submittedAt: pack.submittedAt,
          activatedAt: pack.activatedAt ?? nowIso,
          expiresAt: pack.expiresAt,
          decisionNote: '',
          trialActivated: true,
          freeFilesUsed: pack.freeFilesUsed,
          creditsBalance: pack.creditsBalance,
          unlimitedExpiresAt: pack.unlimitedExpiresAt,
          pendingPurchase: pack.pendingPurchase,
          requisitionFormUrl: reqUrl ?? pack.requisitionFormUrl,
          totalConversions: pack.totalConversions,
          recentHistory: pack.recentHistory,
        };
        await saveInstituteDocUtilityPack(client, user.id, nextPack);
        await recordAuditEvent(client, {
          action: 'doc_utility.trial_activated',
          actor: auditActor(request),
          organizationId: user.id,
          resourceId: user.id,
          metadata: { free_files: DOC_UTILITY_FREE_FILES },
        });
        return { conflict: false as const, nextPack };
      });
      if (txResult.conflict) {
        response.status(409).json({ error: 'Your 5-file free trial is already activated.' });
        return;
      }
      response.status(201).json({ pack: resolveDocUtilityPack(txResult.nextPack) });
      return;
    }

    const purchaseData = parsed.data;
    const planId: DocUtilityPlanId = purchaseData.planId;
    const plan = DOC_UTILITY_PLANS[planId];
    const txResult = await runAuditedTransaction(database, async (client) => {
      const { pack } = await loadInstituteDocUtilityPack(client, user.id, true);
      if (pack.pendingPurchase) {
        return { conflict: true as const };
      }
      const pendingPurchase: DocUtilityPendingPurchase = {
        planId,
        subtotalInr: plan.subtotalInr,
        gstInr: plan.gstInr,
        totalInr: plan.totalInr,
        totalPaise: plan.totalPaise,
        credits: plan.credits,
        validityDays: plan.validityDays,
        utrNumber: purchaseData.utrNumber,
        payerName: purchaseData.payerName,
        paymentDate: purchaseData.paymentDate,
        submittedAt: nowIso,
        requisitionFormUrl: purchaseData.requisitionFormUrl ?? pack.requisitionFormUrl,
      };
      const hasActiveAccess = pack.isUnlimitedActive || pack.trialActivated || pack.creditsBalance >= DOC_UTILITY_CREDITS_PER_FILE;
      const nextPack: DocUtilityPackRecord = {
        status: hasActiveAccess ? 'active' : 'pending_verification',
        planId,
        validityDays: plan.validityDays,
        feePaise: plan.totalPaise,
        utrNumber: purchaseData.utrNumber,
        payerName: purchaseData.payerName,
        paymentDate: purchaseData.paymentDate,
        submittedAt: nowIso,
        activatedAt: pack.activatedAt,
        expiresAt: pack.expiresAt,
        decisionNote: '',
        trialActivated: pack.trialActivated,
        freeFilesUsed: pack.freeFilesUsed,
        creditsBalance: pack.creditsBalance,
        unlimitedExpiresAt: pack.unlimitedExpiresAt,
        pendingPurchase,
        requisitionFormUrl: purchaseData.requisitionFormUrl ?? pack.requisitionFormUrl,
        totalConversions: pack.totalConversions,
        recentHistory: pack.recentHistory,
      };
      await saveInstituteDocUtilityPack(client, user.id, nextPack);
      await recordAuditEvent(client, {
        action: 'doc_utility.activation_requested',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: user.id,
        metadata: {
          plan_id: planId,
          utr_number: purchaseData.utrNumber,
          fee_paise: plan.totalPaise,
          gst_percent: Math.round(DOC_UTILITY_GST_RATE * 100),
          subtotal_inr: plan.subtotalInr,
          gst_inr: plan.gstInr,
          total_inr: plan.totalInr,
          credits: plan.credits,
          validity_days: plan.validityDays,
        },
      });
      return { conflict: false as const, nextPack };
    });
    if (txResult.conflict) {
      response.status(409).json({ error: 'You already have a credit/unlimited purchase awaiting Super Admin verification.' });
      return;
    }
    response.status(201).json({ pack: resolveDocUtilityPack(txResult.nextPack) });
  }));

  // 3. Organisation runs a document conversion (Word <-> PDF, Images -> PDF, Merge PDF, Text -> PDF/Word)
  router.post('/center/doc-utility/convert', ...CENTER, requireCenterPermission('doc_utility:use'), convertLimiter, express.json({ limit: '24mb' }), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const { pack: preCheckPack } = await loadInstituteDocUtilityPack(database, user.id);
    if (!preCheckPack.canConvert) {
      response.status(402).json({
        code: !preCheckPack.trialActivated ? 'TRIAL_NOT_ACTIVATED' : 'INSUFFICIENT_CREDITS',
        error: !preCheckPack.trialActivated
          ? 'Activate your 5 free file conversions first to start using the Utility Tool Suite.'
          : 'Your 5 free file conversions are used and your credit balance is below 1.5 credits. Purchase a credit pack (300/600/900 + 18% GST) or 1-year unlimited (₹2,000 + 18% GST) to continue.',
      });
      return;
    }

    const parsed = convertRequestSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid conversion request.' });
      return;
    }

    const { kind, title, text, files = [], clientOutputName, clientOutputBytes } = parsed.data;

    let outputBuffer: Buffer = Buffer.alloc(0);
    let outputName = '';
    let outputMime = 'application/octet-stream';
    let inputName = '';
    let summary = '';
    let renderMode: 'direct' | 'embedded_jpeg' | 'canvas_text' | 'client_canvas' = 'direct';
    let pages: Array<{ fileName: string; mimeType: string; sizeBytes: number; base64: string }> | undefined;
    let pageTextBlocks: string[][] | undefined;

    try {
      const decodedFiles = files.map((f) => {
        const cleanBase64 = f.base64.includes(',') ? f.base64.split(',').pop()! : f.base64;
        const buf = Buffer.from(cleanBase64, 'base64');
        if (buf.length === 0 || buf.length > DOC_UTILITY_MAX_FILE_BYTES) {
          throw new Error(`File "${f.name}" must be between 1 byte and 12 MB.`);
        }
        return { name: f.name, mimeType: f.mimeType ?? '', data: buf };
      });
      if (kind === 'docx_to_pdf') {
        if (decodedFiles.length !== 1) throw new Error('Upload exactly one Word (.docx) file.');
        inputName = decodedFiles[0].name;
        const blocks = extractParagraphsFromDocx(decodedFiles[0].data);
        outputBuffer = buildPdfFromBlocks(blocks, title || sanitizeBaseName(inputName, 'Document'));
        outputName = `${sanitizeBaseName(inputName, 'document')}.pdf`;
        outputMime = 'application/pdf';
        summary = `Converted ${blocks.length} paragraph(s) from Word to PDF.`;
      } else if (kind === 'pdf_to_docx') {
        if (decodedFiles.length !== 1) throw new Error('Upload exactly one PDF (.pdf) file.');
        inputName = decodedFiles[0].name;
        const blocks = extractBlocksFromPdf(decodedFiles[0].data);
        outputBuffer = buildDocxFromBlocks(blocks, title || sanitizeBaseName(inputName, 'Document'));
        outputName = `${sanitizeBaseName(inputName, 'document')}.docx`;
        outputMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        summary = `Extracted ${blocks.length} text block(s) from PDF into Word (.docx).`;
      } else if (kind === 'pdf_to_jpg') {
        if (decodedFiles.length !== 1) throw new Error('Upload exactly one PDF (.pdf) file.');
        inputName = decodedFiles[0].name;
        const base = sanitizeBaseName(title || inputName, 'pdf-page');
        const embedded = extractEmbeddedJpegsFromPdf(decodedFiles[0].data);
        if (embedded.length > 0) {
          renderMode = 'embedded_jpeg';
          pages = embedded.map((buf, idx) => ({
            fileName: embedded.length === 1 ? `${base}.jpg` : `${base}-page-${idx + 1}.jpg`,
            mimeType: 'image/jpeg',
            sizeBytes: buf.length,
            base64: buf.toString('base64'),
          }));
          outputBuffer = embedded[0];
          outputName = pages[0].fileName;
          outputMime = 'image/jpeg';
          summary = `Extracted ${embedded.length} high-resolution JPG image(s) from PDF.`;
        } else {
          renderMode = 'canvas_text';
          const blocks = extractBlocksFromPdf(decodedFiles[0].data);
          const lines = blocks.length > 0 ? blocks.map((b) => b.text) : ['No selectable text found in this PDF.'];
          const chunkSize = 28;
          pageTextBlocks = [];
          for (let i = 0; i < lines.length; i += chunkSize) {
            pageTextBlocks.push(lines.slice(i, i + chunkSize));
          }
          outputName = `${base}-page-1.jpg`;
          outputMime = 'image/jpeg';
          summary = `Prepared ${pageTextBlocks.length} PDF page(s) for high-resolution JPG export.`;
        }
      } else if (kind === 'image_convert') {
        renderMode = 'client_canvas';
        inputName = title?.trim() || 'image';
        outputName = clientOutputName || `${sanitizeBaseName(inputName, 'converted-image')}.jpg`;
        outputMime = outputName.endsWith('.png') ? 'image/png' : 'image/jpeg';
        summary = `Converted & optimized ${outputName}.`;
      } else if (kind === 'images_to_pdf') {
        if (decodedFiles.length < 1) throw new Error('Upload at least one JPG or PNG image.');
        inputName = decodedFiles.length === 1 ? decodedFiles[0].name : `${decodedFiles.length} images`;
        outputBuffer = buildPdfFromImages(decodedFiles);
        outputName = `${sanitizeBaseName(title || decodedFiles[0].name, 'images-bundle')}.pdf`;
        outputMime = 'application/pdf';
        summary = `Combined ${decodedFiles.length} image(s) into a single A4 PDF.`;
      } else if (kind === 'merge_pdf') {
        if (decodedFiles.length < 2) throw new Error('Upload at least 2 PDF files to merge.');
        inputName = `${decodedFiles.length} PDF files`;
        outputBuffer = mergePdfsTextSafe(decodedFiles, title || 'Merged Document');
        outputName = `${sanitizeBaseName(title || 'merged-document', 'merged-document')}.pdf`;
        outputMime = 'application/pdf';
        summary = `Merged ${decodedFiles.length} PDF file(s) into ${outputName}.`;
      } else if (kind === 'text_to_pdf') {
        const cleanText = (text ?? '').trim();
        if (!cleanText) throw new Error('Enter some text to convert to PDF.');
        inputName = title?.trim() || 'Text Document';
        const blocks = cleanText.split(/\n{2,}/).map((p) => ({ text: p.trim(), heading: false })).filter((b) => b.text);
        outputBuffer = buildPdfFromBlocks(blocks, title?.trim() || '');
        outputName = `${sanitizeBaseName(inputName, 'document')}.pdf`;
        outputMime = 'application/pdf';
        summary = `Generated formatted A4 PDF (${blocks.length} paragraph(s)).`;
      } else {
        const cleanText = (text ?? '').trim();
        if (!cleanText) throw new Error('Enter some text to convert to Word.');
        inputName = title?.trim() || 'Text Document';
        const blocks = cleanText.split(/\n{2,}/).map((p) => ({ text: p.trim(), heading: false })).filter((b) => b.text);
        if (title?.trim()) blocks.unshift({ text: title.trim(), heading: true });
        outputBuffer = buildDocxFromBlocks(blocks, inputName);
        outputName = `${sanitizeBaseName(inputName, 'document')}.docx`;
        outputMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        summary = `Generated editable Word (.docx) file (${blocks.length} block(s)).`;
      }
    } catch (error) {
      response.status(400).json({ error: error instanceof Error ? error.message : 'Conversion failed.' });
      return;
    }

    const recordedBytes = outputBuffer.length || clientOutputBytes || 0;
    const historyEntry = {
      id: randomUUID(),
      kind: kind as DocUtilityConversionKind,
      inputName,
      outputName,
      outputBytes: recordedBytes,
      at: new Date().toISOString(),
    };

    const chargeResult = await runAuditedTransaction(database, async (client) => {
      const { pack } = await loadInstituteDocUtilityPack(client, user.id, true);
      if (!pack.canConvert) {
        return { insufficient: true as const, pack };
      }
      let nextFreeFilesUsed = pack.freeFilesUsed;
      let nextCreditsBalance = pack.creditsBalance;
      if (!pack.isUnlimitedActive) {
        if (pack.trialActivated && pack.freeFilesRemaining > 0) {
          nextFreeFilesUsed = Math.min(DOC_UTILITY_FREE_FILES, pack.freeFilesUsed + 1);
        } else {
          nextCreditsBalance = Math.max(0, Math.round((pack.creditsBalance - DOC_UTILITY_CREDITS_PER_FILE) * 100) / 100);
        }
      }
      const nextPack: DocUtilityPackRecord = {
        status: pack.status,
        planId: pack.planId,
        validityDays: pack.validityDays,
        feePaise: pack.feePaise,
        utrNumber: pack.utrNumber,
        payerName: pack.payerName,
        paymentDate: pack.paymentDate,
        submittedAt: pack.submittedAt,
        activatedAt: pack.activatedAt,
        expiresAt: pack.expiresAt,
        decisionNote: pack.decisionNote,
        trialActivated: pack.trialActivated,
        freeFilesUsed: nextFreeFilesUsed,
        creditsBalance: nextCreditsBalance,
        unlimitedExpiresAt: pack.unlimitedExpiresAt,
        pendingPurchase: pack.pendingPurchase,
        requisitionFormUrl: pack.requisitionFormUrl,
        totalConversions: pack.totalConversions + 1,
        recentHistory: [historyEntry, ...pack.recentHistory].slice(0, 20),
      };
      await saveInstituteDocUtilityPack(client, user.id, nextPack);
      return { insufficient: false as const, nextPack };
    });

    if (chargeResult.insufficient) {
      response.status(402).json({
        code: !chargeResult.pack.trialActivated ? 'TRIAL_NOT_ACTIVATED' : 'INSUFFICIENT_CREDITS',
        error: !chargeResult.pack.trialActivated
          ? 'Activate your 5 free file conversions first to start using the Utility Tool Suite.'
          : 'Your 5 free file conversions are used and your credit balance is below 1.5 credits. Purchase a credit pack (300/600/900 + 18% GST) or 1-year unlimited (₹2,000 + 18% GST) to continue.',
      });
      return;
    }

    response.status(200).json({
      fileName: outputName,
      mimeType: outputMime,
      sizeBytes: recordedBytes,
      base64: outputBuffer.length > 0 ? outputBuffer.toString('base64') : '',
      renderMode,
      pages,
      pageTextBlocks,
      summary,
      pack: resolveDocUtilityPack(chargeResult.nextPack),
    });
  }));

  // 4. Super Admin lists all organisations with Document Utility Pack requests / active packs
  router.get('/admin/doc-utility/requests', ...SUPER_ADMIN, asyncRoute(async (_request, response) => {
    const { rows } = await database.query(
      `SELECT u.id AS institute_id, u.display_name, u.contact_email, wc.draft_json->'docUtilityPack' AS doc_utility_pack
       FROM users u
       LEFT JOIN website_content wc ON wc.institute_id = u.id
       WHERE u.role = 'center'
         AND wc.draft_json ? 'docUtilityPack'
       ORDER BY wc.updated_at DESC NULLS LAST
       LIMIT 200`,
    );
    const items = rows.map((row) => ({
      instituteId: String(row.institute_id),
      instituteName: String(row.display_name || ''),
      email: String(row.contact_email || ''),
      pack: resolveDocUtilityPack(row.doc_utility_pack),
    }));
    response.set('Cache-Control', 'no-store').json({ items });
  }));

  // 5. Super Admin approves (activates for 1 year), rejects, or revokes an organisation's ₹300/yr pack
  router.post('/admin/doc-utility/:institutionId/decision', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const institutionId = String(request.params.institutionId || '').trim();
    if (!UUID_RE.test(institutionId)) {
      response.status(400).json({ error: 'Invalid institution ID.' });
      return;
    }
    const parsed = decisionSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid decision payload.' });
      return;
    }

    const now = new Date();
    const { action, note } = parsed.data;

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { pack } = await loadInstituteDocUtilityPack(client, institutionId, true);
      if (action === 'approve' && !pack.pendingPurchase) {
        return { noPending: true as const };
      }
      const targetPlanId: DocUtilityPlanId = pack.pendingPurchase?.planId ?? pack.planId;
      const planSpec = DOC_UTILITY_PLANS[targetPlanId];

      let nextStatus = pack.status;
      let nextTrialActivated = pack.trialActivated;
      let nextCreditsBalance = pack.creditsBalance;
      let nextUnlimitedExpiresAt = pack.unlimitedExpiresAt;
      let nextExpiresAt = pack.expiresAt;
      let nextActivatedAt = pack.activatedAt;
      let nextPendingPurchase: DocUtilityPendingPurchase | null = pack.pendingPurchase;

      if (action === 'approve') {
        nextStatus = 'active';
        nextTrialActivated = true;
        nextActivatedAt = now.toISOString();
        nextPendingPurchase = null;
        if (planSpec.kind === 'credits') {
          nextCreditsBalance = Math.round((pack.creditsBalance + planSpec.credits) * 100) / 100;
        } else {
          const expiryIso = computeDocUtilityExpiryIso(now, planSpec.validityDays || 365);
          nextUnlimitedExpiresAt = expiryIso;
          nextExpiresAt = expiryIso;
        }
      } else if (action === 'reject') {
        const stillActive = pack.isUnlimitedActive || pack.trialActivated || pack.creditsBalance >= DOC_UTILITY_CREDITS_PER_FILE;
        nextStatus = stillActive ? 'active' : 'rejected';
        nextPendingPurchase = null;
      } else {
        nextStatus = 'inactive';
        nextTrialActivated = false;
        nextUnlimitedExpiresAt = null;
        nextExpiresAt = null;
        nextPendingPurchase = null;
      }

      const nextPack: DocUtilityPackRecord = {
        status: nextStatus,
        planId: targetPlanId,
        validityDays: planSpec.validityDays,
        feePaise: planSpec.totalPaise,
        utrNumber: pack.pendingPurchase?.utrNumber ?? pack.utrNumber,
        payerName: pack.pendingPurchase?.payerName ?? pack.payerName,
        paymentDate: pack.pendingPurchase?.paymentDate ?? pack.paymentDate,
        submittedAt: pack.pendingPurchase?.submittedAt ?? pack.submittedAt,
        activatedAt: nextActivatedAt,
        expiresAt: nextExpiresAt,
        decisionNote: note ?? '',
        trialActivated: nextTrialActivated,
        freeFilesUsed: pack.freeFilesUsed,
        creditsBalance: nextCreditsBalance,
        unlimitedExpiresAt: nextUnlimitedExpiresAt,
        pendingPurchase: nextPendingPurchase,
        requisitionFormUrl: pack.pendingPurchase?.requisitionFormUrl ?? pack.requisitionFormUrl,
        totalConversions: pack.totalConversions,
        recentHistory: pack.recentHistory,
      };

      await saveInstituteDocUtilityPack(client, institutionId, nextPack);
      await recordAuditEvent(client, {
        action: `doc_utility.${action}`,
        actor: auditActor(request),
        organizationId: institutionId,
        resourceId: institutionId,
        metadata: {
          action,
          plan_id: targetPlanId,
          credits_added: action === 'approve' && planSpec.kind === 'credits' ? planSpec.credits : 0,
          credits_balance: String(nextCreditsBalance),
          note: note ?? '',
          expires_at: nextPack.expiresAt ?? '',
        },
      });
      return { noPending: false as const, nextPack };
    });

    if (txResult.noPending) {
      response.status(409).json({ error: 'No pending purchase request to approve for this organisation.' });
      return;
    }

    response.status(200).json({ pack: resolveDocUtilityPack(txResult.nextPack) });
  }));

  return router;
}
