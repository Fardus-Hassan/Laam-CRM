"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatActorLabel = formatActorLabel;
exports.actorFromUser = actorFromUser;
/** Display label: `Name (email)` — email-only or System when name missing. */
function formatActorLabel(name, email) {
    const trimmedName = name?.trim();
    const trimmedEmail = email?.trim();
    if (trimmedName && trimmedEmail) {
        return `${trimmedName} (${trimmedEmail})`;
    }
    if (trimmedEmail)
        return trimmedEmail;
    if (trimmedName)
        return trimmedName;
    return 'System';
}
function actorFromUser(user) {
    return {
        userId: user.userId,
        name: formatActorLabel(user.name, user.email),
    };
}
