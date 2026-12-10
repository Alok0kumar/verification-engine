import path from 'node:path';
import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { generateQRCodeBuffer } from './qr.service.js';

type LucideNode =
  | ['path', { d: string }]
  | ['rect', { x?: number; y?: number; width: number; height: number; rx?: number }]
  | ['circle', { cx: number; cy: number; r: number }]
  | ['line', { x1: number; y1: number; x2: number; y2: number }];

const LUCIDE_CALENDAR: LucideNode[] = [
  ['path', { d: 'M8 2v4' }],
  ['path', { d: 'M16 2v4' }],
  ['rect', { width: 18, height: 18, x: 3, y: 4, rx: 2 }],
  ['path', { d: 'M3 10h18' }]
];

const LUCIDE_MAP_PIN: LucideNode[] = [
  ['path', { d: 'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0' }],
  ['circle', { cx: 12, cy: 10, r: 3 }]
];

const LUCIDE_ALERT_INNER: LucideNode[] = [
  ['line', { x1: 12, x2: 12, y1: 7.5, y2: 13 }],
  ['line', { x1: 12, x2: 12.01, y1: 16.5, y2: 16.5 }]
];

const LUCIDE_MEGAPHONE: LucideNode[] = [
  ['path', { d: 'm3 11 18-5v12L3 14v-3z' }],
  ['path', { d: 'M11.6 16.8a3 3 0 1 1-5.8-1.6' }]
];

const LUCIDE_USER: LucideNode[] = [
  ['path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }],
  ['circle', { cx: 12, cy: 7, r: 4 }]
];

const LUCIDE_MAIL: LucideNode[] = [
  ['rect', { width: 20, height: 16, x: 2, y: 4, rx: 2 }],
  ['path', { d: 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7' }]
];

const LUCIDE_ID_CARD: LucideNode[] = [
  ['path', { d: 'M16 10h2' }],
  ['path', { d: 'M16 14h2' }],
  ['path', { d: 'M6.17 15a3 3 0 0 1 5.66 0' }],
  ['circle', { cx: 9, cy: 11, r: 2 }],
  ['rect', { x: 2, y: 5, width: 20, height: 14, rx: 2 }]
];

const LUCIDE_SHIELD_CHECK: LucideNode[] = [
  ['path', { d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }],
  ['path', { d: 'm9 12 2 2 4-4' }]
];

const LUCIDE_INFO: LucideNode[] = [
  ['circle', { cx: 12, cy: 12, r: 10 }],
  ['path', { d: 'M12 16v-4' }],
  ['path', { d: 'M12 8h.01' }]
];

function drawLucideIcon(
  doc: PDFKit.PDFDocument,
  nodes: LucideNode[],
  x: number,
  y: number,
  size: number,
  color: string,
  strokeWidth = 2.1
) {
  doc.save();
  doc.translate(x, y);
  doc.scale(size / 24);
  doc.lineCap('round').lineJoin('round').lineWidth(strokeWidth).strokeColor(color);

  for (const [tag, attrs] of nodes) {
    if (tag === 'path') {
      doc.path(attrs.d).stroke();
    } else if (tag === 'rect') {
      const rx = attrs.rx || 0;
      if (rx > 0) {
        doc.roundedRect(attrs.x || 0, attrs.y || 0, attrs.width, attrs.height, rx).stroke();
      } else {
        doc.rect(attrs.x || 0, attrs.y || 0, attrs.width, attrs.height).stroke();
      }
    } else if (tag === 'circle') {
      doc.circle(attrs.cx, attrs.cy, attrs.r).stroke();
    } else if (tag === 'line') {
      doc.moveTo(attrs.x1, attrs.y1).lineTo(attrs.x2, attrs.y2).stroke();
    }
  }

  doc.restore();
}

export interface TicketDetails {
  eventName: string;
  eventDate: string;
  venue: string;
  participantName: string;
  registrationId: string;
  email?: string;
  college?: string;
  token: string;
  welcomeMessage?: string;
}

// Cache resolved asset paths and logo buffer at startup to avoid repeated disk I/O per ticket
const possibleLogoPaths = [
  path.join(process.cwd(), 'src', 'assets', 'ecell-logo.jpg'),
  path.join(process.cwd(), 'backend', 'src', 'assets', 'ecell-logo.jpg'),
  path.join(process.cwd(), 'dist', 'assets', 'ecell-logo.jpg'),
  path.join(process.cwd(), '..', 'frontend', 'public', 'ecell-logo.jpg'),
];
const cachedLogoPath = possibleLogoPaths.find(p => fs.existsSync(p));
const cachedLogoBuffer = cachedLogoPath ? fs.readFileSync(cachedLogoPath) : null;

const findFontPath = (fileName: string) =>
  [
    path.join(process.cwd(), 'src', 'assets', 'fonts', fileName),
    path.join(process.cwd(), 'backend', 'src', 'assets', 'fonts', fileName),
    path.join(process.cwd(), 'dist', 'assets', 'fonts', fileName),
  ].find(p => fs.existsSync(p));

const jakartaRegularPath = findFontPath('PlusJakartaSans-Regular.ttf');
const jakartaBoldPath = findFontPath('PlusJakartaSans-Bold.ttf');
const jakartaExtraBoldPath = findFontPath('PlusJakartaSans-ExtraBold.ttf');
const interRegularPath = findFontPath('Inter-Regular.ttf');
const interSemiBoldPath = findFontPath('Inter-SemiBold.ttf');
const interBoldPath = findFontPath('Inter-Bold.ttf');

/**
 * Generates an official, beautifully designed E-CELL NIET PDF Ticket
 * matching the exact bright card theme with layered wave artwork,
 * rocket motif, vector badges, entry advisory box, and cryptographic signature.
 */
export async function generateTicketPdf(details: TicketDetails): Promise<Buffer> {
  const qrBuffer = await generateQRCodeBuffer(details.token);

  // Format date and time
  let formattedDate = details.eventDate;
  try {
    const d = new Date(details.eventDate);
    if (!isNaN(d.getTime())) {
      formattedDate = d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata'
      });
    }
  } catch (e) {}

  return new Promise((resolve, reject) => {
    const W = 440;
    const H = 640;

    const doc = new PDFDocument({
      size: [W, H],
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      info: {
        Title: `${details.eventName} - Ticket - ${details.registrationId}`,
        Author: 'E-Cell NIET',
        Subject: 'Official Event Entry Ticket',
      }
    });

    const buffers: Buffer[] = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', (err) => reject(err));

    // Register Plus Jakarta Sans & Inter Google Fonts with safe fallback
    const fontDisplay = jakartaExtraBoldPath ? 'Jakarta-ExtraBold' : 'Helvetica-Bold';
    const fontBold = jakartaBoldPath ? 'Jakarta-Bold' : 'Helvetica-Bold';
    const fontSemiBold = interSemiBoldPath ? 'Inter-SemiBold' : (interBoldPath ? 'Inter-Bold' : 'Helvetica-Bold');
    const fontRegular = interRegularPath ? 'Inter-Regular' : (jakartaRegularPath ? 'Jakarta-Regular' : 'Helvetica');

    if (jakartaRegularPath) doc.registerFont('Jakarta-Regular', jakartaRegularPath);
    if (jakartaBoldPath) doc.registerFont('Jakarta-Bold', jakartaBoldPath);
    if (jakartaExtraBoldPath) doc.registerFont('Jakarta-ExtraBold', jakartaExtraBoldPath);
    if (interRegularPath) doc.registerFont('Inter-Regular', interRegularPath);
    if (interSemiBoldPath) doc.registerFont('Inter-SemiBold', interSemiBoldPath);
    if (interBoldPath) doc.registerFont('Inter-Bold', interBoldPath);

    // Page Background - Crisp White
    doc.rect(0, 0, W, H).fill('#ffffff');

    // Outer border with smooth rounded corners
    doc.roundedRect(10, 10, W - 20, H - 20, 16)
       .lineWidth(1)
       .strokeColor('#e2e8f0')
       .stroke();

    // 1. TOP-RIGHT DECORATIVE ARTWORK:
    // Rocket Silhouette tilted diagonally in the top-right background
    doc.save();
    doc.translate(330, 48);
    doc.rotate(45);
    doc.fillColor('#fecdd3', 0.28); // Soft translucent pink

    // Rocket body
    doc.moveTo(0, -22)
       .bezierCurveTo(7, -10, 7, 10, 5, 20)
       .lineTo(-5, 20)
       .bezierCurveTo(-7, 10, -7, -10, 0, -22)
       .fill();

    // Left fin
    doc.moveTo(-5, 8)
       .lineTo(-14, 18)
       .lineTo(-5, 17)
       .fill();

    // Right fin
    doc.moveTo(5, 8)
       .lineTo(14, 18)
       .lineTo(5, 17)
       .fill();

    // Window
    doc.circle(0, -2, 3).fillColor('#ffffff').fill();

    // Flame
    doc.moveTo(-3, 21)
       .lineTo(0, 27)
       .lineTo(3, 21)
       .fillColor('#fda4af')
       .fill();

    doc.restore();

    // Top-Right Wave Swooshes (Layered Burgundy/Red Waves)
    doc.save();
    // Layer 1 - Light coral wave
    doc.moveTo(270, 70)
       .bezierCurveTo(320, 58, 380, 85, W - 10, 72)
       .lineTo(W - 10, 100)
       .bezierCurveTo(390, 92, 340, 75, 270, 70)
       .fillColor('#fca5a5')
       .fill();

    // Layer 2 - Crimson red wave
    doc.moveTo(350, 90)
       .bezierCurveTo(380, 80, 410, 78, W - 10, 75)
       .lineTo(W - 10, 106)
       .bezierCurveTo(405, 96, 375, 94, 350, 90)
       .fillColor('#dc2626')
       .fill();

    // Layer 3 - Deep burgundy wave edge
    doc.moveTo(375, 94)
       .bezierCurveTo(395, 90, 415, 85, W - 10, 80)
       .lineTo(W - 10, 106)
       .bezierCurveTo(410, 100, 390, 98, 375, 94)
       .fillColor('#991b1b')
       .fill();
    doc.restore();

    // BOTTOM-RIGHT DECORATIVE WAVES
    doc.save();
    // Bottom Wave 1 - Coral
    doc.moveTo(290, H - 10)
       .bezierCurveTo(340, H - 35, 390, H - 15, W - 10, H - 42)
       .lineTo(W - 10, H - 10)
       .fillColor('#fca5a5')
       .fill();

    // Bottom Wave 2 - Crimson
    doc.moveTo(320, H - 10)
       .bezierCurveTo(360, H - 30, 400, H - 18, W - 10, H - 28)
       .lineTo(W - 10, H - 10)
       .fillColor('#dc2626')
       .fill();

    // Bottom Wave 3 - Deep burgundy accent
    doc.moveTo(360, H - 10)
       .bezierCurveTo(390, H - 22, 415, H - 15, W - 10, H - 18)
       .lineTo(W - 10, H - 10)
       .fillColor('#991b1b')
       .fill();
    doc.restore();

    // INNER CARD CONTAINER
    doc.roundedRect(22, 70, W - 44, 545, 14)
       .lineWidth(0.8)
       .strokeColor('#f1f5f9')
       .stroke();

    // TOP LEFT HEADER BRANDING
    // Vertical red accent bar
    doc.roundedRect(28, 25, 3.5, 32, 1.5).fill('#dc2626');

    // Brand Name: E-CELL in red, NIET in navy
    doc.font(fontDisplay).fontSize(19);
    doc.fillColor('#dc2626').text('E-CELL ', 38, 24, { continued: true });
    doc.fillColor('#0f172a').text('NIET');

    // Subtitle
    doc.font(fontSemiBold).fontSize(8).fillColor('#64748b')
       .text('OFFICIAL EVENT ACCESS PASS', 38, 47, { characterSpacing: 1.2 });

    // TOP RIGHT LOGO
    if (cachedLogoBuffer) {
      try {
        doc.image(cachedLogoBuffer, 362, 18, { width: 44, height: 48, fit: [44, 48] });
      } catch (e) {
        console.warn('Could not render logo in PDF, continuing with text branding');
      }
    }

    // EVENT NAME PILL BADGE
    const eventPillWidth = Math.max(76, doc.font(fontDisplay).fontSize(13.5).widthOfString(details.eventName) + 24);
    doc.roundedRect(36, 84, eventPillWidth, 26, 7).fill('#fee2e2');
    doc.font(fontDisplay).fontSize(13.5).fillColor('#991b1b')
       .text(details.eventName, 36, 89.5, { width: eventPillWidth, align: 'center' });

    // DATE & TIMING AND VENUE SECTION (2 Columns)
    const metaY = 122;

    // Left: Date & Timing
    // Calendar Icon Badge (Lucide Calendar)
    doc.circle(48, metaY + 11, 11).fill('#fee2e2');
    drawLucideIcon(doc, LUCIDE_CALENDAR, 42, metaY + 5, 12, '#dc2626', 2.2);

    doc.font(fontBold).fontSize(7.5).fillColor('#64748b')
       .text('DATE & TIMING', 66, metaY + 4, { characterSpacing: 0.5 });
    doc.font(fontBold).fontSize(10.5).fillColor('#0f172a')
       .text(formattedDate, 66, metaY + 15, { width: 155 });

    // Vertical Divider Line
    doc.moveTo(226, metaY + 3).lineTo(226, metaY + 28).lineWidth(0.8).strokeColor('#e2e8f0').stroke();

    // Right: Venue
    // Pin Icon Badge (Lucide MapPin)
    doc.circle(245, metaY + 11, 11).fill('#fee2e2');
    drawLucideIcon(doc, LUCIDE_MAP_PIN, 239, metaY + 5, 12, '#dc2626', 2.2);

    doc.font(fontBold).fontSize(7.5).fillColor('#64748b')
       .text('VENUE', 263, metaY + 4, { characterSpacing: 0.5 });
    doc.font(fontBold).fontSize(10.5).fillColor('#0f172a')
       .text(details.venue, 263, metaY + 15, { width: 140 });

    // IMPORTANT ENTRY ADVISORY CARD (Rounded alert box)
    const advY = 160;
    const advW = 368;
    const advH = 74;
    doc.roundedRect(36, advY, advW, advH, 10).fillAndStroke('#fff5f5', '#fecdd3');

    // Red Exclamation Badge (Lucide AlertCircle inner)
    doc.circle(53, advY + 17, 9.5).fill('#dc2626');
    drawLucideIcon(doc, LUCIDE_ALERT_INNER, 45, advY + 9, 16, '#ffffff', 2.6);

    // Title
    doc.font(fontBold).fontSize(8).fillColor('#dc2626')
       .text('IMPORTANT ENTRY ADVISORY | FIRST-COME, FIRST-SERVED', 70, advY + 9);

    // Description
    doc.font(fontRegular).fontSize(7.5).fillColor('#334155')
       .text('Entry and seating will be allocated on a first-come, first-served basis, subject to venue capacity.', 70, advY + 21, { width: 320 });

    // Divider inside box
    doc.moveTo(48, advY + 44).lineTo(advW + 24, advY + 44).lineWidth(0.6).strokeColor('#fecdd3').stroke();

    // Megaphone icon (Lucide Megaphone)
    drawLucideIcon(doc, LUCIDE_MEGAPHONE, 64, advY + 50, 11.5, '#dc2626', 2.2);

    doc.font(fontSemiBold).fontSize(7.8).fillColor('#0f172a')
       .text('Please report the venue at the earliest to ensure a smooth and hassle-free entry experience.', 81, advY + 51, { width: 314 });

    // PARTICIPANT SECTION (2 Columns)
    const partY = 250;

    // Left: Participant Name
    // Avatar Icon Badge (Lucide User)
    doc.circle(48, partY + 11, 11).fill('#f1f5f9');
    drawLucideIcon(doc, LUCIDE_USER, 42, partY + 5, 12, '#334155', 2.2);

    doc.font(fontBold).fontSize(7.5).fillColor('#64748b')
       .text('PARTICIPANT NAME', 66, partY + 4, { characterSpacing: 0.5 });
    doc.font(fontDisplay).fontSize(12.5).fillColor('#0f172a')
       .text(details.participantName, 66, partY + 15, { width: 155 });

    // Email & College Subline (Lucide Mail)
    const subline = [details.email, details.college].filter(Boolean).join(' • ');
    drawLucideIcon(doc, LUCIDE_MAIL, 42.5, partY + 33, 10.5, '#475569', 2.1);

    doc.font(fontRegular).fontSize(7.5).fillColor('#475569')
       .text(subline, 57, partY + 34, { width: 165 });

    // Vertical Divider
    doc.moveTo(226, partY + 3).lineTo(226, partY + 28).lineWidth(0.8).strokeColor('#e2e8f0').stroke();

    // Right: Registration ID
    // ID Card Badge (Lucide IdCard)
    doc.circle(245, partY + 11, 11).fill('#f1f5f9');
    drawLucideIcon(doc, LUCIDE_ID_CARD, 238.75, partY + 4.75, 12.5, '#334155', 2.1);

    doc.font(fontBold).fontSize(7.5).fillColor('#64748b')
       .text('REGISTRATION ID', 263, partY + 4, { characterSpacing: 0.5 });
    doc.font(fontDisplay).fontSize(14).fillColor('#dc2626')
       .text(details.registrationId, 263, partY + 14, { width: 140 });

    // QR CODE BOX (Rounded container with subtle border & shadow)
    const qrBoxY = 305;
    const qrBoxSize = 195;
    const qrBoxX = (W - qrBoxSize) / 2;

    doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 14)
       .lineWidth(1)
       .strokeColor('#e2e8f0')
       .fillAndStroke('#ffffff', '#e2e8f0');

    // Embed sharp QR code inside
    const qrImgSize = 165;
    const qrImgX = (W - qrImgSize) / 2;
    const qrImgY = qrBoxY + (qrBoxSize - qrImgSize) / 2;
    doc.image(qrBuffer, qrImgX, qrImgY, { width: qrImgSize, height: qrImgSize });

    // CRYPTOGRAPHIC VERIFICATION FOOTER
    const footY = 514;

    // Thin horizontal divider line with notch
    doc.moveTo(36, footY).lineTo(W - 36, footY).lineWidth(0.8).strokeColor('#e2e8f0').stroke();

    // Red ShieldCheck badge at center (with white backdrop gap on divider line)
    const shX = W / 2;
    const shY = footY;
    doc.circle(shX, shY, 10).fill('#ffffff');
    drawLucideIcon(doc, LUCIDE_SHIELD_CHECK, shX - 7, shY - 7, 14, '#dc2626', 2.2);

    // Title
    doc.font(fontBold).fontSize(8.5).fillColor('#0f172a')
       .text('CRYPTOGRAPHICALLY SIGNED GATE PASS', 36, footY + 12, { align: 'center', width: W - 72, characterSpacing: 0.8 });

    // Security Pill Callout
    const pillY = footY + 30;
    const pillW = 368;
    const pillH = 20;
    const pillX = (W - pillW) / 2;

    doc.roundedRect(pillX, pillY, pillW, pillH, 10).fill('#fee2e2');

    // Lucide Info Icon
    drawLucideIcon(doc, LUCIDE_INFO, pillX + 10.5, pillY + 4.5, 11, '#dc2626', 2.2);

    doc.font(fontBold).fontSize(7.2).fillColor('#dc2626')
       .text('Single entry authorized pass. Third party scanner inspection will not reveal attendee data.', pillX + 26, pillY + 5.5, { width: pillW - 32, align: 'center' });

    doc.end();
  });
}
