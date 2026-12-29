import { type AuthUserPayload } from '../common/decorators';
import { OrgSettingsService } from './org-settings.service';
declare class UpdateOrgProfileDto {
    name?: string;
    slug?: string;
    email?: string;
    phone?: string;
    address?: string;
    district?: string;
    website?: string;
    timezone?: string;
    currency?: string;
    orderPrefix?: string;
    defaultCourier?: string;
}
export declare class OrgSettingsController {
    private readonly settings;
    constructor(settings: OrgSettingsService);
    getSetupGaps(user: AuthUserPayload): Promise<{
        checked: number;
        gapCount: number;
        items: {
            id: string;
            title: string;
            detail: string;
            href: string;
        }[];
    }>;
    getSettings(user: AuthUserPayload): Promise<{
        profile: {
            name: string;
            slug: string;
            email: string;
            phone: string;
            address: string;
            district: string;
            timezone: string;
            currency: string;
            orderPrefix: string;
            defaultCourier: string;
            logoUrl?: string | undefined;
            website?: string | undefined;
        };
        integrations: {
            id: string;
            provider: "smtp" | "bkash" | "nagad" | "facebook" | "pathao" | "steadfast" | "redx" | "carrybee" | "woocommerce";
            label: string;
            status: "error" | "pending" | "connected" | "disconnected";
            lastSyncAt?: string | undefined;
            errorMessage?: string | undefined;
            config?: Record<string, string> | undefined;
        }[];
    }>;
    updateProfile(user: AuthUserPayload, body: UpdateOrgProfileDto): Promise<{
        name: string;
        slug: string;
        email: string;
        phone: string;
        address: string;
        district: string;
        timezone: string;
        currency: string;
        orderPrefix: string;
        defaultCourier: string;
        logoUrl?: string | undefined;
        website?: string | undefined;
    }>;
    updateIntegration(): void;
    disconnectIntegration(_provider: string): void;
}
export {};
//# sourceMappingURL=org-settings.controller.d.ts.map