import crypto from 'node:crypto';

/**
 * Generates an unguessable 32-byte cryptographically secure random token (base64url format).
 * Never store this raw token directly in database.
 */
export function generateTicketToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Generates a SHA-256 hash (hex format) of the raw ticket token.
 * This hash is safe to store in the database for indexing and comparison.
 */
export function hashTicketToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}
