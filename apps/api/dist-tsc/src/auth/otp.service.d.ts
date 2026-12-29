import { type OtpInboxItem } from '@laam/types';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { NotificationsService } from '../crm/notifications.service';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import type { OtpDelivery, OtpPurpose } from './otp.types';
export type OtpChallengeResult = {
    challengeId: string;
    code: string;
    expiresAt: Date;
    resendAfter: Date;
    delivery: OtpDelivery;
};
export declare class OtpService {
    private readonly prisma;
    private readonly email;
    private readonly notifications;
    private readonly permissionResolver;
    private readonly logger;
    constructor(prisma: PrismaService, email: EmailService, notifications: NotificationsService, permissionResolver: PermissionResolverService);
    private generateCode;
    createChallenge(input: {
        purpose: OtpPurpose;
        email: string;
        userId?: string;
        organizationId?: string | null;
        delivery: OtpDelivery;
    }): Promise<OtpChallengeResult>;
    resend(challengeId: string): Promise<OtpChallengeResult>;
    verify(input: {
        email: string;
        purpose: OtpPurpose;
        code: string;
    }): Promise<{
        challengeId: string;
        userId: string | null;
        organizationId: string | null;
    }>;
    listAdminInbox(organizationId: string): Promise<OtpInboxItem[]>;
    private deliverOtp;
    /** Live bell for Staff OTP inbox holders — code stays in the inbox only. */
    private notifyOrgAdminsOfInboxOtp;
}
//# sourceMappingURL=otp.service.d.ts.map