import type { Request, Response } from 'express';
import { AttendanceService } from './attendance.service';
/**
 * ZKTeco ADMS / Push endpoints (no JWT).
 * Mounted at /iclock/* (excluded from global /api prefix).
 */
export declare class ZktecoAdmsController {
    private readonly attendance;
    constructor(attendance: AttendanceService);
    cdataGet(sn: string | undefined, options: string | undefined, req: Request, res: Response): Promise<Response<any, Record<string, any>>>;
    cdataPost(sn: string | undefined, table: string | undefined, req: Request, res: Response): Promise<Response<any, Record<string, any>>>;
    getRequest(sn: string | undefined, req: Request, res: Response): Promise<Response<any, Record<string, any>>>;
    deviceCmd(req: Request, res: Response): Response<any, Record<string, any>>;
}
//# sourceMappingURL=zkteco-adms.controller.d.ts.map