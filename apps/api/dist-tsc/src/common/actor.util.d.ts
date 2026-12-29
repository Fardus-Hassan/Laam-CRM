import type { AuthUserPayload } from './decorators';
export type ActorLabel = {
    userId?: string;
    name?: string;
};
/** Display label: `Name (email)` — email-only or System when name missing. */
export declare function formatActorLabel(name?: string | null, email?: string | null): string;
export declare function actorFromUser(user: AuthUserPayload): ActorLabel;
//# sourceMappingURL=actor.util.d.ts.map