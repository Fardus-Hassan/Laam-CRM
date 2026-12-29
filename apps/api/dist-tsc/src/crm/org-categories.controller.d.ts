import type { OrgCategoryKind } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { InventoryCatalogService } from './inventory-catalog.service';
declare class UpsertCategoryDto {
    id?: string;
    kind: OrgCategoryKind;
    label: string;
    slug?: string;
    description?: string;
    sortOrder?: number;
    isActive?: boolean;
    isSystem?: boolean;
}
declare class SetActiveDto {
    isActive: boolean;
}
export declare class OrgCategoriesController {
    private readonly catalog;
    private readonly permissions;
    constructor(catalog: InventoryCatalogService, permissions: PermissionResolverService);
    private assertAny;
    list(user: AuthUserPayload, kind?: OrgCategoryKind): Promise<{
        id: string;
        kind: "income" | "expense" | "product" | "knowledge";
        slug: string;
        label: string;
        sortOrder: number;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        description?: string | undefined;
        deletedAt?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }[]>;
    upsert(user: AuthUserPayload, body: UpsertCategoryDto): Promise<{
        id: string;
        kind: "income" | "expense" | "product" | "knowledge";
        slug: string;
        label: string;
        sortOrder: number;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        description?: string | undefined;
        deletedAt?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    setActive(user: AuthUserPayload, id: string, body: SetActiveDto): Promise<{
        id: string;
        kind: "income" | "expense" | "product" | "knowledge";
        slug: string;
        label: string;
        sortOrder: number;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        description?: string | undefined;
        deletedAt?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
}
export {};
//# sourceMappingURL=org-categories.controller.d.ts.map