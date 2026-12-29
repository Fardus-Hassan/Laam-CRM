"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripEnvQuotes = stripEnvQuotes;
/** Strip optional surrounding quotes from .env values. */
function stripEnvQuotes(value) {
    if (!value) {
        return value;
    }
    const trimmed = value.trim();
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1);
    }
    return trimmed;
}
