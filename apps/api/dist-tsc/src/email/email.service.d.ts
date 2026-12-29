import type { OtpPurpose } from '../auth/otp.types';
export type EmailSendResult = {
    sent: boolean;
    error?: string;
};
export declare class EmailService {
    private readonly logger;
    private transporter;
    private getTransporter;
    private get fromAddress();
    sendOtpEmail(to: string, code: string, purpose: OtpPurpose): Promise<EmailSendResult>;
    sendTenantInviteEmail(input: {
        to: string;
        ownerName: string;
        companyName: string;
        loginUrl: string;
        email: string;
        tempPassword: string;
        roleLabel?: string;
    }): Promise<EmailSendResult>;
    private sendMail;
}
//# sourceMappingURL=email.service.d.ts.map