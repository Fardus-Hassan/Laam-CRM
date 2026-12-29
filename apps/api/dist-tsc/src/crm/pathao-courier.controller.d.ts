import { type AuthUserPayload } from '../common/decorators';
import { PathaoCourierService } from './pathao-courier.service';
export declare class PathaoCourierController {
    private readonly pathao;
    constructor(pathao: PathaoCourierService);
    listStores(user: AuthUserPayload): Promise<{
        id: number;
        name: string;
    }[]>;
    listCities(user: AuthUserPayload): Promise<import("./pathao-courier.service").PathaoCityDto[]>;
    listZones(user: AuthUserPayload, cityId: string): Promise<import("./pathao-courier.service").PathaoZoneDto[]>;
    listAreas(user: AuthUserPayload, zoneId: string): Promise<import("./pathao-courier.service").PathaoAreaDto[]>;
}
//# sourceMappingURL=pathao-courier.controller.d.ts.map