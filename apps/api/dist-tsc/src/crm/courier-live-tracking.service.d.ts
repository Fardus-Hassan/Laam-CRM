import type { CourierLiveTracking } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { CarrybeeCourierService } from './carrybee-courier.service';
export declare function pathaoTrackingUrl(consignmentId: string, phone: string): string;
export declare function carrybeeTrackingUrl(consignmentId: string): string;
/** Pathao public tracking wants the 11-digit local number (01XXXXXXXXX). */
export declare function toLocalBdPhone(raw: string): string;
type Json = Record<string, unknown>;
export declare function mapPathaoTracking(data: Json, consignmentId: string, phone: string): CourierLiveTracking;
export declare function mapCarrybeeTracking(data: Json, consignmentId: string, details?: {
    collectedAmount?: number;
    attempt?: number;
}): CourierLiveTracking;
export declare class CourierLiveTrackingService {
    private readonly prisma;
    private readonly carrybee;
    private readonly logger;
    constructor(prisma: PrismaService, carrybee: CarrybeeCourierService);
    getLiveTracking(organizationId: string, idOrNumber: string): Promise<CourierLiveTracking>;
    private fetchJson;
}
export {};
//# sourceMappingURL=courier-live-tracking.service.d.ts.map