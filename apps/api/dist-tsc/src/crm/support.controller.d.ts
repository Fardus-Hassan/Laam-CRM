import type { TicketPriority, TicketStatus } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { SupportService } from './support.service';
declare class CreateTicketDto {
    subject: string;
    body: string;
    priority: TicketPriority;
    customerName: string;
    customerMobile: string;
    orderNumber?: string;
}
declare class ReplyTicketDto {
    body: string;
}
declare class UpdateTicketStatusDto {
    status: TicketStatus;
}
export declare class SupportController {
    private readonly support;
    constructor(support: SupportService);
    list(user: AuthUserPayload, status?: string, search?: string, page?: string, pageSize?: string): Promise<{
        items: {
            id: string;
            subject: string;
            status: "pending" | "open" | "closed" | "resolved";
            priority: "high" | "medium" | "low" | "urgent";
            customerName: string;
            customerMobile: string;
            createdAt: string;
            updatedAt: string;
            messages: {
                id: string;
                authorName: string;
                authorRole: "agent" | "system" | "customer";
                body: string;
                createdAt: string;
            }[];
            orderId?: string | undefined;
            orderNumber?: string | undefined;
            assigneeName?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            open: number;
            pending: number;
            resolved: number;
            urgent: number;
        };
    }>;
    get(user: AuthUserPayload, id: string): Promise<{
        id: string;
        subject: string;
        status: "pending" | "open" | "closed" | "resolved";
        priority: "high" | "medium" | "low" | "urgent";
        customerName: string;
        customerMobile: string;
        createdAt: string;
        updatedAt: string;
        messages: {
            id: string;
            authorName: string;
            authorRole: "agent" | "system" | "customer";
            body: string;
            createdAt: string;
        }[];
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        assigneeName?: string | undefined;
    }>;
    create(user: AuthUserPayload, body: CreateTicketDto): Promise<{
        id: string;
        subject: string;
        status: "pending" | "open" | "closed" | "resolved";
        priority: "high" | "medium" | "low" | "urgent";
        customerName: string;
        customerMobile: string;
        createdAt: string;
        updatedAt: string;
        messages: {
            id: string;
            authorName: string;
            authorRole: "agent" | "system" | "customer";
            body: string;
            createdAt: string;
        }[];
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        assigneeName?: string | undefined;
    }>;
    reply(user: AuthUserPayload, id: string, body: ReplyTicketDto): Promise<{
        id: string;
        subject: string;
        status: "pending" | "open" | "closed" | "resolved";
        priority: "high" | "medium" | "low" | "urgent";
        customerName: string;
        customerMobile: string;
        createdAt: string;
        updatedAt: string;
        messages: {
            id: string;
            authorName: string;
            authorRole: "agent" | "system" | "customer";
            body: string;
            createdAt: string;
        }[];
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        assigneeName?: string | undefined;
    }>;
    updateStatus(user: AuthUserPayload, id: string, body: UpdateTicketStatusDto): Promise<{
        id: string;
        subject: string;
        status: "pending" | "open" | "closed" | "resolved";
        priority: "high" | "medium" | "low" | "urgent";
        customerName: string;
        customerMobile: string;
        createdAt: string;
        updatedAt: string;
        messages: {
            id: string;
            authorName: string;
            authorRole: "agent" | "system" | "customer";
            body: string;
            createdAt: string;
        }[];
        orderId?: string | undefined;
        orderNumber?: string | undefined;
        assigneeName?: string | undefined;
    }>;
}
export {};
//# sourceMappingURL=support.controller.d.ts.map