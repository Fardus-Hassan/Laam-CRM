import { type AuthUserPayload } from '../common/decorators';
import { CarrybeeCourierService } from './carrybee-courier.service';
export declare class CarrybeeCourierController {
    private readonly carrybee;
    constructor(carrybee: CarrybeeCourierService);
    listStores(user: AuthUserPayload): Promise<import("./carrybee-courier.service").CarrybeeStoreDto[]>;
    listCities(user: AuthUserPayload): Promise<import("./carrybee-courier.service").CarrybeeCityDto[]>;
    listZones(user: AuthUserPayload, cityId: string): Promise<import("./carrybee-courier.service").CarrybeeZoneDto[]>;
    listAreas(user: AuthUserPayload, cityId: string, zoneId: string): Promise<import("./carrybee-courier.service").CarrybeeAreaDto[]>;
}
//# sourceMappingURL=carrybee-courier.controller.d.ts.map