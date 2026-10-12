import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  metaAdsFxSchema,
  metaAdsSyncRequestSchema,
  updateMetaAdsSettingsSchema,
  type MetaAdsLevel,
} from '@laam/types';

import { CurrentUser, RequirePermissions, type AuthUserPayload } from '../common/decorators';
import { MetaAdsService } from './meta-ads.service';

const LEVELS = new Set<MetaAdsLevel>(['campaign', 'adset', 'ad']);

function splitQuery(value: string | undefined): string[] {
  return value?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
}

@ApiTags('CRM — Meta Ads')
@Controller('crm/meta-ads')
export class MetaAdsController {
  constructor(private readonly meta: MetaAdsService) {}

  @Get('settings')
  @RequirePermissions('settings.manage', 'settings.view')
  settings(@CurrentUser() user: AuthUserPayload) {
    return this.meta.getSettings(user.organizationId!);
  }

  @Put('settings')
  @RequirePermissions('settings.manage')
  saveSettings(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.meta.saveSettings(
      user.organizationId!,
      updateMetaAdsSettingsSchema.parse(body),
    );
  }

  @Post('test')
  @RequirePermissions('settings.manage')
  test(@CurrentUser() user: AuthUserPayload) {
    return this.meta.testConnection(user.organizationId!);
  }

  @Get('fx')
  @RequirePermissions('campaigns.view', 'settings.manage', 'settings.view')
  fx(@CurrentUser() user: AuthUserPayload) {
    return this.meta.getFx(user.organizationId!);
  }

  @Put('fx')
  @RequirePermissions('settings.manage', 'campaigns.manage_budget')
  saveFx(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.meta.setFx(user.organizationId!, metaAdsFxSchema.parse(body).usdToBdt);
  }

  @Post('sync')
  @RequirePermissions('settings.manage', 'campaigns.manage_budget')
  sync(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.meta.sync(
      user.organizationId!,
      metaAdsSyncRequestSchema.parse(body ?? {}),
    );
  }

  @Get('dashboard')
  @RequirePermissions('campaigns.view', 'settings.manage')
  dashboard(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('compareFrom') compareFrom: string,
    @Query('compareTo') compareTo: string,
    @Query('adAccountIds') adAccountIds?: string,
    @Query('status') status?: string,
    @Query('locations') locations?: string,
    @Query('genders') genders?: string,
    @Query('ages') ages?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
  ) {
    const op = cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined;
    return this.meta.dashboard(user.organizationId!, {
      from,
      to,
      compareFrom,
      compareTo,
      adAccountIds: adAccountIds?.split(',').map((id) => id.trim()).filter(Boolean),
      status,
      locations: splitQuery(locations),
      genders: splitQuery(genders),
      ages: splitQuery(ages),
      objectives: splitQuery(objectives),
      cprOp: op,
      cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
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
    @Query('adAccountIds') adAccountIds?: string,
    @Query('status') status?: string,
    @Query('districts') districts?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
  ) {
    const op = cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined;
    return this.meta.realSales(user.organizationId!, {
      from,
      to,
      compareFrom,
      compareTo,
      adAccountIds: adAccountIds?.split(',').map((id) => id.trim()).filter(Boolean),
      status,
      districts: splitQuery(districts),
      objectives: splitQuery(objectives),
      cprOp: op,
      cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
    });
  }

  @Get('summary')
  @RequirePermissions('campaigns.view', 'settings.manage')
  summary(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('objectives') objectives?: string,
  ) {
    return this.meta.summary(user.organizationId!, from, to, splitQuery(objectives));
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
    @Query('adAccountId') adAccountId?: string,
    @Query('adAccountIds') adAccountIds?: string,
    @Query('locations') locations?: string,
    @Query('genders') genders?: string,
    @Query('ages') ages?: string,
    @Query('objectives') objectives?: string,
    @Query('cprOp') cprOp?: string,
    @Query('cpr') cpr?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
  ) {
    return this.meta.list(user.organizationId!, {
      level: LEVELS.has(level as MetaAdsLevel) ? (level as MetaAdsLevel) : 'campaign',
      from,
      to,
      compareFrom,
      compareTo,
      q,
      status,
      adAccountId,
      adAccountIds: splitQuery(adAccountIds),
      locations: splitQuery(locations),
      genders: splitQuery(genders),
      ages: splitQuery(ages),
      objectives: splitQuery(objectives),
      cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
      cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      sort,
      order: order === 'asc' ? 'asc' : 'desc',
    });
  }
}
