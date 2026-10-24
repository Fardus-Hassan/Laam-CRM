import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsOptional } from 'class-validator';
import {
  sendBulkOrderSmsPayloadSchema,
  sendCustomerSmsPayloadSchema,
  sendOrderSmsPayloadSchema,
  sendSmsTestPayloadSchema,
  upsertSmsFollowupPayloadSchema,
  upsertSmsIntegrationPayloadSchema,
  upsertSmsTemplatePayloadSchema,
} from '@laam/types';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { actorFromUser } from '../common/actor.util';
import { SmsFollowupService } from './sms-followup.service';
import { SmsService } from './sms.service';

function parseBody<T>(schema: { parse: (data: unknown) => T }, body: unknown): T {
  return schema.parse(body);
}

class SmsAutomationDto {
  @IsOptional()
  @IsBoolean()
  autoSmsOnStatusChange?: boolean;

  @IsOptional()
  @IsObject()
  statusSmsMap?: Record<string, string>;
}

@ApiTags('CRM — SMS')
@Controller('crm/settings/sms')
export class SmsSettingsController {
  constructor(
    private readonly sms: SmsService,
    private readonly followups: SmsFollowupService,
  ) {}

  @Get()
  @RequirePermissions('settings.manage', 'orders.view')
  @ApiOperation({ summary: 'Get org SMS gateway settings (secrets masked)' })
  get(@CurrentUser() user: AuthUserPayload) {
    this.sms.requireOrg(user.organizationId);
    return this.sms.getPublic(user.organizationId!);
  }

  @Put()
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Upsert org SMS custom gateway credentials' })
  upsert(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.sms.requireOrg(user.organizationId);
    return this.sms.upsert(
      user.organizationId!,
      parseBody(upsertSmsIntegrationPayloadSchema, body),
    );
  }

  @Delete()
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Disconnect SMS gateway' })
  disconnect(@CurrentUser() user: AuthUserPayload) {
    this.sms.requireOrg(user.organizationId);
    return this.sms.disconnect(user.organizationId!);
  }

  @Put('automation')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Update auto SMS on status-change settings' })
  updateAutomation(@CurrentUser() user: AuthUserPayload, @Body() body: SmsAutomationDto) {
    this.sms.requireOrg(user.organizationId);
    return this.sms.updateStatusAutomation(user.organizationId!, body);
  }

  @Post('test')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Send a test SMS using saved gateway' })
  test(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.sms.requireOrg(user.organizationId);
    const parsed = parseBody(sendSmsTestPayloadSchema, body);
    return this.sms.testSend(
      user.organizationId!,
      parsed.phone,
      parsed.message,
      actorFromUser(user),
    );
  }

  @Get('templates')
  @RequirePermissions('settings.manage', 'orders.view', 'companies.view')
  @ApiOperation({ summary: 'List SMS templates' })
  listTemplates(@CurrentUser() user: AuthUserPayload) {
    this.sms.requireOrg(user.organizationId);
    return this.sms.listTemplates(user.organizationId!);
  }

  @Put('templates')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Create or update SMS template' })
  upsertTemplate(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.sms.requireOrg(user.organizationId);
    return this.sms.upsertTemplate(
      user.organizationId!,
      parseBody(upsertSmsTemplatePayloadSchema, body),
    );
  }

  @Get('followups')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Delayed SMS rules (any status, N days later)' })
  getFollowups(@CurrentUser() user: AuthUserPayload) {
    this.sms.requireOrg(user.organizationId);
    return this.followups.getSettings(user.organizationId!);
  }

  @Put('followups')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Replace delayed SMS rules' })
  saveFollowups(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.sms.requireOrg(user.organizationId);
    const parsed = upsertSmsFollowupPayloadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid follow-up rules');
    }
    return this.followups.saveSettings(user.organizationId!, parsed.data);
  }
}

@ApiTags('CRM — Orders SMS')
@Controller('crm/orders')
export class OrderSmsController {
  constructor(private readonly sms: SmsService) {}

  @Post('bulk/sms')
  @RequirePermissions('orders.confirm', 'orders.create', 'orders.assign')
  @ApiOperation({ summary: 'Bulk send SMS to selected orders' })
  bulkSms(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.sms.requireOrg(user.organizationId);
    const parsed = parseBody(sendBulkOrderSmsPayloadSchema, body);
    return this.sms.sendBulkToOrders(
      user.organizationId!,
      parsed.orderIds,
      parsed.message,
      actorFromUser(user),
    );
  }

  @Post(':id/sms')
  @RequirePermissions('orders.confirm', 'orders.create', 'orders.assign', 'orders.view')
  @ApiOperation({ summary: 'Send SMS to order customer phone' })
  sendOrderSms(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.sms.requireOrg(user.organizationId);
    const parsed = parseBody(sendOrderSmsPayloadSchema, body);
    return this.sms.sendToOrder(
      user.organizationId!,
      id,
      parsed.message,
      actorFromUser(user),
    );
  }
}

@ApiTags('CRM — Customer SMS')
@Controller('crm/customers')
export class CustomerSmsController {
  constructor(private readonly sms: SmsService) {}

  @Post(':id/sms')
  @RequirePermissions('companies.view', 'companies.edit')
  @ApiOperation({ summary: 'Send SMS to a customer phone via the org gateway' })
  sendCustomerSms(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.sms.requireOrg(user.organizationId);
    const parsed = parseBody(sendCustomerSmsPayloadSchema, body);
    return this.sms.sendToCustomer(
      user.organizationId!,
      id,
      parsed.message,
      actorFromUser(user),
    );
  }
}
