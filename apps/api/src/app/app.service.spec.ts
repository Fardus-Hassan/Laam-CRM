import { ServiceUnavailableException } from '@nestjs/common';

import { AppService } from './app.service';

describe('AppService health', () => {
  it('reports ok when this database can write', async () => {
    const service = new AppService({ isWritable: async () => true } as never);
    await expect(service.getHealth()).resolves.toMatchObject({
      status: 'ok',
      service: 'laam-api',
    });
  });

  it('refuses traffic while this database is a replica', async () => {
    const service = new AppService({ isWritable: async () => false } as never);
    await expect(service.getHealth()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
