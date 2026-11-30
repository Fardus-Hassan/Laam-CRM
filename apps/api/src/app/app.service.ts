import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { HealthResponse } from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  async getHealth(): Promise<HealthResponse> {
    if (!(await this.prisma.isWritable())) {
      throw new ServiceUnavailableException('database is read-only');
    }
    return {
      status: 'ok',
      service: 'laam-api',
      version: '0.0.1',
      timestamp: new Date().toISOString(),
    };
  }
}
