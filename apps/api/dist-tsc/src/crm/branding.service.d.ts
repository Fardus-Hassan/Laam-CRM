import type { BrandColors, OrganizationBranding, PublicTenantBrand, UpdateOrganizationBranding } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
import { ObjectStorageService } from './object-storage.service';
export declare const DEFAULT_BRAND_COLORS: BrandColors;
type UploadedLogo = {
    buffer: Buffer;
    mimetype: string;
    size: number;
    originalname: string;
};
export declare class BrandingService {
    private readonly prisma;
    private readonly notifications;
    private readonly storage;
    constructor(prisma: PrismaService, notifications: NotificationsService, storage: ObjectStorageService);
    resolvePublicBrand(input: {
        name: string;
        slug: string;
        branding: unknown;
    }): PublicTenantBrand;
    getPublicBySlug(slug: string): Promise<PublicTenantBrand>;
    getForOrganization(organizationId: string): Promise<PublicTenantBrand>;
    getPlatformBrand(): Promise<PublicTenantBrand>;
    getPlatformOrganizationId(): Promise<string>;
    updateBranding(organizationId: string, patch: UpdateOrganizationBranding): Promise<PublicTenantBrand>;
    uploadLogo(organizationId: string, variant: 'light' | 'dark' | 'favicon', file: UploadedLogo): Promise<PublicTenantBrand>;
    brandingForSession(branding: unknown): OrganizationBranding | undefined;
}
export {};
//# sourceMappingURL=branding.service.d.ts.map