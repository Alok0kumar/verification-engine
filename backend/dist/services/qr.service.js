"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateQRCodeBuffer = generateQRCodeBuffer;
exports.generateQRCodeDataUrl = generateQRCodeDataUrl;
const qrcode_1 = __importDefault(require("qrcode"));
/**
 * Generates a PNG buffer containing the QR code.
 * Payload is strictly an opaque token or ticket URL.
 */
async function generateQRCodeBuffer(payload) {
    return qrcode_1.default.toBuffer(payload, {
        errorCorrectionLevel: 'H',
        type: 'png',
        margin: 2,
        width: 320,
        color: {
            dark: '#000000',
            light: '#ffffff'
        }
    });
}
/**
 * Generates a base64 Data URL for frontend display or preview.
 */
async function generateQRCodeDataUrl(payload) {
    return qrcode_1.default.toDataURL(payload, {
        errorCorrectionLevel: 'H',
        margin: 2,
        width: 320,
        color: {
            dark: '#0a0a0f',
            light: '#ffffff'
        }
    });
}
