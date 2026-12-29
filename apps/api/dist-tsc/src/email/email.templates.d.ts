import type { OtpPurpose } from '../auth/otp.types';
export declare function buildOtpEmail(purpose: OtpPurpose, code: string, recipientEmail: string): {
    subject: string;
    html: string;
    text: string;
};
export declare function buildTenantInviteEmail(input: {
    ownerName: string;
    companyName: string;
    loginUrl: string;
    email: string;
    tempPassword: string;
    roleLabel?: string;
}): {
    subject: string;
    html: string;
    text: string;
};
//# sourceMappingURL=email.templates.d.ts.map