import { type AuthUserPayload } from '../common/decorators';
import { BrandingService } from './branding.service';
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
        childIdsByItem?: Record<string, string[]>;
    } | null;
    sidebarNavLayout?: Record<string, unknown> | null;
}
declare class UploadLogoDto {
    variant: 'light' | 'dark' | 'favicon';
}
export declare class BrandingController {
    private readonly branding;
    constructor(branding: BrandingService);
    getPublic(slug: string): Promise<{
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
    getPublicPlatform(): Promise<{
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
    getMine(user: AuthUserPayload): Promise<{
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
    update(user: AuthUserPayload, body: UpdateBrandingDto): Promise<{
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
    uploadLogo(user: AuthUserPayload, body: UploadLogoDto, file: {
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
//# sourceMappingURL=branding.controller.d.ts.map