import { AppService } from './app.service';
import { HealthResponseDto } from './dto/health-response.dto';
export declare class AppController {
    private readonly appService;
    constructor(appService: AppService);
    getHealth(): Promise<HealthResponseDto>;
}
//# sourceMappingURL=app.controller.d.ts.map