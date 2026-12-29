import { MessageEvent } from '@nestjs/common';
import type { Observable } from 'rxjs';
import type { CreateGlobalAlertPayload, RunGlobalAlertTemplatePayload, SaveGlobalAlertTemplatePayload } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { GlobalAlertsService } from './global-alerts.service';
import { ObjectStorageService } from './object-storage.service';
export declare class GlobalAlertsController {
    private readonly alerts;
    private readonly storage;
    constructor(alerts: GlobalAlertsService, storage: ObjectStorageService);
    active(user: AuthUserPayload): Promise<{
        id: string;
        kind: "alert" | "notice";
        title: string;
        bodyHtml: string;
        dismissMode: "self" | "locked" | "publisher";
        endsAt: string | null;
        createdAt: string;
        createdByName: string;
        attachments: {
            url: string;
            name: string;
            kind: "file" | "image";
        }[];
        canEndForEveryone: boolean;
    } | null>;
    stream(user: AuthUserPayload): Observable<MessageEvent>;
    audience(user: AuthUserPayload): Promise<{
        teams: {
            id: string;
            name: string;
            email?: string | undefined;
        }[];
        roles: {
            id: string;
            name: string;
            email?: string | undefined;
        }[];
        systemRoles: {
            id: string;
            name: string;
            email?: string | undefined;
        }[];
        members: {
            id: string;
            name: string;
            email?: string | undefined;
        }[];
    }>;
    open(user: AuthUserPayload): Promise<{
        id: string;
        kind: "alert" | "notice";
        title: string;
        dismissMode: "self" | "locked" | "publisher";
        endsAt: string | null;
        createdAt: string;
        createdByName: string;
        audienceLabel: string;
    }[]>;
    templates(user: AuthUserPayload): Promise<{
        id: string;
        name: string;
        kind: "alert" | "notice";
        title: string;
        bodyHtml: string;
        dismissMode: "self" | "locked" | "publisher";
        attachments: {
            url: string;
            name: string;
            kind: "file" | "image";
        }[];
        audience: {
            everyone: boolean;
            teamIds: string[];
            roleIds: string[];
            systemRoles: ("super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer")[];
            userIds: string[];
        };
        audienceLabel: string;
        createdAt: string;
    }[]>;
    saveTemplate(user: AuthUserPayload, body: SaveGlobalAlertTemplatePayload): Promise<{
        id: string;
        name: string;
        kind: "alert" | "notice";
        title: string;
        bodyHtml: string;
        dismissMode: "self" | "locked" | "publisher";
        attachments: {
            url: string;
            name: string;
            kind: "file" | "image";
        }[];
        audience: {
            everyone: boolean;
            teamIds: string[];
            roleIds: string[];
            systemRoles: ("super_admin" | "org_admin" | "ceo" | "team_leader" | "sales_manager" | "sales_rep" | "marketing_head" | "support_agent" | "finance" | "viewer")[];
            userIds: string[];
        };
        audienceLabel: string;
        createdAt: string;
    }>;
    deleteTemplate(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    runTemplate(user: AuthUserPayload, id: string, body: RunGlobalAlertTemplatePayload): Promise<{
        id: string;
        kind: "alert" | "notice";
        title: string;
        bodyHtml: string;
        dismissMode: "self" | "locked" | "publisher";
        endsAt: string | null;
        createdAt: string;
        createdByName: string;
        attachments: {
            url: string;
            name: string;
            kind: "file" | "image";
        }[];
        canEndForEveryone: boolean;
    }>;
    create(user: AuthUserPayload, body: CreateGlobalAlertPayload): Promise<{
        id: string;
        kind: "alert" | "notice";
        title: string;
        bodyHtml: string;
        dismissMode: "self" | "locked" | "publisher";
        endsAt: string | null;
        createdAt: string;
        createdByName: string;
        attachments: {
            url: string;
            name: string;
            kind: "file" | "image";
        }[];
        canEndForEveryone: boolean;
    }>;
    upload(user: AuthUserPayload, file: Express.Multer.File): Promise<{
        key: string;
        url: string;
        name: string;
    }>;
    dismiss(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    end(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
}
//# sourceMappingURL=global-alerts.controller.d.ts.map