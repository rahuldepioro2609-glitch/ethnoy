export interface PromoCardOptions {
  academyName: string;
  teacherName?: string;
  subjectOrField?: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  linkUrl: string;
  academyLogoUrl?: string;
  teacherPhotoUrl?: string;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src || !src.trim()) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed === rest ? trimmed : `${trimmed}...`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function getInitials(name: string): string {
  const parts = (name || 'MC').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

async function renderPromoCard(opts: PromoCardOptions, skipImages: boolean): Promise<string> {
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Rich Violet-Indigo-Teal Background Gradient
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#1E1044');
  bg.addColorStop(0.52, '#3B1764');
  bg.addColorStop(1, '#0F2C59');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Decorative glowing blobs
  const glow1 = ctx.createRadialGradient(180, 160, 20, 180, 160, 340);
  glow1.addColorStop(0, 'rgba(139, 92, 246, 0.42)');
  glow1.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, size, size);

  const glow2 = ctx.createRadialGradient(900, 880, 20, 900, 880, 360);
  glow2.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
  glow2.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, size, size);

  // Outer subtle border frame
  drawRoundedRect(ctx, 42, 42, size - 84, size - 84, 44);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.35)';
  ctx.stroke();

  const [logoImg, teacherImg] = skipImages
    ? [null, null]
    : await Promise.all([
        loadImageSafe(opts.academyLogoUrl || ''),
        loadImageSafe(opts.teacherPhotoUrl || ''),
      ]);

  // 2. Top Header: Academy Logo + Academy Name + Field/Subject Pill
  const headerY = 92;
  const logoCx = 136;
  const logoCy = headerY + 46;
  const logoR = 46;

  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (logoImg) {
    const lScale = Math.max((logoR * 2) / logoImg.width, (logoR * 2) / logoImg.height);
    const lDrawW = logoImg.width * lScale;
    const lDrawH = logoImg.height * lScale;
    ctx.drawImage(logoImg, logoCx - lDrawW / 2, logoCy - lDrawH / 2, lDrawW, lDrawH);
  } else {
    const logoGrad = ctx.createLinearGradient(logoCx - logoR, logoCy - logoR, logoCx + logoR, logoCy + logoR);
    logoGrad.addColorStop(0, '#8B5CF6');
    logoGrad.addColorStop(1, '#10B981');
    ctx.fillStyle = logoGrad;
    ctx.fillRect(logoCx - logoR, logoCy - logoR, logoR * 2, logoR * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 34px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(opts.academyName), logoCx, logoCy + 2);
  }
  ctx.restore();

  // Logo ring
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR + 3, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#C4B5FD';
  ctx.stroke();

  // Academy Name
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 34px Inter, system-ui, -apple-system, sans-serif';
  const academyLines = wrapTextLines(ctx, opts.academyName || 'My Coaching Academy', 560, 1);
  ctx.fillText(academyLines[0] || 'My Coaching Academy', 206, headerY + 8);

  // Field / Subject Subtitle
  ctx.fillStyle = '#6EE7B7';
  ctx.font = '700 22px Inter, system-ui, -apple-system, sans-serif';
  const fieldText = opts.subjectOrField?.trim() || 'Online MCQ Test & Live Classes';
  const fieldLines = wrapTextLines(ctx, fieldText, 560, 1);
  ctx.fillText(fieldLines[0] || fieldText, 206, headerY + 52);

  // Top-right Badge Pill
  const badgeLabel = (opts.badgeText || 'LIVE NOW').toUpperCase();
  ctx.font = '900 20px Inter, system-ui, -apple-system, sans-serif';
  const badgeW = Math.min(240, ctx.measureText(badgeLabel).width + 44);
  const badgeX = size - 88 - badgeW;
  drawRoundedRect(ctx, badgeX, headerY + 18, badgeW, 50, 25);
  ctx.fillStyle = '#10B981';
  ctx.fill();
  ctx.fillStyle = '#04152D';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeLabel, badgeX + badgeW / 2, headerY + 44, badgeW - 24);

  // Divider
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(88, 224, size - 176, 2);

  // 3. Main Hero Card (Center)
  const cardX = 88;
  const cardY = 264;
  const cardW = size - 176;
  const cardH = 490;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const hasTeacherPhoto = Boolean(teacherImg);
  const textMaxW = hasTeacherPhoto ? cardW - 310 : cardW - 88;
  const textX = cardX + 48;

  // Eyebrow pill inside white card
  const eyebrow = (opts.subtitle || 'PRACTICE & WIN').toUpperCase();
  ctx.font = '800 18px Inter, system-ui, -apple-system, sans-serif';
  const eyeW = Math.min(textMaxW, ctx.measureText(eyebrow).width + 36);
  drawRoundedRect(ctx, textX, cardY + 44, eyeW, 40, 20);
  ctx.fillStyle = '#EDE6FF';
  ctx.fill();
  ctx.fillStyle = '#6D28D9';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(eyebrow, textX + 18, cardY + 65, eyeW - 36);

  // Main Title
  ctx.fillStyle = '#0B1942';
  ctx.font = '900 48px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  const titleLines = wrapTextLines(ctx, opts.title || 'Online Mock Test Series', textMaxW, 3);
  let titleY = cardY + 108;
  for (const line of titleLines) {
    ctx.fillText(line, textX, titleY);
    titleY += 60;
  }

  // Teacher Name line
  if (opts.teacherName?.trim()) {
    ctx.fillStyle = '#475569';
    ctx.font = '700 26px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(`Educator: ${opts.teacherName.trim()}`, textX, Math.max(titleY + 18, cardY + 318));
  }

  // Accent bar inside card
  const barY = cardY + cardH - 86;
  const barGrad = ctx.createLinearGradient(textX, barY, textX + 260, barY);
  barGrad.addColorStop(0, '#7C3AED');
  barGrad.addColorStop(1, '#10B981');
  drawRoundedRect(ctx, textX, barY, 240, 10, 5);
  ctx.fillStyle = barGrad;
  ctx.fill();

  ctx.fillStyle = '#64748B';
  ctx.font = '700 20px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('Attempt Online · Instant Result & Rank', textX, barY + 24);

  // Optional Teacher Photo Circle on right side of hero card
  if (teacherImg) {
    const pR = 112;
    const pCx = cardX + cardW - 150;
    const pCy = cardY + cardH / 2;

    // Outer gradient ring
    const ringGrad = ctx.createLinearGradient(pCx - pR, pCy - pR, pCx + pR, pCy + pR);
    ringGrad.addColorStop(0, '#7C3AED');
    ringGrad.addColorStop(1, '#10B981');
    ctx.beginPath();
    ctx.arc(pCx, pCy, pR + 8, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(pCx, pCy, pR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    // Cover-fit image into circle
    const scale = Math.max((pR * 2) / teacherImg.width, (pR * 2) / teacherImg.height);
    const drawW = teacherImg.width * scale;
    const drawH = teacherImg.height * scale;
    ctx.drawImage(teacherImg, pCx - drawW / 2, pCy - drawH / 2, drawW, drawH);
    ctx.restore();
  }

  // 4. Direct Link Pill
  const linkY = 790;
  drawRoundedRect(ctx, 88, linkY, size - 176, 86, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.55)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#A7F3D0';
  ctx.font = '800 18px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('ATTEMPT DIRECTLY AT', size / 2, linkY + 26);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px monospace';
  const cleanLink = opts.linkUrl.replace(/^https?:\/\//i, '');
  const displayLink = cleanLink.length > 56 ? `${cleanLink.slice(0, 53)}...` : cleanLink;
  ctx.fillText(displayLink, size / 2, linkY + 58);

  // 5. Footer Branding: Powered by MCQCast · ELTNOY Technology
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#E9D5FF';
  ctx.font = '900 26px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('Powered by MCQCast  ·  ELTNOY Technology', size / 2, 956);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = '600 18px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('Create. Teach. Broadcast.  |  eltnoy.com', size / 2, 994);

  try {
    return canvas.toDataURL('image/png');
  } catch {
    if (!skipImages) {
      return renderPromoCard(opts, true);
    }
    return '';
  }
}

export async function generatePromoCardDataUrl(opts: PromoCardOptions): Promise<string> {
  return renderPromoCard(opts, false);
}

export function downloadPromoCardPng(dataUrl: string, filename: string) {
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function buildPromoCaption(opts: {
  title: string;
  academyName: string;
  teacherName?: string;
  subjectOrField?: string;
  linkUrl: string;
}): string {
  const parts = [
    `🎯 ${opts.title}`,
    `🏫 ${opts.academyName}${opts.teacherName ? ` · By ${opts.teacherName}` : ''}`,
    opts.subjectOrField ? `📚 ${opts.subjectOrField}` : '',
    `🔗 Attempt / Join here: ${opts.linkUrl}`,
    `⚡ Powered by MCQCast · ELTNOY Technology`,
  ].filter(Boolean);
  return parts.join('\n');
}

export function sharePromoOnWhatsApp(caption: string) {
  window.open(`https://wa.me/?text=${encodeURIComponent(caption)}`, '_blank', 'noopener,noreferrer');
}

export function sharePromoOnFacebook(linkUrl: string, caption: string) {
  const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(linkUrl)}&quote=${encodeURIComponent(caption)}`;
  window.open(fbUrl, '_blank', 'noopener,noreferrer');
}

export async function sharePromoOnInstagram(dataUrl: string, filename: string, caption: string) {
  downloadPromoCardPng(dataUrl, filename);
  try {
    await navigator.clipboard.writeText(caption);
  } catch {
    // ignore clipboard errors
  }
  window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
}
