import type { Coupon, CreateCouponPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export type CouponValidateResult = {
    valid: boolean;
    discount: number;
    message?: string;
    coupon?: Coupon;
};
export declare class CouponsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private toDto;
    list(organizationId: string): Promise<Coupon[]>;
    create(organizationId: string, payload: CreateCouponPayload): Promise<Coupon>;
    toggle(organizationId: string, id: string): Promise<Coupon>;
    update(organizationId: string, id: string, payload: Partial<{
        code: string;
        type: 'percent' | 'fixed';
        value: number;
        minOrderBdt: number | null;
        maxDiscountBdt: number | null;
        usageLimit: number | null;
        expiresAt: string | null;
        description: string | null;
        isActive: boolean;
    }>): Promise<Coupon>;
    remove(organizationId: string, id: string): Promise<void>;
    calcDiscount(coupon: Coupon, amount: number): number;
    private isUsable;
    validate(organizationId: string, code: string, orderSubtotal: number): Promise<CouponValidateResult>;
    consumeUsage(organizationId: string, code: string): Promise<void>;
}
//# sourceMappingURL=coupons.service.d.ts.map