import type { ArgumentsHost } from '@nestjs/common';
import { z } from 'zod';

import { ZodExceptionFilter } from './zod-exception.filter';

function run(schema: z.ZodTypeAny, input: unknown) {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  const parsed = schema.safeParse(input);
  if (parsed.success) throw new Error('expected failure');
  new ZodExceptionFilter().catch(parsed.error, host);
  return { status, body: json.mock.calls[0][0] };
}

describe('ZodExceptionFilter', () => {
  it('returns 400 with the custom refinement message as-is', () => {
    const schema = z.string().superRefine((_, ctx) =>
      ctx.addIssue({ code: 'custom', message: 'Use a BD mobile' }),
    );
    const { status, body } = run(z.object({ phone: schema }), { phone: '1' });
    expect(status).toHaveBeenCalledWith(400);
    expect(body.message).toBe('Use a BD mobile');
    expect(body.issues).toEqual([{ path: 'phone', message: 'Use a BD mobile' }]);
  });

  it('prefixes built-in messages with the field path', () => {
    const { body } = run(z.object({ grossBdt: z.number() }), {});
    expect(body.message).toMatch(/^grossBdt: /);
  });
});
