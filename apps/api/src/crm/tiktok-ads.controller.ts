import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { tiktokAdsSyncRequestSchema, updateTikTokAdsSettingsSchema, type TikTokAdsLevel } from '@laam/types';

import { CurrentUser, RequirePermissions, type AuthUserPayload } from '../common/decorators';
import { TikTokAdsService } from './tiktok-ads.service';

const LEVELS = new Set<TikTokAdsLevel>(['campaign', 'adgroup', 'ad']);

function splitQuery(value: string | undefined): string[] {
  return value?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
}

@ApiTags('CRM — TikTok Ads')
@Controller('crm/tiktok-ads')
export class TikTokAdsController {
  constructor(private readonly tiktok: TikTokAdsService) {}

  @Get('settings')
  @RequirePermissions('settings.manage', 'settings.view')
  settings(@CurrentUser() user: AuthUserPayload) {
    return this.tiktok.getSettings(user.organizationId!);
  }

  @Put('settings')
  @RequirePermissions('settings.manage')
  saveSettings(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.tiktok.saveSettings(user.organizationId!, updateTikTokAdsSettingsSchema.parse(body));
  }

  @Post('test')
  @RequirePermissions('settings.manage')
  test(@CurrentUser() user: AuthUserPayload) {
    return this.tiktok.testConnection(user.organizationId!);
  }

  @Post('sync')
  @RequirePermissions('settings.manage', 'campaigns.manage_budget')
  sync(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.tiktok.sync(user.organizationId!, tiktokAdsSyncRequestSchema.parse(body ?? {}));
  }

  @Get('dashboard')
  @RequirePermissions('campaigns.view', 'settings.manage')
  dashboard(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('compareFrom') compareFrom: string,
    @Query('compareTo') compareTo: string,
    @Query('advertiserIds') advertiserIds?: string,
    @Query('status') status?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
  ) {
    return this.tiktok.dashboard(user.organizationId!, {
      from,
      to,
      compareFrom,
      compareTo,
      advertiserIds: splitQuery(advertiserIds),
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
    @Query('advertiserIds') advertiserIds?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
  ) {
    return this.tiktok.list(user.organizationId!, {
      level: LEVELS.has(level as TikTokAdsLevel) ? (level as TikTokAdsLevel) : 'campaign',
      from,
      to,
      compareFrom,
      compareTo,
      q,
      status,
      advertiserIds: splitQuery(advertiserIds),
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
    @Query('advertiserIds') advertiserIds?: string,
    @Query('status') status?: string,
    @Query('districts') districts?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
  ) {
    return this.tiktok.realSales(user.organizationId!, {
      from,
      to,
      compareFrom,
      compareTo,
      advertiserIds: splitQuery(advertiserIds),
      status,
      districts: splitQuery(districts),
      objectives: splitQuery(objectives),
      cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
      cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
    });
  }
}
