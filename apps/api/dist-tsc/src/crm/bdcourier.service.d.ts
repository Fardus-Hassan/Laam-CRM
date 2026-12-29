import type { CourierFraudReport, CourierProviderHistory, CourierRiskVerdict, OrderCourierStats } from '@laam/types';
import { CourierIntegrationsService } from './courier-integrations.service';
export declare class BdCourierService {
    private readonly integrations;
    private readonly logger;
    constructor(integrations: CourierIntegrationsService);
    testConnection(organizationId: string): Promise<{
        ok: true;
        message: string;
    }>;
    getMyPlan(organizationId: string): Promise<{
        hasSubscription: boolean;
        planId: number | null;
        planName: string | null;
        planType: string | null;
        isFree: boolean | null;
        status: string;
        nextDueDate: string | null;
        expiresAt: string | null;
        daysRemaining: number | null;
        frequency: string | null;
        price: number | null;
        apiCalls: number;
        paidCalls: number;
        callLimit: number | null;
        paidLimit: number | null;
        remainingFreeCalls: number | null;
        remainingPaidCalls: number | null;
        fetchedAt: string;
    }>;
    checkPhone(organizationId: string, phoneNormalized: string): Promise<{
        aggregate: OrderCourierStats;
        providers: CourierProviderHistory[];
        riskVerdict?: CourierRiskVerdict;
        reports: CourierFraudReport[];
        fetchedAt: string;
    }>;
}
//# sourceMappingURL=bdcourier.service.d.ts.map