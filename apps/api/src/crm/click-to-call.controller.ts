import { Body, Controller, Delete, Get, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  clickToCallDialPayloadSchema,
  upsertClickToCallPayloadSchema,
} from '@laam/types';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { ClickToCallService } from './click-to-call.service';

function parseBody<T>(schema: { parse: (data: unknown) => T }, body: unknown): T {
  return schema.parse(body);
}

@ApiTags('CRM — Click to call')
@Controller('crm/click-to-call')
export class ClickToCallController {
  constructor(private readonly clickToCall: ClickToCallService) {}

  @Get('settings')
  @RequirePermissions('settings.manage', 'orders.view')
  @ApiOperation({ summary: 'Get click-to-call settings (secrets masked)' })
  getSettings(@CurrentUser() user: AuthUserPayload) {
    this.clickToCall.requireOrg(user.organizationId);
    return this.clickToCall.getPublic(user.organizationId!);
  }

  @Put('settings')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Save click-to-call dialer credentials' })
  upsertSettings(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.clickToCall.requireOrg(user.organizationId);
    return this.clickToCall.upsert(
      user.organizationId!,
      parseBody(upsertClickToCallPayloadSchema, body),
    );
  }

  @Delete('settings')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Disconnect click-to-call' })
  disconnect(@CurrentUser() user: AuthUserPayload) {
    this.clickToCall.requireOrg(user.organizationId);
    return this.clickToCall.disconnect(user.organizationId!);
  }

  @Post('dial')
  @RequirePermissions('orders.view', 'orders.create', 'orders.confirm')
  @ApiOperation({ summary: 'Place a click-to-call to a customer phone' })
  dial(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.clickToCall.requireOrg(user.organizationId);
    return this.clickToCall.dial(
      user.organizationId!,
      parseBody(clickToCallDialPayloadSchema, body),
      user.userId,
    );
  }

  @Post('hangup')
  @RequirePermissions('orders.view', 'orders.create', 'orders.confirm')
  @ApiOperation({ summary: 'Hang up the active dialer call for this agent' })
  hangup(@CurrentUser() user: AuthUserPayload) {
    this.clickToCall.requireOrg(user.organizationId);
    return this.clickToCall.hangup(user.organizationId!);
  }
}
