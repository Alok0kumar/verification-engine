"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateTicketToken = generateTicketToken;
exports.hashTicketToken = hashTicketToken;
const node_crypto_1 = __importDefault(require("node:crypto"));
/**
 * Generates an unguessable 32-byte cryptographically secure random token (base64url format).
 * Never store this raw token directly in database.
 */
function generateTicketToken() {
    return node_crypto_1.default.randomBytes(32).toString('base64url');
}
/**
 * Generates a SHA-256 hash (hex format) of the raw ticket token.
 * This hash is safe to store in the database for indexing and comparison.
 */
function hashTicketToken(token) {
    return node_crypto_1.default.createHash('sha256').update(token.trim()).digest('hex');
}
