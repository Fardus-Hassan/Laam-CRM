/**
 * ZKTeco ADMS / Push protocol helpers (ATTLOG parsing).
 * Lines are typically tab-separated: PIN\tYYYY-MM-DD HH:mm:ss\tstatus\tverify\t...
 */
export type ParsedAttLogLine = {
    devicePin: string;
    punchedAt: Date;
    statusCode: number | null;
    verifyType: number | null;
    rawLine: string;
};
export declare function parseAttLogBody(body: string): ParsedAttLogLine[];
export declare function extractRawBody(body: unknown): string;
//# sourceMappingURL=zkteco-adms.util.d.ts.map