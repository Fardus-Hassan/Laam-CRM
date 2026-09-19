import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { createPublicLeaveRequestPayloadSchema } from '@laam/types';
import type { Request } from 'express';

import { Public } from '../common/decorators';
import { LeaveService } from './leave.service';
import { SlidingWindowRateLimiter } from './website-ingest-rate-limit';

const leaveKioskByIpLimiter = new SlidingWindowRateLimiter(30, 60_000);
const leaveKioskByPinLimiter = new SlidingWindowRateLimiter(10, 60_000);

function clientIp(req: Request): string {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.trim()) return xf.split(',')[0]!.trim();
  return req.ip || req.socket.remoteAddress || 'unknown';
}

@ApiTags('Leave — Public kiosk')
@Controller('public/tenants/:slug/leave')
export class LeaveKioskController {
  constructor(private readonly leave: LeaveService) {}

  @Public()
  @Get('types')
  listTypes(@Param('slug') slug: string) {
    return this.leave.listPublicTypes(slug);
  }

  @Public()
  @Post('requests')
  createRequest(
    @Param('slug') slug: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const payload = createPublicLeaveRequestPayloadSchema.parse(body);
    const ip = clientIp(req);
    const byIp = leaveKioskByIpLimiter.check(`ip:${ip}`);
    if (!byIp.allowed) {
      throw new BadRequestException('Too many leave requests from this network. Try again later.');
    }
    const byPin = leaveKioskByPinLimiter.check(`pin:${slug}:${payload.devicePin}`);
    if (!byPin.allowed) {
      throw new BadRequestException('Too many leave requests for this PIN. Try again later.');
    }
    return this.leave.createPublicRequest(slug, payload);
  }
}
