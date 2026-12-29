import { MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';
import type { CreateGlobalAlertPayload, GlobalAlert, GlobalAlertAudienceOptions, GlobalAlertLive, GlobalAlertTemplate, SaveGlobalAlertTemplatePayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export declare class GlobalAlertsService {
    private readonly prisma;
    private readonly alertBus;
    constructor(prisma: PrismaService);
    /** Live modal updates for everyone signed in. Same style as the notification bell. */
    watchActive(organizationId: string, userId: string): Observable<MessageEvent>;
    activeForUser(organizationId: string, userId: string): Promise<GlobalAlert | null>;
    audienceOptions(organizationId: string): Promise<GlobalAlertAudienceOptions>;
    listOpen(organizationId: string): Promise<GlobalAlertLive[]>;
    listTemplates(organizationId: string): Promise<GlobalAlertTemplate[]>;
    saveTemplate(organizationId: string, userId: string, input: SaveGlobalAlertTemplatePayload): Promise<GlobalAlertTemplate>;
    deleteTemplate(organizationId: string, templateId: string): Promise<void>;
    runTemplate(organizationId: string, userId: string, templateId: string, durationMinutes: number): Promise<GlobalAlert>;
    create(organizationId: string, userId: string, input: CreateGlobalAlertPayload): Promise<GlobalAlert>;
    dismiss(organizationId: string, userId: string, alertId: string): Promise<void>;
    endForEveryone(organizationId: string, alertId: string): Promise<void>;
    private publishAlert;
    private labelAudiences;
    private toTemplate;
    private resolveAudience;
    private requireOpen;
    private toDto;
}
//# sourceMappingURL=global-alerts.service.d.ts.map