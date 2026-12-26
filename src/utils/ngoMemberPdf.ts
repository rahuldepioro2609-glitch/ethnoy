import { generateQrSvgMarkup } from './qrCode';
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

function svgMarkupToDataUrl(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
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
): number {
  ctx.textAlign = align;
  const words = (text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let curY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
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
  const verifyUrl = buildMemberVerifyUrl(org.siteSlug, member.membershipCode);
  const certId = formatCertificateId(member.membershipCode);
  const issueDate = formatMembershipDate(member.issuedAt);
  const validUpto = member.isLifetime ? 'Lifetime' : formatMembershipDate(member.expiresAt);
  const orgName = org.orgName || member.organizationName || 'Organization';
  const regNo = org.registrationNumber || member.registrationNumber || 'Registered NGO';
  const managerName = org.managerName || member.managerName || orgName;
  const managerDesignation = org.managerDesignation || member.managerDesignation || 'Authorized Signatory';
  const tagline = org.tagline || member.tagline || 'Education  |  Empowerment  |  Social Welfare';

  const [logoImg, photoImg, qrImg] = await Promise.all([
    loadImageSafe(org.logoSrc || member.logoUrl || '/assets/grow-india-logo.svg'),
    loadImageSafe(member.photoDataUrl || ''),
    loadImageSafe(svgMarkupToDataUrl(generateQrSvgMarkup(verifyUrl, 240))),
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
  if (qrImg) {
    ctx.drawImage(qrImg, 120, 856, 196, 196);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Scan to Verify Authenticity', 120, 1072);
  }

  // Center seal circle
  ctx.save();
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(W / 2, 956, 68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(W / 2, 956, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.accentText || '#0B2545';
  ctx.font = '900 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('VERIFIED', W / 2, 950);
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('OFFICIAL SEAL', W / 2, 972);
  ctx.restore();

  // Authorized Signatory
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

/** 2. Official Member ID Card (Front + Back) — A4 Landscape PDF */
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
  const verifyUrl = buildMemberVerifyUrl(org.siteSlug, member.membershipCode);
  const issueDate = formatMembershipDate(member.issuedAt);
  const validUpto = member.isLifetime ? 'Lifetime' : formatMembershipDate(member.expiresAt);
  const dobText = member.dateOfBirth ? formatMembershipDate(member.dateOfBirth) : '—';
  const orgName = org.orgName || member.organizationName || 'Organization';
  const regNo = org.registrationNumber || member.registrationNumber || 'Registered NGO';
  const phone = org.contactPhone || member.contactPhone || '';
  const email = org.contactEmail || member.contactEmail || '';
  const address = org.address || member.orgAddress || NGO_CERTIFICATE_ADDRESS;

  const [logoImg, photoImg, qrImg] = await Promise.all([
    loadImageSafe(org.logoSrc || member.logoUrl || '/assets/grow-india-logo.svg'),
    loadImageSafe(member.photoDataUrl || ''),
    loadImageSafe(svgMarkupToDataUrl(generateQrSvgMarkup(verifyUrl, 280))),
  ]);

  // Page canvas background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = '900 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`${orgName} — OFFICIAL MEMBER ID CARD`, W / 2, 74);
  ctx.fillStyle = '#64748B';
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Membership No.: ${member.membershipCode}  •  ${member.categoryLabel}  •  Print / Cut along outer border`, W / 2, 108);

  const cardW = 640;
  const cardH = 910;
  const leftX = 110;
  const rightX = W - 110 - cardW;
  const cardY = 150;

  // ==================== FRONT CARD ====================
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, leftX, cardY, cardW, cardH, 28);
  ctx.fill();
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Front Header Band
  ctx.save();
  drawRoundedRect(ctx, leftX + 5, cardY + 5, cardW - 10, 175, 22);
  ctx.clip();
  ctx.fillStyle = theme.pillBg || '#0B2545';
  ctx.fillRect(leftX, cardY, cardW, 180);
  ctx.restore();

  if (logoImg) {
    ctx.drawImage(logoImg, leftX + 28, cardY + 30, 88, 88);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  drawWrappedText(ctx, orgName.toUpperCase(), leftX + 132, cardY + 62, cardW - 160, 28, 'left');
  ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Reg: ${regNo}`, leftX + 132, cardY + 138);

  // Category Ribbon
  ctx.fillStyle = theme.softBg || '#F1F5F9';
  drawRoundedRect(ctx, leftX + 36, cardY + 198, cardW - 72, 42, 21);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.accentText || '#0B2545';
  ctx.font = '900 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`${member.categoryLabel.toUpperCase()} IDENTITY CARD`, leftX + cardW / 2, cardY + 225);

  // Member Passport Photo
  const photoW = 190;
  const photoH = 230;
  const photoX = leftX + (cardW - photoW) / 2;
  const photoY = cardY + 262;
  if (photoImg) {
    drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH, 16);
  } else {
    ctx.fillStyle = '#E2E8F0';
    drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 16);
    ctx.fill();
  }
  ctx.strokeStyle = theme.photoBorder || theme.outerBorder || '#0B2545';
  ctx.lineWidth = 5;
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 16);
  ctx.stroke();

  // Member Name & Code
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = '900 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(member.applicantName, leftX + cardW / 2, photoY + photoH + 46);

  ctx.fillStyle = theme.accentText || '#7C3AED';
  ctx.font = '800 19px monospace';
  ctx.fillText(`ID: ${member.membershipCode}`, leftX + cardW / 2, photoY + photoH + 78);

  // Front Details Table
  const frontRows: [string, string][] = [
    ['Father / Guardian', member.fatherName || '—'],
    ['Date of Birth', dobText],
    ['Blood Group', member.bloodGroup || '—'],
    ['Mobile', member.mobile || '—'],
    ['Valid Upto', validUpto],
  ];
  let rowY = photoY + photoH + 124;
  for (const [k, v] of frontRows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(k, leftX + 46, rowY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(v, leftX + cardW - 46, rowY);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX + 46, rowY + 12);
    ctx.lineTo(leftX + cardW - 46, rowY + 12);
    ctx.stroke();
    rowY += 42;
  }

  // ==================== BACK CARD ====================
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, rightX, cardY, cardW, cardH, 28);
  ctx.fill();
  ctx.strokeStyle = theme.outerBorder || '#0B2545';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Back Header
  ctx.fillStyle = theme.softBg || '#F8FAFC';
  drawRoundedRect(ctx, rightX + 18, cardY + 22, cardW - 36, 74, 16);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B2545';
  ctx.font = '900 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('VERIFICATION & CARD GUIDELINES', rightX + cardW / 2, cardY + 66);

  // Back QR Code
  if (qrImg) {
    ctx.drawImage(qrImg, rightX + (cardW - 268) / 2, cardY + 112, 268, 268);
  }
  ctx.fillStyle = '#475569';
  ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Scan QR to verify live membership status', rightX + cardW / 2, cardY + 404);

  // Member Contact & Address
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0B2545';
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Member Details:', rightX + 44, cardY + 450);
  ctx.fillStyle = '#334155';
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(`Email: ${member.email || '—'}`, rightX + 44, cardY + 478);
  ctx.fillText(`Issue Date: ${issueDate}`, rightX + 44, cardY + 506);
  const memberAddr = [member.address, member.city, member.state, member.pinCode].filter(Boolean).join(', ');
  if (memberAddr) {
    drawWrappedText(ctx, `Address: ${memberAddr}`, rightX + 44, cardY + 534, cardW - 88, 24, 'left');
  }

  // Guidelines
  ctx.fillStyle = '#0B2545';
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Important Terms:', rightX + 44, cardY + 615);
  ctx.fillStyle = '#475569';
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const terms = [
    '1. This card is the official property of the issuing NGO.',
    '2. Valid only with an active membership status online.',
    '3. Non-transferable. Please carry during NGO programs.',
    '4. If found, please return to the registered office below.',
  ];
  terms.forEach((t, i) => {
    ctx.fillText(t, rightX + 44, cardY + 648 + i * 30);
  });

  // Back Org Footer Box
  ctx.fillStyle = theme.pillBg || '#0B2545';
  drawRoundedRect(ctx, rightX + 28, cardY + cardH - 138, cardW - 56, 112, 16);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.pillText || '#FFFFFF';
  ctx.font = '800 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(orgName, rightX + cardW / 2, cardY + cardH - 102);
  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  drawWrappedText(
    ctx,
    [address, phone ? `Phone: ${phone}` : '', email ? `Email: ${email}` : ''].filter(Boolean).join('  •  '),
    rightX + cardW / 2,
    cardY + cardH - 74,
    cardW - 92,
    20,
    'center',
  );

  const jpeg = canvas.toDataURL('image/jpeg', 0.92);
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
  const verifyUrl = buildMemberVerifyUrl(org.siteSlug, member.membershipCode);
  const certId = formatCertificateId(member.membershipCode);
  const issueDate = formatMembershipDate(member.issuedAt);
  const validUpto = member.isLifetime ? 'Lifetime' : formatMembershipDate(member.expiresAt);
  const dobText = member.dateOfBirth ? formatMembershipDate(member.dateOfBirth) : '—';
  const orgName = org.orgName || member.organizationName || 'Organization';
  const regNo = org.registrationNumber || member.registrationNumber || 'Registered NGO';
  const address = org.address || member.orgAddress || NGO_CERTIFICATE_ADDRESS;
  const managerName = org.managerName || member.managerName || orgName;

  const [logoImg, photoImg, qrImg] = await Promise.all([
    loadImageSafe(org.logoSrc || member.logoUrl || '/assets/grow-india-logo.svg'),
    loadImageSafe(member.photoDataUrl || ''),
    loadImageSafe(svgMarkupToDataUrl(generateQrSvgMarkup(verifyUrl, 220))),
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
  if (qrImg) {
    ctx.drawImage(qrImg, 74, footerY - 14, 190, 190);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Scan to Verify Online', 74, footerY + 198);
  }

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
