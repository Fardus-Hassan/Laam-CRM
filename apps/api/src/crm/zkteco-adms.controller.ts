import {
  Controller,
  Get,
  Header,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { Public } from '../common/decorators';
import { AttendanceService } from './attendance.service';
import { admsByIpLimiter, admsBySerialLimiter } from './zkteco-adms-rate-limit';
import { extractRawBody } from './zkteco-adms.util';

function clientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]!.trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function allowAdms(req: Request, sn?: string): boolean {
  const serial = (sn ?? '').trim().toUpperCase();
  const ip = clientIp(req);
  if (serial) {
    const bySn = admsBySerialLimiter.check(`sn:${serial}`);
    if (!bySn.allowed) return false;
  }
  const byIp = admsByIpLimiter.check(`ip:${ip}`);
  return byIp.allowed;
}

/**
 * ZKTeco ADMS / Push endpoints (no JWT).
 * Mounted at /iclock/* (excluded from global /api prefix).
 */
@ApiExcludeController()
@Public()
@Controller('iclock')
export class ZktecoAdmsController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get('cdata')
  @Header('Content-Type', 'text/plain')
  async cdataGet(
    @Query('SN') sn: string | undefined,
    @Query('options') options: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!allowAdms(req, sn)) {
      return res.status(200).send('OK');
    }
    if (sn) await this.attendance.touchDevice(sn);
    // Minimal options payload many firmwares accept
    if (options === 'all') {
      return res.status(200).send('GET OPTION FROM: all\nATTLOGStamp=0\nOPERLOGStamp=0\n');
    }
    return res.status(200).send('OK');
  }

  @Post('cdata')
  @Header('Content-Type', 'text/plain')
  async cdataPost(
    @Query('SN') sn: string | undefined,
    @Query('table') table: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!allowAdms(req, sn)) {
      return res.status(200).send('OK');
    }
    const serial = (sn ?? '').trim();
    if (!serial) {
      return res.status(200).send('OK');
    }

    const raw = extractRawBody(req.body);
    const tableName = (table ?? '').toUpperCase();

    if (tableName === 'ATTLOG' || (!tableName && raw.includes('\t'))) {
      await this.attendance.ingestAttLog(serial, raw);
    } else {
      await this.attendance.touchDevice(serial);
    }

    return res.status(200).send('OK');
  }

  @Get('getrequest')
  @Header('Content-Type', 'text/plain')
  async getRequest(
    @Query('SN') sn: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!allowAdms(req, sn)) {
      return res.status(200).send('OK');
    }
    if (sn) await this.attendance.touchDevice(sn);
    return res.status(200).send('OK');
  }

  @Post('devicecmd')
  @Header('Content-Type', 'text/plain')
  deviceCmd(@Req() req: Request, @Res() res: Response) {
    if (!allowAdms(req)) {
      return res.status(200).send('OK');
    }
    return res.status(200).send('OK');
  }
}
