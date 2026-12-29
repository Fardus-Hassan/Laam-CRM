export declare class DealsController {
    list(stage?: string, search?: string, page?: string, pageSize?: string): {
        items: {
            id: string;
            dealNumber: string;
            title: string;
            companyName: string;
            stage: "lost" | "contacted" | "qualified" | "proposal" | "new_lead" | "negotiation" | "won";
            amount: number;
            probability: number;
            createdAt: string;
            updatedAt: string;
            contactName?: string | undefined;
            expectedCloseDate?: string | undefined;
            assignedAgentName?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            count: number;
            totalAmount: number;
            weightedAmount: number;
        };
    };
    get(id: string): {
        id: string;
        dealNumber: string;
        title: string;
        companyName: string;
        stage: "lost" | "contacted" | "qualified" | "proposal" | "new_lead" | "negotiation" | "won";
        amount: number;
        probability: number;
        createdAt: string;
        updatedAt: string;
        activities: {
            id: string;
            type: "email" | "call" | "note" | "created" | "stage_change";
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        contactName?: string | undefined;
        expectedCloseDate?: string | undefined;
        assignedAgentName?: string | undefined;
        notes?: string | undefined;
        companyId?: string | undefined;
        contactId?: string | undefined;
        leadId?: string | undefined;
        wonAt?: string | undefined;
        lostReason?: string | undefined;
    };
    create(_body: Record<string, unknown>): void;
    update(_id: string, _body: Record<string, unknown>): void;
    remove(_id: string): void;
}
export declare class PipelineController {
    get(): {
        stages: {
            stage: "lost" | "contacted" | "qualified" | "proposal" | "new_lead" | "negotiation" | "won";
            count: number;
            totalAmount: number;
            deals: {
                id: string;
                dealNumber: string;
                title: string;
                companyName: string;
                stage: "lost" | "contacted" | "qualified" | "proposal" | "new_lead" | "negotiation" | "won";
                amount: number;
                probability: number;
                createdAt: string;
                updatedAt: string;
                contactName?: string | undefined;
                expectedCloseDate?: string | undefined;
                assignedAgentName?: string | undefined;
            }[];
        }[];
        summary: {
            count: number;
            totalAmount: number;
            weightedAmount: number;
        };
    };
}
//# sourceMappingURL=deals.controller.d.ts.map