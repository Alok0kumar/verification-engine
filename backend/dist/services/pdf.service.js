"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateTicketPdf = generateTicketPdf;
const pdfkit_1 = __importDefault(require("pdfkit"));
const qr_service_js_1 = require("./qr.service.js");
/**
 * Generates an official, beautifully designed E-CELL NIET PDF Ticket with Red/Black branding.
 */
async function generateTicketPdf(details) {
    const qrBuffer = await (0, qr_service_js_1.generateQRCodeBuffer)(details.token);
    return new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({
            size: [420, 620], // Portrait ticket badge aspect ratio
            margins: { top: 20, bottom: 20, left: 24, right: 24 },
            info: {
                Title: `${details.eventName} - Ticket - ${details.registrationId}`,
                Author: 'E-Cell NIET',
                Subject: 'Event Entry Ticket',
            }
        });
        const buffers = [];
        doc.on('data', (chunk) => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', (err) => reject(err));
        // Outer Background - Deep Obsidian Black
        doc.rect(0, 0, 420, 620).fill('#08080c');
        // Header Crimson Gradient Banner
        doc.rect(0, 0, 420, 85).fill('#ff1f3d');
        // Top E-CELL NIET Brand Text
        doc.fillColor('#ffffff')
            .fontSize(16)
            .font('Helvetica-Bold')
            .text('NIET E-CELL', 24, 25, { characterSpacing: 1.5 });
        doc.fillColor('#ffe4e6')
            .fontSize(10)
            .font('Helvetica')
            .text('OFFICIAL EVENT ACCESS PASS', 24, 48, { characterSpacing: 1 });
        // Inner Card Container with dark surface
        doc.roundedRect(20, 105, 380, 485, 12)
            .fillAndStroke('#101016', '#22222e');
        // Event Title
        doc.fillColor('#ffffff')
            .fontSize(18)
            .font('Helvetica-Bold')
            .text(details.eventName, 36, 125, { width: 348, align: 'left' });
        // Date & Venue Details
        doc.fillColor('#ff1f3d')
            .fontSize(9)
            .font('Helvetica-Bold')
            .text('DATE & TIME', 36, 175);
        doc.fillColor('#e2e8f0')
            .fontSize(11)
            .font('Helvetica')
            .text(details.eventDate, 36, 188);
        doc.fillColor('#ff1f3d')
            .fontSize(9)
            .font('Helvetica-Bold')
            .text('VENUE', 220, 175);
        doc.fillColor('#e2e8f0')
            .fontSize(11)
            .font('Helvetica')
            .text(details.venue, 220, 188, { width: 160 });
        // Divider Line
        doc.strokeColor('#262633')
            .lineWidth(1)
            .moveTo(36, 225)
            .lineTo(384, 225)
            .stroke();
        // Attendee Section
        doc.fillColor('#a1a1aa')
            .fontSize(8)
            .font('Helvetica-Bold')
            .text('PARTICIPANT NAME', 36, 240);
        doc.fillColor('#ffffff')
            .fontSize(14)
            .font('Helvetica-Bold')
            .text(details.participantName, 36, 253);
        doc.fillColor('#a1a1aa')
            .fontSize(8)
            .font('Helvetica-Bold')
            .text('REGISTRATION ID', 220, 240);
        doc.fillColor('#ff1f3d')
            .fontSize(12)
            .font('Helvetica-Bold')
            .text(details.registrationId, 220, 253);
        if (details.college) {
            doc.fillColor('#94a3b8')
                .fontSize(9)
                .font('Helvetica')
                .text(details.college, 36, 275);
        }
        // QR Code Frame
        const qrX = 130;
        const qrY = 310;
        const qrSize = 160;
        // White rounded backing for optimal contrast and instant scanning
        doc.roundedRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 8)
            .fill('#ffffff');
        doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });
        // Scan Notice
        doc.fillColor('#94a3b8')
            .fontSize(9)
            .font('Helvetica-Bold')
            .text('SCAN FOR GATE VERIFICATION', 36, 500, { align: 'center', width: 348, characterSpacing: 0.5 });
        doc.fillColor('#64748b')
            .fontSize(8)
            .font('Helvetica')
            .text('Please present this pass on your phone screen or printed copy at entry.', 36, 518, { align: 'center', width: 348 });
        // Security Footer
        doc.fillColor('#ff1f3d')
            .fontSize(8)
            .font('Helvetica')
            .text('Single-entry authorized pass. Duplicate scans will be rejected at the gate.', 36, 545, { align: 'center', width: 348 });
        doc.end();
    });
}
