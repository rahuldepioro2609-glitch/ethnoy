import { generateQrMatrix } from './qrCode';
import {
  buildMemberVerifyUrl,
  formatCertificateId,
  formatMembershipDate,
  getMembershipCategory,
  NGO_CERTIFICATE_ADDRESS,
  NGO_CERTIFICATE_CIN,
  NGO_CERTIFICATE_LEGAL_LINE,
  type NgoMemberRecord,
} from './ngoMembership';
import type { NgoOrgPrintMeta } from '../components/site/NgoMemberDocuments';
import {
  getDharmendraSignatureSvgMarkup,
  getGrowIndiaSealSvgMarkup,
  getMsmeSvgMarkup,
  getNitiAayogSvgMarkup,
  getNitiDarpanSvgMarkup,
} from '../components/site/NgoOfficialEmblems';

/**
 * Pure-browser zero-dependency PDF 1.4 builder that wraps a high-DPI JPEG
 * canvas render into a valid single-page A4 PDF (portrait or landscape).
 */
function buildSinglePageJpegPdf(
  jpegDataUrl: string,
  imgPxWidth: number,
  imgPxHeight: number,
  pageWidthPt: number,
  pageHeightPt: number,
): Blob {
  const base64 = jpegDataUrl.split(',')[1] || '';
  const binStr = atob(base64);
  const imgBytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i += 1) {
    imgBytes[i] = binStr.charCodeAt(i);
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  offsets.push(byteLen);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(byteLen);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  offsets.push(byteLen);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  // 4: Image XObject (DCTDecode JPEG)
  offsets.push(byteLen);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgPxWidth} /Height ${imgPxHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`,
  );
  pushBytes(imgBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Page Content Stream (fit full page)
  const contentStream = `q\n${pageWidthPt.toFixed(2)} 0 0 ${pageHeightPt.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);
  offsets.push(byteLen);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // xref
  const xrefPos = byteLen;
  pushStr(`xref\n0 ${offsets.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const out = new Uint8Array(byteLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return new Blob([out.buffer], { type: 'application/pdf' });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function svgToDataUrl(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

function drawContainedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
): void {
  if (!img.width || !img.height) return;
  const scale = Math.min(boxW / img.width, boxH / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, boxX + (boxW - w) / 2, boxY + (boxH - h) / 2, w, h);
}

function createGradientFromCss(
  ctx: CanvasRenderingContext2D,
  cssGradient: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  fallback: string,
): CanvasGradient | string {
  const hexMatches = (cssGradient || '').match(/#[0-9a-fA-F]{6}/g);
  if (!hexMatches || hexMatches.length === 0) return fallback;
  if (hexMatches.length === 1) return hexMatches[0];
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  hexMatches.forEach((hex, idx) => {
    grad.addColorStop(idx / (hexMatches.length - 1), hex);
  });
  return grad;
}

/** Draws a razor-sharp, properly sized QR code directly onto the canvas. */
function drawQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  boxSize: number,
  quietZone = 4,
): void {
  try {
    const { size, modules } = generateQrMatrix(text);
    const full = size + quietZone * 2;
    const cell = boxSize / full;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, boxSize, boxSize);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < size; r += 1) {
      const y0 = Math.floor(y + (r + quietZone) * cell);
      const y1 = Math.floor(y + (r + quietZone + 1) * cell);
      const h = Math.max(1, y1 - y0);
      for (let c = 0; c < size; c += 1) {
        if (modules[r * size + c]) {
          const x0 = Math.floor(x + (c + quietZone) * cell);
          const x1 = Math.floor(x + (c + quietZone + 1) * cell);
          ctx.fillRect(x0, y0, Math.max(1, x1 - x0), h);
        }
      }
    }
    ctx.restore();
  } catch {
    // Ignore QR encoding failures on unexpected payloads
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 12,
): void {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;
  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 4;
  }
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  align: CanvasTextAlign = 'left',
  maxLines?: number,
): number {
  ctx.textAlign = align;
  const words = (text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let curY = y;
  let lineCount = 0;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lineCount += 1;
      if (maxLines && lineCount >= maxLines) {
        let trimmed = line;
        while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        ctx.fillText(`${trimmed}…`, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = word;
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

/** 1. Official Membership Certificate — A4 Landscape PDF */
export async function downloadMemberCertificatePdf(
  member: NgoMemberRecord,
  org: NgoOrgPrintMeta,
): Promise<void> {
  const W = 1684;
  const H = 1190;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const categoryConfig = getMembershipCategory(member.category);
  const theme = categoryConfig.cardTheme;
  const verifyUrl = buildMemberVerifyUrl(org.siteSlug || member.siteSlug || '', member.membershipCode);
  const certId = formatCertificateId(member.membershipCode);
  const issueDate = formatMembershipDate(member.issuedAt);
  const validUpto = member.isLifetime ? 'Lifetime' : formatMembershipDate(member.expiresAt);
  const orgName = org.orgName || member.organizationName || 'Organization';
  const isGrowIndia = /grow\s*india/i.test(orgName) || /growindia/i.test(org.siteSlug || member.siteSlug || '');
  const regNo = org.registrationNumber || member.registrationNumber || 'Registered NGO';
  const managerName = isGrowIndia ? 'Dharmendra Dhakad' : (org.managerName || member.managerName || orgName);
  const managerDesignation = isGrowIndia ? 'Director' : (org.managerDesignation || member.managerDesignation || 'Authorized Signatory');
  const useDharmendraSig = isGrowIndia || /dharmendra\s+dhakad/i.test(managerName);
  const tagline = org.tagline || member.tagline || 'Education  |  Empowerment  |  Social Welfare';

  const [logoImg, photoImg, sigImg, sealImg] = await Promise.all([
    loadImageSafe(org.logoSrc || member.logoUrl || '/assets/grow-india-logo.svg'),
    loadImageSafe(member.photoDataUrl || ''),
    useDharmendraSig ? loadImageSafe(svgToDataUrl(getDharmendraSignatureSvgMarkup())) : Promise.resolve(null),
    loadImageSafe(svgToDataUrl(getGrowIndiaSealSvgMarkup(isGrowIndia ? 'GROW INDIA' : orgName))),
  ]);

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = theme.softBg || '#F8FAFC';
  ctx.fillRect(28, 28, W - 56, H - 56);

  // Outer & Inner Category Borders
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 14;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  ctx.strokeStyle = theme.innerBorder || '#D97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(58, 58, W - 116, H - 116);

  // Inner white parchment card
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(72, 72, W - 144, H - 144);

  // Top Header Band
  if (logoImg) {
    ctx.drawImage(logoImg, 110, 102, 118, 118);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = '900 40px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(orgName.toUpperCase(), W / 2, 150);

  ctx.fillStyle = '#475569';
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(tagline, W / 2, 182);

  ctx.fillStyle = '#64748B';
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`${NGO_CERTIFICATE_LEGAL_LINE}  •  CIN: ${NGO_CERTIFICATE_CIN}  •  Reg: ${regNo}`, W / 2, 210);

  // Member Photo on Top Right
  if (photoImg) {
    drawCoverImage(ctx, photoImg, W - 236, 102, 126, 152, 12);
    ctx.strokeStyle = theme.photoBorder || theme.outerBorder || '#0B2545';
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, W - 236, 102, 126, 152, 12);
    ctx.stroke();
  }

  // Divider
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(110, 268);
  ctx.lineTo(W - 110, 268);
  ctx.stroke();

  // Certificate Title Pill
  ctx.fillStyle = theme.pillBg || '#0B2545';
  drawRoundedRect(ctx, W / 2 - 270, 294, 540, 56, 28);
  ctx.fill();
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('OFFICIAL MEMBERSHIP CERTIFICATE', W / 2, 330);

  // Meta IDs row
  ctx.fillStyle = '#475569';
  ctx.font = '700 17px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`Certificate ID: ${certId}`, 120, 392);
  ctx.textAlign = 'right';
  ctx.fillText(`Membership No.: ${member.membershipCode}`, W - 120, 392);

  // Body Text
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = '600 24px Georgia, serif';
  ctx.fillText('This is proudly certified that', W / 2, 460);

  ctx.fillStyle = '#0B2545';
  ctx.font = '900 54px Georgia, serif';
  ctx.fillText(member.applicantName, W / 2, 535);

  if (member.fatherName) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`S/o / D/o / W/o: ${member.fatherName}`, W / 2, 578);
  }

  ctx.fillStyle = '#1E293B';
  ctx.font = '500 23px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  drawWrappedText(
    ctx,
    `has been officially enrolled as a verified ${member.categoryLabel} (${categoryConfig.feeDisplay}) of ${orgName}, committed to education, empowerment, and community welfare initiatives.`,
    W / 2,
    635,
    1220,
    36,
    'center',
  );

  // Info Cards Row
  const infoBoxes = [
    { label: 'CATEGORY', value: member.categoryLabel },
    { label: 'ISSUE DATE', value: issueDate },
    { label: 'VALID UPTO', value: validUpto },
    { label: 'STATUS', value: (member.status || 'APPROVED').toUpperCase() },
  ];
  const boxW = 310;
  const gap = 26;
  const startX = (W - (boxW * 4 + gap * 3)) / 2;
  infoBoxes.forEach((box, idx) => {
    const bx = startX + idx * (boxW + gap);
    ctx.fillStyle = theme.softBg || '#F8FAFC';
    drawRoundedRect(ctx, bx, 745, boxW, 92, 14);
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(box.label, bx + boxW / 2, 777);

    ctx.fillStyle = '#0B2545';
    ctx.font = '900 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(box.value, bx + boxW / 2, 814);
  });

  // Footer: QR Code (left), Verification Seal (center), Signature (right)
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 114, 850, 208, 208, 14);
  ctx.stroke();
  drawQrCode(ctx, verifyUrl, 120, 856, 196, 4);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Scan to Verify Authenticity', 120, 1078);

  // Center Official Grow India Seal
  if (sealImg) {
    drawContainedImage(ctx, sealImg, W / 2 - 74, 882, 148, 148);
  }

  // Authorized Signatory + Digital Signature
  if (sigImg) {
    drawContainedImage(ctx, sigImg, W - 385, 916, 220, 72);
  }
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#0B2545';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W - 420, 988);
  ctx.lineTo(W - 130, 988);
  ctx.stroke();
  ctx.fillStyle = '#0B2545';
  ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(managerName, W - 275, 1018);
  ctx.fillStyle = '#64748B';
  ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(managerDesignation, W - 275, 1044);

  // Legal Address Strip
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(org.address || member.orgAddress || NGO_CERTIFICATE_ADDRESS, W / 2, 1094);

  const jpeg = canvas.toDataURL('image/jpeg', 0.92);
  const pdfBlob = buildSinglePageJpegPdf(jpeg, W, H, 841.89, 595.28);
  triggerBlobDownload(pdfBlob, `Membership-Certificate-${member.membershipCode}.pdf`);
}

/** 2. Official Member ID Card (Front + Back) — A4 Landscape PDF (Matches Live Preview Theme & Crisp Large QR) */
export async function downloadMemberIdCardPdf(
  member: NgoMemberRecord,
  org: NgoOrgPrintMeta,
): Promise<void> {
  const W = 1600;
  const H = 1130;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const categoryConfig = getMembershipCategory(member.category);
  const theme = categoryConfig.cardTheme;
  const verifyUrl = buildMemberVerifyUrl(org.siteSlug || member.siteSlug || '', member.membershipCode);
  const issueDate = formatMembershipDate(member.issuedAt);
  const validUpto = member.isLifetime ? 'Lifetime' : formatMembershipDate(member.expiresAt);
  const dobText = member.dateOfBirth ? formatMembershipDate(member.dateOfBirth) : '—';
  const orgName = org.orgName || member.organizationName || 'Organization';
  const isGrowIndia = /grow\s*india/i.test(orgName) || /growindia/i.test(org.siteSlug || member.siteSlug || '');
  const regNo = org.registrationNumber || member.registrationNumber || 'Registered NGO';
  const phone = org.contactPhone || member.contactPhone || '';
  const email = org.contactEmail || member.contactEmail || '';
  const website = org.website || member.orgWebsite || '';
  const address = org.address || member.orgAddress || NGO_CERTIFICATE_ADDRESS;
  const memberAddress = [member.address, member.city, member.state, member.pinCode].filter(Boolean).join(', ') || '—';
  const managerName = isGrowIndia ? 'Dharmendra Dhakad' : (org.managerName || member.managerName || orgName);
  const managerDesignation = isGrowIndia ? 'Director' : (org.managerDesignation || member.managerDesignation || 'Manager');
  const useDharmendraSig = isGrowIndia || /dharmendra\s+dhakad/i.test(managerName);
  const initials = member.applicantName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'M';

  const [logoImg, photoImg, nitiImg, msmeImg, darpanImg, sigImg, sealImg] = await Promise.all([
    loadImageSafe(org.logoSrc || member.logoUrl || '/assets/grow-india-logo.svg'),
    loadImageSafe(member.photoDataUrl || ''),
    loadImageSafe(svgToDataUrl(getNitiAayogSvgMarkup())),
    loadImageSafe(svgToDataUrl(getMsmeSvgMarkup())),
    loadImageSafe(svgToDataUrl(getNitiDarpanSvgMarkup())),
    useDharmendraSig ? loadImageSafe(svgToDataUrl(getDharmendraSignatureSvgMarkup())) : Promise.resolve(null),
    loadImageSafe(svgToDataUrl(getGrowIndiaSealSvgMarkup(isGrowIndia ? 'GROW INDIA' : orgName))),
  ]);

  // Page canvas background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.outerBorder || '#0B2545';
  ctx.font = '900 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`${orgName} — OFFICIAL MEMBER ID CARD`, W / 2, 70);
  ctx.fillStyle = '#64748B';
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(
    `Membership No.: ${member.membershipCode}  •  ${member.categoryLabel} (${theme.colorLabel} Theme)  •  Print / Cut along outer border`,
    W / 2,
    104,
  );

  const cardW = 640;
  const cardH = 920;
  const leftX = 110;
  const rightX = W - 110 - cardW;
  const cardY = 142;

  const drawCardShell = (x: number) => {
    ctx.save();
    drawRoundedRect(ctx, x, cardY, cardW, cardH, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    // Top theme gradient bar + inner border accent (matches preview)
    ctx.fillStyle = createGradientFromCss(ctx, theme.headerGradient, x, cardY, x + cardW, cardY, theme.pillBg);
    ctx.fillRect(x, cardY, cardW, 22);
    ctx.fillStyle = theme.innerBorder || '#D4AF37';
    ctx.fillRect(x, cardY + 22, cardW, 6);
    ctx.restore();

    // Outer card border
    ctx.strokeStyle = theme.outerBorder || '#0B2545';
    ctx.lineWidth = 8;
    drawRoundedRect(ctx, x, cardY, cardW, cardH, 28);
    ctx.stroke();
  };

  // ==================== FRONT CARD ====================
  drawCardShell(leftX);

  // White Org Header (Logo + Org Name in theme.outerBorder)
  if (logoImg) {
    drawContainedImage(ctx, logoImg, leftX + 42, cardY + 38, 66, 66);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.outerBorder || '#0B2545';
  ctx.font = '900 21px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  drawWrappedText(ctx, orgName.toUpperCase(), leftX + 120, cardY + 62, cardW - 156, 24, 'left');
  ctx.fillStyle = '#0B2545';
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Reg. No.: ${regNo}`, leftX + 120, cardY + 100);

  // Sub-pill: A Registered Non-Profit Organization
  ctx.fillStyle = theme.pillBg || '#0B2545';
  drawRoundedRect(ctx, leftX + (cardW - 300) / 2, cardY + 112, 300, 24, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('A Registered Non-Profit Organization', leftX + cardW / 2, cardY + 128);

  // 3 Official Accreditation Emblems Strip (NITI Aayog | MSME | NITI DARPAN)
  const stripX = leftX + 34;
  const stripY = cardY + 144;
  const stripW = cardW - 68;
  const stripH = 68;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, stripX, stripY, stripW, stripH, 14);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const colW = stripW / 3;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(stripX + colW, stripY + 8);
  ctx.lineTo(stripX + colW, stripY + stripH - 8);
  ctx.moveTo(stripX + colW * 2, stripY + 8);
  ctx.lineTo(stripX + colW * 2, stripY + stripH - 8);
  ctx.stroke();

  if (nitiImg) drawContainedImage(ctx, nitiImg, stripX + 8, stripY + 5, colW - 16, stripH - 10);
  if (msmeImg) drawContainedImage(ctx, msmeImg, stripX + colW + 8, stripY + 5, colW - 16, stripH - 10);
  if (darpanImg) drawContainedImage(ctx, darpanImg, stripX + colW * 2 + 8, stripY + 5, colW - 16, stripH - 10);

  // MEMBER ID CARD Gradient Pill
  const frontPillW = 300;
  const frontPillX = leftX + (cardW - frontPillW) / 2;
  ctx.fillStyle = createGradientFromCss(ctx, theme.headerGradient, frontPillX, cardY + 224, frontPillX + frontPillW, cardY + 224, theme.pillBg);
  drawRoundedRect(ctx, frontPillX, cardY + 224, frontPillW, 40, 20);
  ctx.fill();
  ctx.strokeStyle = theme.innerBorder || '#D4AF37';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('MEMBER ID CARD', leftX + cardW / 2, cardY + 250);

  // Photo (Left) + Crisp Front QR (Right) Side-by-Side (matches preview)
  const photoW = 166;
  const photoH = 198;
  const photoX = leftX + 100;
  const photoY = cardY + 278;
  if (photoImg) {
    drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH, 16);
  } else {
    ctx.fillStyle = createGradientFromCss(ctx, theme.headerGradient, photoX, photoY, photoX + photoW, photoY + photoH, theme.pillBg);
    drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 16);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.pillText || '#FFFFFF';
    ctx.font = '900 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(initials, photoX + photoW / 2, photoY + 106);
    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(categoryConfig.shortLabel.toUpperCase(), photoX + photoW / 2, photoY + 136);
  }
  ctx.strokeStyle = theme.photoBorder || theme.outerBorder || '#0B2545';
  ctx.lineWidth = 5;
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 16);
  ctx.stroke();

  // Front QR Box
  const fQrBoxSize = 166;
  const fQrX = leftX + cardW - 100 - fQrBoxSize;
  const fQrY = cardY + 278;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, fQrX, fQrY, fQrBoxSize, fQrBoxSize, 16);
  ctx.fill();
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 3;
  ctx.stroke();
  drawQrCode(ctx, verifyUrl, fQrX + 8, fQrY + 8, fQrBoxSize - 16, 4);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Member ID', fQrX + fQrBoxSize / 2, fQrY + fQrBoxSize + 18);
  ctx.fillStyle = theme.pillBg || '#0B2545';
  drawRoundedRect(ctx, fQrX + 6, fQrY + fQrBoxSize + 25, fQrBoxSize - 12, 26, 13);
  ctx.fill();
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '800 12px monospace';
  ctx.fillText(member.membershipCode, fQrX + fQrBoxSize / 2, fQrY + fQrBoxSize + 43);

  // Member Name & Category Pill
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = '900 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(member.applicantName, leftX + cardW / 2, cardY + 542);

  const catPillW = Math.min(340, Math.max(210, member.categoryLabel.length * 14 + 60));
  ctx.fillStyle = theme.pillBg || '#0B2545';
  drawRoundedRect(ctx, leftX + (cardW - catPillW) / 2, cardY + 556, catPillW, 34, 17);
  ctx.fill();
  ctx.strokeStyle = theme.innerBorder || '#D4AF37';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(member.categoryLabel, leftX + cardW / 2, cardY + 578);

  // Front Details Table (including Member Address)
  const frontRows: [string, string, string?][] = [
    ['Membership No.', member.membershipCode, '#0B2545'],
    ['Date of Issue', issueDate, '#0B2545'],
    ['Valid Upto', validUpto, theme.accentText || '#0B2545'],
    ['Date of Birth', dobText, '#0B2545'],
    ['Member Type', member.categoryLabel, '#0B2545'],
    ...(member.bloodGroup ? [['Blood Group', member.bloodGroup, '#BE123C'] as [string, string, string]] : []),
  ];
  let rowY = cardY + 622;
  for (const [k, v, valColor] of frontRows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(k, leftX + 34, rowY);

    ctx.fillStyle = valColor || '#0B2545';
    ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`: ${v}`, leftX + 162, rowY);
    rowY += 29;
  }

  // Member Residential Address (wrapped up to 3 lines cleanly)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Address', leftX + 34, rowY);
  ctx.fillStyle = '#0B2545';
  ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  drawWrappedText(ctx, `: ${memberAddress}`, leftX + 162, rowY, 240, 19, 'left', 3);

  // Official Grow India Round Seal + Dharmendra Dhakad Digital Signature (bottom-right of front card)
  const sigCenterX = leftX + cardW - 116;
  if (sealImg) {
    drawContainedImage(ctx, sealImg, sigCenterX - 58, cardY + cardH - 252, 116, 116);
  }
  if (sigImg) {
    drawContainedImage(ctx, sigImg, sigCenterX - 88, cardY + cardH - 150, 176, 56);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1E3A8A';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText(managerName.split(' ')[0] || managerName, sigCenterX, cardY + cardH - 104);
  }
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sigCenterX - 84, cardY + cardH - 92);
  ctx.lineTo(sigCenterX + 84, cardY + cardH - 92);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = '800 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(managerName, sigCenterX, cardY + cardH - 72);
  ctx.fillStyle = '#64748B';
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(managerDesignation, sigCenterX, cardY + cardH - 54);

  // Front Bottom Accent Bar
  ctx.save();
  drawRoundedRect(ctx, leftX, cardY, cardW, cardH, 28);
  ctx.clip();
  ctx.fillStyle = theme.innerBorder || '#D4AF37';
  ctx.fillRect(leftX, cardY + cardH - 28, cardW, 6);
  ctx.fillStyle = createGradientFromCss(ctx, theme.headerGradient, leftX, cardY + cardH - 22, leftX + cardW, cardY + cardH - 22, theme.pillBg);
  ctx.fillRect(leftX, cardY + cardH - 22, cardW, 22);
  ctx.restore();
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, leftX, cardY, cardW, cardH, 28);
  ctx.stroke();

  // ==================== BACK CARD ====================
  drawCardShell(rightX);

  // Back White Header
  if (logoImg) {
    ctx.drawImage(logoImg, rightX + 42, cardY + 48, 66, 66);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.outerBorder || '#0B2545';
  ctx.font = '900 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  drawWrappedText(ctx, orgName.toUpperCase(), rightX + 122, cardY + 72, cardW - 156, 26, 'left');
  ctx.fillStyle = '#0B2545';
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Reg. No.: ${regNo}`, rightX + 122, cardY + 110);

  // Member Guidelines Pill
  const backPillW = 300;
  const backPillX = rightX + (cardW - backPillW) / 2;
  ctx.fillStyle = createGradientFromCss(ctx, theme.headerGradient, backPillX, cardY + 138, backPillX + backPillW, cardY + 138, theme.pillBg);
  drawRoundedRect(ctx, backPillX, cardY + 138, backPillW, 42, 21);
  ctx.fill();
  ctx.strokeStyle = theme.innerBorder || '#D4AF37';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Member Guidelines', rightX + cardW / 2, cardY + 165);

  // Soft Theme Guidelines Card
  const guideX = rightX + 34;
  const guideY = cardY + 200;
  const guideW = cardW - 68;
  const guideH = 266;
  ctx.fillStyle = theme.softBg || '#F8FAFC';
  drawRoundedRect(ctx, guideX, guideY, guideW, guideH, 20);
  ctx.fill();
  ctx.strokeStyle = theme.innerBorder || '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  const guidelines = [
    `This card identifies you as a registered ${member.categoryLabel} of ${orgName}.`,
    'The card is non-transferable and must be used only by the registered member.',
    'Please inform the foundation in case of loss or changes in your details.',
    'As a member, you are encouraged to participate in foundation programs and social initiatives.',
  ];
  let gy = guideY + 34;
  for (const line of guidelines) {
    ctx.fillStyle = theme.outerBorder || '#0B2545';
    ctx.beginPath();
    ctx.arc(guideX + 26, gy - 5, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('✓', guideX + 26, gy - 1);

    ctx.fillStyle = '#1E293B';
    ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    gy = drawWrappedText(ctx, line, guideX + 46, gy, guideW - 68, 22, 'left') + 12;
  }

  // Contact Info + Large Crisp Back QR Box
  const contactX = rightX + 34;
  const contactY = cardY + 488;
  const contactW = cardW - 68;
  const contactH = 310;
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, contactX, contactY, contactW, contactH, 20);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Left Contact Column
  const infoMaxW = 300;
  let cy = contactY + 40;
  ctx.textAlign = 'left';
  const contactLines: [string, string][] = [
    ['Email', email || '—'],
    ['Website', website || '—'],
    ['Phone', phone || '—'],
    ['Address', address],
  ];
  for (const [label, val] of contactLines) {
    if (!val || val === '—') continue;
    ctx.fillStyle = theme.outerBorder || '#0B2545';
    ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(label.toUpperCase(), contactX + 22, cy);
    ctx.fillStyle = '#334155';
    ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    cy = drawWrappedText(ctx, val, contactX + 22, cy + 20, infoMaxW, 20, 'left') + 12;
  }

  // Divider inside contact box
  const qrColX = contactX + contactW - 236;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(qrColX - 10, contactY + 20);
  ctx.lineTo(qrColX - 10, contactY + contactH - 20);
  ctx.stroke();

  // Large Crisp Back QR Code (208x208 px, quietZone = 2)
  const bQrBoxSize = 208;
  const bQrX = qrColX + 8;
  const bQrY = contactY + 24;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, bQrX, bQrY, bQrBoxSize, bQrBoxSize, 16);
  ctx.fill();
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 3;
  ctx.stroke();
  drawQrCode(ctx, verifyUrl, bQrX + 8, bQrY + 8, bQrBoxSize - 16, 4);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = '800 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Scan & Verify', bQrX + bQrBoxSize / 2, bQrY + bQrBoxSize + 24);
  ctx.fillText('Membership', bQrX + bQrBoxSize / 2, bQrY + bQrBoxSize + 44);

  // Back Bottom Theme Gradient Slogan Footer
  ctx.save();
  drawRoundedRect(ctx, rightX, cardY, cardW, cardH, 28);
  ctx.clip();
  ctx.fillStyle = createGradientFromCss(ctx, theme.headerGradient, rightX, cardY + cardH - 72, rightX + cardW, cardY + cardH - 72, theme.pillBg);
  ctx.fillRect(rightX, cardY + cardH - 72, cardW, 72);
  ctx.restore();
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, rightX, cardY, cardW, cardH, 28);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = 'italic 700 17px Georgia, serif';
  ctx.fillText('Together for an Educated, Empowered and Inclusive India', rightX + cardW / 2, cardY + cardH - 30);

  const jpeg = canvas.toDataURL('image/jpeg', 0.94);
  const pdfBlob = buildSinglePageJpegPdf(jpeg, W, H, 841.89, 595.28);
  triggerBlobDownload(pdfBlob, `Member-ID-Card-${member.membershipCode}.pdf`);
}

/** 3. Official Membership Form / Profile Summary — A4 Portrait PDF */
export async function downloadMembershipFormPdf(
  member: NgoMemberRecord,
  org: NgoOrgPrintMeta,
): Promise<void> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const categoryConfig = getMembershipCategory(member.category);
  const theme = categoryConfig.cardTheme;
  const verifyUrl = buildMemberVerifyUrl(org.siteSlug || member.siteSlug || '', member.membershipCode);
  const certId = formatCertificateId(member.membershipCode);
  const issueDate = formatMembershipDate(member.issuedAt);
  const validUpto = member.isLifetime ? 'Lifetime' : formatMembershipDate(member.expiresAt);
  const dobText = member.dateOfBirth ? formatMembershipDate(member.dateOfBirth) : '—';
  const orgName = org.orgName || member.organizationName || 'Organization';
  const regNo = org.registrationNumber || member.registrationNumber || 'Registered NGO';
  const address = org.address || member.orgAddress || NGO_CERTIFICATE_ADDRESS;
  const managerName = org.managerName || member.managerName || orgName;

  const [logoImg, photoImg] = await Promise.all([
    loadImageSafe(org.logoSrc || member.logoUrl || '/assets/grow-india-logo.svg'),
    loadImageSafe(member.photoDataUrl || ''),
  ]);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Page outer border
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 8;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  // Top Letterhead Banner
  ctx.fillStyle = theme.pillBg || '#0B2545';
  ctx.fillRect(36, 36, W - 72, 195);

  if (logoImg) {
    ctx.drawImage(logoImg, 68, 66, 132, 132);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '900 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(orgName.toUpperCase(), 224, 112);
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`CIN: ${NGO_CERTIFICATE_CIN}  •  Reg No.: ${regNo}`, 224, 148);
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  drawWrappedText(ctx, address, 224, 180, W - 290, 22, 'left');

  // Form Title Strip
  ctx.fillStyle = theme.softBg || '#F1F5F9';
  ctx.fillRect(60, 256, W - 120, 62);
  ctx.strokeStyle = theme.outerBorder || '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(60, 256, W - 120, 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('OFFICIAL MEMBERSHIP REGISTRATION FORM & RECORD', W / 2, 296);

  // Top Member Summary + Passport Photo
  const photoX = W - 266;
  const photoY = 348;
  const photoW = 196;
  const photoH = 240;
  if (photoImg) {
    drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH, 12);
  } else {
    ctx.fillStyle = '#E2E8F0';
    drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 12);
    ctx.fill();
  }
  ctx.strokeStyle = theme.photoBorder || theme.outerBorder || '#0B2545';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 12);
  ctx.stroke();

  const summaryRows: [string, string][] = [
    ['Membership Number', member.membershipCode],
    ['Certificate ID', certId],
    ['Membership Category', `${member.categoryLabel} (${categoryConfig.feeDisplay})`],
    ['Status', (member.status || 'APPROVED').toUpperCase()],
    ['Issue Date', issueDate],
    ['Valid Upto', validUpto],
  ];
  let sy = 368;
  for (const [k, v] of summaryRows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(k, 72, sy);
    ctx.fillStyle = '#0B2545';
    ctx.font = '800 19px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(v, 330, sy);
    sy += 38;
  }

  // Personal Details Section Header
  ctx.fillStyle = '#0B2545';
  ctx.fillRect(60, 626, W - 120, 44);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('1. MEMBER PERSONAL & CONTACT DETAILS', 80, 655);

  const memberAddress = [member.address, member.city, member.state, member.pinCode].filter(Boolean).join(', ') || '—';
  const personalRows: [string, string][] = [
    ['Full Name', member.applicantName || '—'],
    ['Father / Guardian Name', member.fatherName || '—'],
    ['Date of Birth', dobText],
    ['Gender', member.gender || '—'],
    ['Blood Group', member.bloodGroup || '—'],
    ['Mobile Number', member.mobile || '—'],
    ['Email Address', member.email || '—'],
    ['Qualification', member.qualification || '—'],
    ['Occupation', member.occupation || '—'],
    ['Residential Address', memberAddress],
  ];

  let py = 706;
  personalRows.forEach(([label, val], idx) => {
    if (idx % 2 === 0) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(60, py - 28, W - 120, 46);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(label, 80, py);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(String(val).slice(0, 68), 380, py);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(60, py + 18);
    ctx.lineTo(W - 60, py + 18);
    ctx.stroke();
    py += 46;
  });

  // Fee & Payment Section
  const payHeaderY = py + 24;
  ctx.fillStyle = '#0B2545';
  ctx.fillRect(60, payHeaderY, W - 120, 44);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('2. MEMBERSHIP CONTRIBUTION & VERIFICATION', 80, payHeaderY + 29);

  const feeRupees = Math.round((Number(member.feePaise) || 0) / 100);
  const paymentRows: [string, string][] = [
    ['Contribution Amount', feeRupees > 0 ? `₹${feeRupees.toLocaleString('en-IN')}` : 'Free / Waived'],
    ['Payment Mode', member.paymentMode || 'Online / Verified'],
    ['Transaction / UTR Ref', member.utrNumber || 'Verified'],
  ];
  let qy = payHeaderY + 78;
  for (const [k, v] of paymentRows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(k, 80, qy);
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(v, 380, qy);
    qy += 40;
  }

  // Footer with QR + Declaration + Signatory
  const footerY = H - 270;
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 68, footerY - 20, 202, 202, 12);
  ctx.stroke();
  drawQrCode(ctx, verifyUrl, 74, footerY - 14, 190, 4);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Scan to Verify Online', 74, footerY + 202);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  drawWrappedText(
    ctx,
    `Declaration: I hereby confirm that the above details are true and correct, and I agree to abide by the rules, ethics, and welfare objectives of ${orgName}.`,
    288,
    footerY + 34,
    530,
    24,
    'left',
  );

  ctx.textAlign = 'center';
  ctx.strokeStyle = '#0B2545';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W - 350, footerY + 122);
  ctx.lineTo(W - 80, footerY + 122);
  ctx.stroke();
  ctx.fillStyle = '#0B2545';
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(managerName, W - 215, footerY + 150);
  ctx.fillStyle = '#64748B';
  ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Authorized Signatory', W - 215, footerY + 174);

  const jpeg = canvas.toDataURL('image/jpeg', 0.92);
  const pdfBlob = buildSinglePageJpegPdf(jpeg, W, H, 595.28, 841.89);
  triggerBlobDownload(pdfBlob, `Membership-Form-${member.membershipCode}.pdf`);
}
