export declare class CompaniesController {
    list(status?: string, search?: string, page?: string, pageSize?: string): {
        items: {
            id: string;
            name: string;
            status: "active" | "inactive" | "prospect";
            contactCount: number;
            dealValue: number;
            createdAt: string;
            industry?: string | undefined;
            phone?: string | undefined;
            email?: string | undefined;
            assignedAgentName?: string | undefined;
            city?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            count: number;
            totalDealValue: number;
            activeCount: number;
        };
    };
    get(id: string): {
        id: string;
        name: string;
        status: "active" | "inactive" | "prospect";
        contactCount: number;
        dealValue: number;
        createdAt: string;
        tags: string[];
        contactIds: string[];
        dealIds: string[];
        industry?: string | undefined;
        phone?: string | undefined;
        email?: string | undefined;
        assignedAgentName?: string | undefined;
        city?: string | undefined;
        address?: string | undefined;
        website?: string | undefined;
        notes?: string | undefined;
    };
    create(_body: Record<string, unknown>): void;
    update(_id: string, _body: Record<string, unknown>): void;
    remove(_id: string): void;
}
//# sourceMappingURL=companies.controller.d.ts.map