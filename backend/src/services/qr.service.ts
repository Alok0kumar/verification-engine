import QRCode from 'qrcode';

export interface GenerateQROptions {
  token: string;
  baseUrl?: string;
}

/**
 * Generates a PNG buffer containing the QR code.
 * Payload is strictly an opaque token or ticket URL.
 */
export async function generateQRCodeBuffer(payload: string): Promise<Buffer> {
  return QRCode.toBuffer(payload, {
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
export async function generateQRCodeDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 320,
    color: {
      dark: '#0a0a0f',
      light: '#ffffff'
    }
  });
}
