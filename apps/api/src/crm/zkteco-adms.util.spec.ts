import { parseAttLogBody } from './zkteco-adms.util';

describe('parseAttLogBody', () => {
  it('parses tab-separated ATTLOG lines', () => {
    const body = [
      '1001\t2026-09-07 10:15:30\t0\t1',
      '1002\t2026-09-07 10:16:00\t0\t15',
    ].join('\n');

    const rows = parseAttLogBody(body);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.devicePin).toBe('1001');
    expect(rows[0]?.statusCode).toBe(0);
    expect(rows[0]?.verifyType).toBe(1);
    expect(rows[0]?.punchedAt.getUTCFullYear()).toBe(2026);
    expect(rows[1]?.devicePin).toBe('1002');
  });

  it('skips malformed lines', () => {
    expect(parseAttLogBody('only-pin\n\n')).toEqual([]);
  });
});
