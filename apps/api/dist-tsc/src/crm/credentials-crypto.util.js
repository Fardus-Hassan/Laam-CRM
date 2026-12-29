"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.encryptSecret = encryptSecret;
exports.decryptSecret = decryptSecret;
const crypto_1 = require("crypto");
const PREFIX = 'v1';
function encryptionKey() {
    const raw = process.env['CREDENTIALS_ENCRYPTION_KEY']?.trim() ||
        process.env['JWT_SECRET']?.trim() ||
        'laam-dev-credentials-key';
    return (0, crypto_1.scryptSync)(raw, 'laam-courier-creds', 32);
}
/** Encrypt UTF-8 JSON/text for DB storage (AES-256-GCM). */
function encryptSecret(plain) {
    const iv = (0, crypto_1.randomBytes)(12);
    const cipher = (0, crypto_1.createCipheriv)('aes-256-gcm', encryptionKey(), iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${PREFIX}.${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}
function decryptSecret(payload) {
    const [version, ivB64, tagB64, dataB64] = payload.split('.');
    if (version !== PREFIX || !ivB64 || !tagB64 || !dataB64) {
        throw new Error('Invalid encrypted credentials payload');
    }
    const decipher = (0, crypto_1.createDecipheriv)('aes-256-gcm', encryptionKey(), Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    return Buffer.concat([
        decipher.update(Buffer.from(dataB64, 'base64url')),
        decipher.final(),
    ]).toString('utf8');
}
