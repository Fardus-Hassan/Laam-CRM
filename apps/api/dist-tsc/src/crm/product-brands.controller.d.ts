import { type AuthUserPayload } from '../common/decorators';
import { InventoryCatalogService } from './inventory-catalog.service';
declare class CreateBrandDto {
    name: string;
    slug?: string;
    description?: string;
    isActive?: boolean;
}
declare class UpdateBrandDto {
    name?: string;
    slug?: string;
    description?: string;
    isActive?: boolean;
}
export declare class ProductBrandsController {
    private readonly catalog;
    constructor(catalog: InventoryCatalogService);
    list(user: AuthUserPayload): Promise<{
        id: string;
        organizationId: string;
        name: string;
        slug: string;
        isActive: boolean;
        createdAt: string;
        updatedAt: string;
        description?: string | undefined;
        deletedAt?: string | undefined;
    }[]>;
    create(user: AuthUserPayload, body: CreateBrandDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        slug: string;
        isActive: boolean;
        createdAt: string;
        updatedAt: string;
        description?: string | undefined;
        deletedAt?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: UpdateBrandDto): Promise<{
        id: string;
        organizationId: string;
        name: string;
        slug: string;
        isActive: boolean;
        createdAt: string;
        updatedAt: string;
        description?: string | undefined;
        deletedAt?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
}
export {};
//# sourceMappingURL=product-brands.controller.d.ts.map