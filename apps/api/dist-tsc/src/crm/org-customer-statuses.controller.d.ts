import { type AuthUserPayload } from '../common/decorators';
import { CustomersService } from './customers.service';
declare class UpsertCustomerStatusDto {
    id?: string;
    label: string;
    slug?: string;
    color?: string;
    sortOrder?: number;
    isActive?: boolean;
}
declare class SetActiveDto {
    isActive: boolean;
}
export declare class OrgCustomerStatusesController {
    private readonly customers;
    constructor(customers: CustomersService);
    list(user: AuthUserPayload): Promise<{
        id: string;
        slug: string;
        label: string;
        sortOrder: number;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        color?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }[]>;
    upsert(user: AuthUserPayload, body: UpsertCustomerStatusDto): Promise<{
        id: string;
        slug: string;
        label: string;
        sortOrder: number;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        color?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    setActive(user: AuthUserPayload, id: string, body: SetActiveDto): Promise<{
        id: string;
        slug: string;
        label: string;
        sortOrder: number;
        isActive: boolean;
        isSystem: boolean;
        organizationId?: string | undefined;
        color?: string | undefined;
        createdAt?: string | undefined;
        updatedAt?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
}
export {};
//# sourceMappingURL=org-customer-statuses.controller.d.ts.map