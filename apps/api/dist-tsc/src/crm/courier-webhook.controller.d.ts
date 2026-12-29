import type { Response } from 'express';
import { CourierWebhookService } from './courier-webhook.service';
export declare class CourierWebhookController {
    private readonly webhooks;
    constructor(webhooks: CourierWebhookService);
    pathao(token: string, headers: Record<string, string | string[] | undefined>, body: unknown, res: Response): Promise<Response<any, Record<string, any>>>;
    carrybee(token: string, headers: Record<string, string | string[] | undefined>, body: unknown, res: Response): Promise<Response<any, Record<string, any>>>;
    private reply;
}
//# sourceMappingURL=courier-webhook.controller.d.ts.map