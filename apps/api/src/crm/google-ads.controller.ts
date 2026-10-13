import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { googleAdsSyncRequestSchema, updateGoogleAdsSettingsSchema, type GoogleAdsLevel } from '@laam/types';

import { CurrentUser, RequirePermissions, type AuthUserPayload } from '../common/decorators';
import { GoogleAdsService } from './google-ads.service';

const LEVELS = new Set<GoogleAdsLevel>(['campaign', 'adgroup', 'ad']);

function splitQuery(value: string | undefined): string[] {
  return value?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
}

@ApiTags('CRM — Google Ads')
@Controller('crm/google-ads')
export class GoogleAdsController {
  constructor(private readonly google: GoogleAdsService) {}

  @Get('settings')
  @RequirePermissions('settings.manage', 'settings.view')
  settings(@CurrentUser() user: AuthUserPayload) {
    return this.google.getSettings(user.organizationId!);
  }

  @Put('settings')
  @RequirePermissions('settings.manage')
  saveSettings(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.google.saveSettings(user.organizationId!, updateGoogleAdsSettingsSchema.parse(body));
  }

  @Post('test')
  @RequirePermissions('settings.manage')
  test(@CurrentUser() user: AuthUserPayload) {
    return this.google.testConnection(user.organizationId!);
  }

  @Post('sync')
  @RequirePermissions('settings.manage', 'campaigns.manage_budget')
  sync(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.google.sync(user.organizationId!, googleAdsSyncRequestSchema.parse(body ?? {}));
  }

  @Get('dashboard')
  @RequirePermissions('campaigns.view', 'settings.manage')
  dashboard(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('compareFrom') compareFrom: string,
    @Query('compareTo') compareTo: string,
    @Query('customerIds') customerIds?: string,
    @Query('status') status?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
  ) {
    return this.google.dashboard(user.organizationId!, {
      from,
      to,
      compareFrom,
      compareTo,
      customerIds: splitQuery(customerIds),
      status,
      objectives: splitQuery(objectives),
      cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
      cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
    });
  }

  @Get('rows')
  @RequirePermissions('campaigns.view', 'settings.manage')
  rows(
    @CurrentUser() user: AuthUserPayload,
    @Query('level') level: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('compareFrom') compareFrom?: string,
    @Query('compareTo') compareTo?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('customerIds') customerIds?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
  ) {
    return this.google.list(user.organizationId!, {
      level: LEVELS.has(level as GoogleAdsLevel) ? (level as GoogleAdsLevel) : 'campaign',
      from,
      to,
      compareFrom,
      compareTo,
      q,
      status,
      customerIds: splitQuery(customerIds),
      objectives: splitQuery(objectives),
      cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
      cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      sort,
      order: order === 'asc' ? 'asc' : 'desc',
    });
  }

  @Get('real-sales')
  @RequirePermissions('campaigns.view', 'settings.manage')
  realSales(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('compareFrom') compareFrom: string,
    @Query('compareTo') compareTo: string,
    @Query('customerIds') customerIds?: string,
    @Query('status') status?: string,
    @Query('districts') districts?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
  ) {
    return this.google.realSales(user.organizationId!, {
      from,
      to,
      compareFrom,
      compareTo,
      customerIds: splitQuery(customerIds),
      status,
      districts: splitQuery(districts),
      objectives: splitQuery(objectives),
      cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
      cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
    });
  }
}
