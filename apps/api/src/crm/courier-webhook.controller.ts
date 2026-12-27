import {
  Body,
  Controller,
  Headers,
  HttpException,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { Public } from '../common/decorators';
import { CourierWebhookService } from './courier-webhook.service';

@ApiTags('Courier webhooks')
@Controller('crm/webhooks')
export class CourierWebhookController {
  constructor(private readonly webhooks: CourierWebhookService) {}

  @Public()
  @Post('pathao/:token')
  @ApiOperation({
    summary:
      'Pathao parcel webhook. Auth: URL token + X-Pathao-Signature secret. Status is re-read from Pathao.',
  })
  async pathao(
    @Param('token') token: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: unknown,
    @Res() res: Response,
  ) {
    return this.reply(res, 'pathao', token, headers, body);
  }

  @Public()
  @Post('carrybee/:token')
  @ApiOperation({
    summary:
      'Carrybee parcel webhook. Auth: URL token + X-Carrybee-Webhook-Signature. Status is re-read from Carrybee.',
  })
  async carrybee(
    @Param('token') token: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: unknown,
    @Res() res: Response,
  ) {
    return this.reply(res, 'carrybee', token, headers, body);
  }

  private async reply(
    res: Response,
    provider: 'pathao' | 'carrybee',
    token: string,
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ) {
    try {
      const result = await this.webhooks.handle(provider, token, headers, body);
      for (const [key, value] of Object.entries(result.headers)) {
        res.setHeader(key, value);
      }
      return res.status(result.status).json(result.body);
    } catch (err) {
      if (err instanceof HttpException) {
        const status = err.getStatus();
        const payload = err.getResponse();
        return res.status(status).json(
          typeof payload === 'string' ? { ok: false, message: payload } : payload,
        );
      }
      throw err;
    }
  }
}
