import crypto from 'node:crypto';

const SECRET_KEY = process.env.TICKET_SECRET || 'ecell-niet-qr-crypto-secret-key-2026';

/**
 * Generates an unguessable cryptographically signed token for an event pass.
 * If eventId and registrationId are provided, creates a deterministic HMAC-SHA256 signature
 * so the raw token can be accurately verified across all server states.
 */
export function generateTicketToken(eventId?: string, registrationId?: string): string {
  if (eventId && registrationId) {
    const rawSig = crypto
      .createHmac('sha256', SECRET_KEY)
      .update(`ECN_PASS:${eventId.trim()}:${registrationId.trim().toUpperCase()}`)
      .digest('base64url');
    return `ECN1_${rawSig}`;
  }
  return `ECN1_${crypto.randomBytes(32).toString('base64url')}`;
}

/**
 * Generates a SHA-256 hash (hex format) of the raw ticket token.
 * This hash is safe to store in the database for indexing and comparison.
 */
export function hashTicketToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}
