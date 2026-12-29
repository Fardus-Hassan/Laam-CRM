import type { CompanyDetail, CompanyListQuery, CompanyListResponse, ContactDetail, ContactListQuery, ContactListResponse, DealDetail, DealListQuery, DealListResponse, LeadDetail, LeadListQuery, LeadListResponse, OrderDetail, OrderListQuery, OrderListResponse, PipelineResponse } from '@laam/types';
export declare function listLeads(query: LeadListQuery): LeadListResponse;
export declare function getLead(id: string): LeadDetail | undefined;
export declare function listContacts(query: ContactListQuery): ContactListResponse;
export declare function getContact(id: string): ContactDetail | undefined;
export declare function listCompanies(query: CompanyListQuery): CompanyListResponse;
export declare function getCompany(id: string): CompanyDetail | undefined;
export declare function listDeals(query: DealListQuery): DealListResponse;
export declare function getDeal(id: string): DealDetail | undefined;
export declare function getPipeline(): PipelineResponse;
export declare function listOrders(query: OrderListQuery): OrderListResponse;
export declare function getOrder(id: string): OrderDetail | undefined;
//# sourceMappingURL=crm-fixtures.d.ts.map