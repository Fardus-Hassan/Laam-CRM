import { type AuthUserPayload } from '../common/decorators';
import { BillingService } from './billing.service';
declare class RechargeDto {
    amountBdt: number;
    paymentMethodId?: string;
    note?: string;
}
declare class CreateInvoiceDto {
    amountBdt: number;
    periodLabel: string;
    plan?: 'Starter' | 'Pro' | 'Enterprise';
    date?: string;
    dueDate?: string;
    status?: 'paid' | 'pending' | 'overdue' | 'cancelled';
}
declare class PaymentMethodDto {
    type: 'bkash' | 'nagad' | 'bank' | 'card';
    label: string;
    lastFour?: string;
    isDefault?: boolean;
}
export declare class BillingController {
    private readonly billing;
    constructor(billing: BillingService);
    overview(user: AuthUserPayload): Promise<{
        subscription: {
            plan: "Enterprise" | "Starter" | "Pro";
            status: "active" | "cancelled" | "trial" | "past_due";
            billingCycle: "monthly" | "yearly";
            currentPeriodStart: string;
            currentPeriodEnd: string;
            nextBillingDate: string;
            amountBdt: number;
            smsCredits: number;
            smsCreditsUsed: number;
            orderQuota: number;
            ordersUsed: number;
            userSeats: number;
            usersActive: number;
            autoRenew: boolean;
        };
        paymentMethods: {
            id: string;
            type: "bkash" | "nagad" | "bank" | "card";
            label: string;
            isDefault: boolean;
            lastFour?: string | undefined;
        }[];
        recentInvoices: {
            id: string;
            number: string;
            date: string;
            dueDate: string;
            amountBdt: number;
            status: "pending" | "overdue" | "paid" | "cancelled";
            plan: "Enterprise" | "Starter" | "Pro";
            periodLabel: string;
            pdfUrl?: string | undefined;
        }[];
        totalPaidBdt: number;
        outstandingBdt: number;
    }>;
    invoices(user: AuthUserPayload): Promise<{
        id: string;
        number: string;
        date: string;
        dueDate: string;
        amountBdt: number;
        status: "pending" | "overdue" | "paid" | "cancelled";
        plan: "Enterprise" | "Starter" | "Pro";
        periodLabel: string;
        pdfUrl?: string | undefined;
    }[]>;
    plans(): {
        id: string;
        name: "Enterprise" | "Starter" | "Pro";
        monthlyBdt: number;
        yearlyBdt: number;
        smsCredits: number;
        orderQuota: number;
        userSeats: number;
        features: string[];
        isPopular?: boolean | undefined;
    }[];
    recharge(user: AuthUserPayload, body: RechargeDto): Promise<{
        subscription: {
            plan: "Enterprise" | "Starter" | "Pro";
            status: "active" | "cancelled" | "trial" | "past_due";
            billingCycle: "monthly" | "yearly";
            currentPeriodStart: string;
            currentPeriodEnd: string;
            nextBillingDate: string;
            amountBdt: number;
            smsCredits: number;
            smsCreditsUsed: number;
            orderQuota: number;
            ordersUsed: number;
            userSeats: number;
            usersActive: number;
            autoRenew: boolean;
        };
        paymentMethods: {
            id: string;
            type: "bkash" | "nagad" | "bank" | "card";
            label: string;
            isDefault: boolean;
            lastFour?: string | undefined;
        }[];
        recentInvoices: {
            id: string;
            number: string;
            date: string;
            dueDate: string;
            amountBdt: number;
            status: "pending" | "overdue" | "paid" | "cancelled";
            plan: "Enterprise" | "Starter" | "Pro";
            periodLabel: string;
            pdfUrl?: string | undefined;
        }[];
        totalPaidBdt: number;
        outstandingBdt: number;
    }>;
    createInvoice(user: AuthUserPayload, body: CreateInvoiceDto): Promise<{
        id: string;
        number: string;
        date: string;
        dueDate: string;
        amountBdt: number;
        status: "pending" | "overdue" | "paid" | "cancelled";
        plan: "Enterprise" | "Starter" | "Pro";
        periodLabel: string;
        pdfUrl?: string | undefined;
    }>;
    markPaid(user: AuthUserPayload, id: string): Promise<{
        id: string;
        number: string;
        date: string;
        dueDate: string;
        amountBdt: number;
        status: "pending" | "overdue" | "paid" | "cancelled";
        plan: "Enterprise" | "Starter" | "Pro";
        periodLabel: string;
        pdfUrl?: string | undefined;
    }>;
    addPaymentMethod(user: AuthUserPayload, body: PaymentMethodDto): Promise<{
        id: string;
        type: "bkash" | "nagad" | "bank" | "card";
        label: string;
        isDefault: boolean;
        lastFour?: string | undefined;
    }>;
}
export {};
//# sourceMappingURL=billing.controller.d.ts.map