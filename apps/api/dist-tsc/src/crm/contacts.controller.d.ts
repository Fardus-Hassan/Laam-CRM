import type { ContactType, OrderSource } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { ContactsService } from './contacts.service';
declare class CreateContactDto {
    name: string;
    phone: string;
    email?: string;
    contactType?: ContactType;
    organizationName?: string;
    roleLabel?: string;
    source?: OrderSource;
    area?: string;
    district?: string;
    address?: string;
    assignedAgentName?: string;
    notes?: string;
}
declare class BulkContactsDto {
    contactIds: string[];
    note?: string;
    assignedAgentName?: string;
    followUpDue?: string;
}
export declare class ContactsController {
    private readonly contacts;
    constructor(contacts: ContactsService);
    list(user: AuthUserPayload, segment?: string, contactType?: string, source?: string, search?: string, page?: string, pageSize?: string): Promise<{
        items: {
            id: string;
            name: string;
            phone: string;
            contactType: "other" | "customer" | "supplier" | "partner";
            source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
            createdAt: string;
            recentProducts: {
                orderedAt: string;
                productName: string;
                quantity?: number | undefined;
            }[];
            tags: string[];
            contactNumber?: string | undefined;
            email?: string | undefined;
            organizationName?: string | undefined;
            roleLabel?: string | undefined;
            area?: string | undefined;
            district?: string | undefined;
            address?: string | undefined;
            assignedAgentName?: string | undefined;
            lastContactAt?: string | undefined;
            orderCount?: number | undefined;
            deliveredCount?: number | undefined;
            totalSpent?: number | undefined;
            courierScore?: {
                total: number;
                success: number;
                failed: number;
                rate: number;
            } | undefined;
            hasNotes?: boolean | undefined;
            hasFollowUp?: boolean | undefined;
            followUpDue?: string | undefined;
            customerId?: string | undefined;
            leadId?: string | undefined;
            inventorySupplierId?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            count: number;
            customerCount: number;
            supplierCount: number;
            avgCourierRate: number;
        };
        segments: {
            id: string;
            label: string;
            count: number;
        }[];
    }>;
    bulk(user: AuthUserPayload, body: BulkContactsDto): Promise<{
        successCount: number;
        failedCount: number;
        message?: string;
    }>;
    get(user: AuthUserPayload, id: string): Promise<{
        id: string;
        name: string;
        phone: string;
        contactType: "other" | "customer" | "supplier" | "partner";
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        createdAt: string;
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        activities: {
            id: string;
            type: "email" | "call" | "note" | "order" | "meeting" | "whatsapp";
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        contactNumber?: string | undefined;
        email?: string | undefined;
        organizationName?: string | undefined;
        roleLabel?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        address?: string | undefined;
        assignedAgentName?: string | undefined;
        lastContactAt?: string | undefined;
        orderCount?: number | undefined;
        deliveredCount?: number | undefined;
        totalSpent?: number | undefined;
        courierScore?: {
            total: number;
            success: number;
            failed: number;
            rate: number;
        } | undefined;
        hasNotes?: boolean | undefined;
        hasFollowUp?: boolean | undefined;
        followUpDue?: string | undefined;
        customerId?: string | undefined;
        leadId?: string | undefined;
        inventorySupplierId?: string | undefined;
        notes?: string | undefined;
    }>;
    create(user: AuthUserPayload, body: CreateContactDto): Promise<{
        id: string;
        name: string;
        phone: string;
        contactType: "other" | "customer" | "supplier" | "partner";
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        createdAt: string;
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        activities: {
            id: string;
            type: "email" | "call" | "note" | "order" | "meeting" | "whatsapp";
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        contactNumber?: string | undefined;
        email?: string | undefined;
        organizationName?: string | undefined;
        roleLabel?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        address?: string | undefined;
        assignedAgentName?: string | undefined;
        lastContactAt?: string | undefined;
        orderCount?: number | undefined;
        deliveredCount?: number | undefined;
        totalSpent?: number | undefined;
        courierScore?: {
            total: number;
            success: number;
            failed: number;
            rate: number;
        } | undefined;
        hasNotes?: boolean | undefined;
        hasFollowUp?: boolean | undefined;
        followUpDue?: string | undefined;
        customerId?: string | undefined;
        leadId?: string | undefined;
        inventorySupplierId?: string | undefined;
        notes?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: CreateContactDto): Promise<{
        id: string;
        name: string;
        phone: string;
        contactType: "other" | "customer" | "supplier" | "partner";
        source: "call" | "campaign" | "facebook" | "website" | "landing_page" | "ecommerce" | "walk_in" | "telesales";
        createdAt: string;
        recentProducts: {
            orderedAt: string;
            productName: string;
            quantity?: number | undefined;
        }[];
        tags: string[];
        activities: {
            id: string;
            type: "email" | "call" | "note" | "order" | "meeting" | "whatsapp";
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        contactNumber?: string | undefined;
        email?: string | undefined;
        organizationName?: string | undefined;
        roleLabel?: string | undefined;
        area?: string | undefined;
        district?: string | undefined;
        address?: string | undefined;
        assignedAgentName?: string | undefined;
        lastContactAt?: string | undefined;
        orderCount?: number | undefined;
        deliveredCount?: number | undefined;
        totalSpent?: number | undefined;
        courierScore?: {
            total: number;
            success: number;
            failed: number;
            rate: number;
        } | undefined;
        hasNotes?: boolean | undefined;
        hasFollowUp?: boolean | undefined;
        followUpDue?: string | undefined;
        customerId?: string | undefined;
        leadId?: string | undefined;
        inventorySupplierId?: string | undefined;
        notes?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<void>;
}
export {};
//# sourceMappingURL=contacts.controller.d.ts.map