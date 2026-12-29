import { type AuthUserPayload } from '../common/decorators';
import { BrandingService } from '../crm/branding.service';
import { PlatformService } from './platform.service';
declare class UpdateBrandingDto {
    colors?: Record<string, string>;
    logos?: {
        light?: string;
        dark?: string;
        favicon?: string;
    };
    sidebarNavOrder?: {
        groupIds: string[];
        itemIdsByGroup: Record<string, string[]>;
    } | null;
}
declare class UploadLogoDto {
    variant: 'light' | 'dark' | 'favicon';
}
export declare class PlatformBrandingController {
    private readonly platform;
    private readonly branding;
    constructor(platform: PlatformService, branding: BrandingService);
    getPlatformBrand(user: AuthUserPayload): Promise<{
        name: string;
        slug: string;
        colors: {
            primary: string;
            primaryDark: string;
            accent: string;
            sidebarBgLight: string;
            sidebarBgDark: string;
            sidebarActiveBg: string;
            sidebarActiveFg: string;
            sidebarFg: string;
            surfaceLight: string;
            surfaceDark: string;
        };
        logos: {
            light?: string | undefined;
            dark?: string | undefined;
            favicon?: string | undefined;
        };
        sidebarNavOrder?: {
            groupIds: string[];
            itemIdsByGroup: Record<string, string[]>;
            childIdsByItem?: Record<string, string[]> | undefined;
        } | undefined;
        sidebarNavLayout?: {
            version: 1;
            sections: {
                id: string;
                label: string;
            }[];
            folders: {
                id: string;
                sectionId: string;
                label: string;
                iconFromId?: string | undefined;
            }[];
            childrenByFolderId: Record<string, string[]>;
            hiddenIds: string[];
            seededIds?: string[] | undefined;
        } | undefined;
    }>;
    updatePlatformBrand(user: AuthUserPayload, body: UpdateBrandingDto): Promise<{
        name: string;
        slug: string;
        colors: {
            primary: string;
            primaryDark: string;
            accent: string;
            sidebarBgLight: string;
            sidebarBgDark: string;
            sidebarActiveBg: string;
            sidebarActiveFg: string;
            sidebarFg: string;
            surfaceLight: string;
            surfaceDark: string;
        };
        logos: {
            light?: string | undefined;
            dark?: string | undefined;
            favicon?: string | undefined;
        };
        sidebarNavOrder?: {
            groupIds: string[];
            itemIdsByGroup: Record<string, string[]>;
            childIdsByItem?: Record<string, string[]> | undefined;
        } | undefined;
        sidebarNavLayout?: {
            version: 1;
            sections: {
                id: string;
                label: string;
            }[];
            folders: {
                id: string;
                sectionId: string;
                label: string;
                iconFromId?: string | undefined;
            }[];
            childrenByFolderId: Record<string, string[]>;
            hiddenIds: string[];
            seededIds?: string[] | undefined;
        } | undefined;
    }>;
    uploadPlatformLogo(user: AuthUserPayload, body: UploadLogoDto, file: {
        buffer: Buffer;
        mimetype: string;
        size: number;
        originalname: string;
    }): Promise<{
        name: string;
        slug: string;
        colors: {
            primary: string;
            primaryDark: string;
            accent: string;
            sidebarBgLight: string;
            sidebarBgDark: string;
            sidebarActiveBg: string;
            sidebarActiveFg: string;
            sidebarFg: string;
            surfaceLight: string;
            surfaceDark: string;
        };
        logos: {
            light?: string | undefined;
            dark?: string | undefined;
            favicon?: string | undefined;
        };
        sidebarNavOrder?: {
            groupIds: string[];
            itemIdsByGroup: Record<string, string[]>;
            childIdsByItem?: Record<string, string[]> | undefined;
        } | undefined;
        sidebarNavLayout?: {
            version: 1;
            sections: {
                id: string;
                label: string;
            }[];
            folders: {
                id: string;
                sectionId: string;
                label: string;
                iconFromId?: string | undefined;
            }[];
            childrenByFolderId: Record<string, string[]>;
            hiddenIds: string[];
            seededIds?: string[] | undefined;
        } | undefined;
    }>;
    getTenantBrand(user: AuthUserPayload, id: string): Promise<{
        name: string;
        slug: string;
        colors: {
            primary: string;
            primaryDark: string;
            accent: string;
            sidebarBgLight: string;
            sidebarBgDark: string;
            sidebarActiveBg: string;
            sidebarActiveFg: string;
            sidebarFg: string;
            surfaceLight: string;
            surfaceDark: string;
        };
        logos: {
            light?: string | undefined;
            dark?: string | undefined;
            favicon?: string | undefined;
        };
        sidebarNavOrder?: {
            groupIds: string[];
            itemIdsByGroup: Record<string, string[]>;
            childIdsByItem?: Record<string, string[]> | undefined;
        } | undefined;
        sidebarNavLayout?: {
            version: 1;
            sections: {
                id: string;
                label: string;
            }[];
            folders: {
                id: string;
                sectionId: string;
                label: string;
                iconFromId?: string | undefined;
            }[];
            childrenByFolderId: Record<string, string[]>;
            hiddenIds: string[];
            seededIds?: string[] | undefined;
        } | undefined;
    }>;
    updateTenantBrand(user: AuthUserPayload, id: string, body: UpdateBrandingDto): Promise<{
        name: string;
        slug: string;
        colors: {
            primary: string;
            primaryDark: string;
            accent: string;
            sidebarBgLight: string;
            sidebarBgDark: string;
            sidebarActiveBg: string;
            sidebarActiveFg: string;
            sidebarFg: string;
            surfaceLight: string;
            surfaceDark: string;
        };
        logos: {
            light?: string | undefined;
            dark?: string | undefined;
            favicon?: string | undefined;
        };
        sidebarNavOrder?: {
            groupIds: string[];
            itemIdsByGroup: Record<string, string[]>;
            childIdsByItem?: Record<string, string[]> | undefined;
        } | undefined;
        sidebarNavLayout?: {
            version: 1;
            sections: {
                id: string;
                label: string;
            }[];
            folders: {
                id: string;
                sectionId: string;
                label: string;
                iconFromId?: string | undefined;
            }[];
            childrenByFolderId: Record<string, string[]>;
            hiddenIds: string[];
            seededIds?: string[] | undefined;
        } | undefined;
    }>;
    uploadTenantLogo(user: AuthUserPayload, id: string, body: UploadLogoDto, file: {
        buffer: Buffer;
        mimetype: string;
        size: number;
        originalname: string;
    }): Promise<{
        name: string;
        slug: string;
        colors: {
            primary: string;
            primaryDark: string;
            accent: string;
            sidebarBgLight: string;
            sidebarBgDark: string;
            sidebarActiveBg: string;
            sidebarActiveFg: string;
            sidebarFg: string;
            surfaceLight: string;
            surfaceDark: string;
        };
        logos: {
            light?: string | undefined;
            dark?: string | undefined;
            favicon?: string | undefined;
        };
        sidebarNavOrder?: {
            groupIds: string[];
            itemIdsByGroup: Record<string, string[]>;
            childIdsByItem?: Record<string, string[]> | undefined;
        } | undefined;
        sidebarNavLayout?: {
            version: 1;
            sections: {
                id: string;
                label: string;
            }[];
            folders: {
                id: string;
                sectionId: string;
                label: string;
                iconFromId?: string | undefined;
            }[];
            childrenByFolderId: Record<string, string[]>;
            hiddenIds: string[];
            seededIds?: string[] | undefined;
        } | undefined;
    }>;
}
export {};
//# sourceMappingURL=platform-branding.controller.d.ts.map