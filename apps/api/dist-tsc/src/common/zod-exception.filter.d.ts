import { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { ZodError } from 'zod';
/** Invalid request payloads parsed with Zod → 400 with a readable message (not 500). */
export declare class ZodExceptionFilter implements ExceptionFilter {
    catch(exception: ZodError, host: ArgumentsHost): void;
}
//# sourceMappingURL=zod-exception.filter.d.ts.map