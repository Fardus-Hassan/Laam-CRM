"use strict";
var EmailService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const nodemailer_1 = tslib_1.__importDefault(require("nodemailer"));
const tenant_util_1 = require("../common/tenant.util");
const email_templates_1 = require("./email.templates");
const email_util_1 = require("./email.util");
let EmailService = EmailService_1 = class EmailService {
    constructor() {
        this.logger = new common_1.Logger(EmailService_1.name);
        this.transporter = null;
    }
    getTransporter() {
        if (this.transporter) {
            return this.transporter;
        }
        const host = (0, email_util_1.stripEnvQuotes)(process.env['SMTP_HOST']);
        const port = Number((0, email_util_1.stripEnvQuotes)(process.env['SMTP_PORT']) ?? 587);
        const user = (0, email_util_1.stripEnvQuotes)(process.env['SMTP_USER']);
        const pass = (0, email_util_1.stripEnvQuotes)(process.env['SMTP_PASS']);
        if (!host || !user || !pass) {
            throw new Error('SMTP_HOST, SMTP_USER, and SMTP_PASS are required when EMAIL_MODE=smtp');
        }
        this.transporter = nodemailer_1.default.createTransport({
            host,
            port,
            secure: port === 465,
            auth: { user, pass },
        });
        return this.transporter;
    }
    get fromAddress() {
        return (0, email_util_1.stripEnvQuotes)(process.env['MAIL_FROM']) ?? 'Laam CRM <noreply@laamcrm.com>';
    }
    async sendOtpEmail(to, code, purpose) {
        const { subject, html, text } = (0, email_templates_1.buildOtpEmail)(purpose, code, to);
        if ((0, tenant_util_1.isEmailMockMode)()) {
            this.logger.warn(`[Laam OTP] ${purpose} for ${to}: ${code} (expires in 5 min)`);
            return { sent: true };
        }
        if (!(0, tenant_util_1.isEmailSmtpMode)()) {
            this.logger.warn(`[Email skipped] EMAIL_MODE is not smtp — ${purpose} for ${to}`);
            return { sent: false, error: 'EMAIL_MODE is not smtp' };
        }
        const result = await this.sendMail({ to, subject, html, text });
        if (result.sent) {
            this.logger.log(`OTP email sent (${purpose}) → ${to}`);
        }
        return result;
    }
    async sendTenantInviteEmail(input) {
        const { subject, html, text } = (0, email_templates_1.buildTenantInviteEmail)({
            ownerName: input.ownerName,
            companyName: input.companyName,
            loginUrl: input.loginUrl,
            email: input.email,
            tempPassword: input.tempPassword,
            roleLabel: input.roleLabel,
        });
        if ((0, tenant_util_1.isEmailMockMode)()) {
            this.logger.warn(`[Tenant invite] ${input.companyName} → ${input.to}\n  URL: ${input.loginUrl}\n  Temp password: ${input.tempPassword}`);
            return { sent: true };
        }
        if (!(0, tenant_util_1.isEmailSmtpMode)()) {
            this.logger.warn(`[Email skipped] tenant invite for ${input.to}`);
            return { sent: false, error: 'EMAIL_MODE is not smtp' };
        }
        const result = await this.sendMail({ to: input.to, subject, html, text });
        if (result.sent) {
            this.logger.log(`Tenant invite email sent → ${input.to} (${input.companyName})`);
        }
        return result;
    }
    async sendMail(message) {
        try {
            await this.getTransporter().sendMail({
                from: this.fromAddress,
                to: message.to,
                subject: message.subject,
                html: message.html,
                text: message.text,
            });
            return { sent: true };
        }
        catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            this.logger.error(`Failed to send email to ${message.to}: ${detail}`);
            return { sent: false, error: detail };
        }
    }
};
exports.EmailService = EmailService;
exports.EmailService = EmailService = EmailService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)()
], EmailService);
