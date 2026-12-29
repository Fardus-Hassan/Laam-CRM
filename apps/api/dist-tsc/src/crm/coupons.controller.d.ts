import { type AuthUserPayload } from '../common/decorators';
import { CouponsService } from './coupons.service';
declare class CreateCouponDto {
    code: string;
    type: 'percent' | 'fixed';
    value: number;
    minOrderBdt?: number;
    maxDiscountBdt?: number;
    usageLimit?: number;
    expiresAt?: string;
    description?: string;
}
declare class UpdateCouponDto {
    code?: string;
    type?: 'percent' | 'fixed';
    value?: number;
    minOrderBdt?: number | null;
    maxDiscountBdt?: number | null;
    usageLimit?: number | null;
    expiresAt?: string | null;
    description?: string | null;
    isActive?: boolean;
}
declare class ValidateCouponDto {
    code: string;
    orderSubtotal: number;
}
export declare class CouponsController {
    private readonly coupons;
    constructor(coupons: CouponsService);
    private requireOrg;
    list(user: AuthUserPayload): Promise<{
        id: string;
        code: string;
        type: "fixed" | "percent";
        value: number;
        usageCount: number;
        isActive: boolean;
        minOrderBdt?: number | undefined;
        maxDiscountBdt?: number | undefined;
        usageLimit?: number | undefined;
        expiresAt?: string | undefined;
        description?: string | undefined;
    }[]>;
    validate(user: AuthUserPayload, body: ValidateCouponDto): Promise<import("./coupons.service").CouponValidateResult>;
    create(user: AuthUserPayload, body: CreateCouponDto): Promise<{
        id: string;
        code: string;
        type: "fixed" | "percent";
        value: number;
        usageCount: number;
        isActive: boolean;
        minOrderBdt?: number | undefined;
        maxDiscountBdt?: number | undefined;
        usageLimit?: number | undefined;
        expiresAt?: string | undefined;
        description?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: UpdateCouponDto): Promise<{
        id: string;
        code: string;
        type: "fixed" | "percent";
        value: number;
        usageCount: number;
        isActive: boolean;
        minOrderBdt?: number | undefined;
        maxDiscountBdt?: number | undefined;
        usageLimit?: number | undefined;
        expiresAt?: string | undefined;
        description?: string | undefined;
    }>;
    toggle(user: AuthUserPayload, id: string): Promise<{
        id: string;
        code: string;
        type: "fixed" | "percent";
        value: number;
        usageCount: number;
        isActive: boolean;
        minOrderBdt?: number | undefined;
        maxDiscountBdt?: number | undefined;
        usageLimit?: number | undefined;
        expiresAt?: string | undefined;
        description?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<void>;
}
export {};
//# sourceMappingURL=coupons.controller.d.ts.map