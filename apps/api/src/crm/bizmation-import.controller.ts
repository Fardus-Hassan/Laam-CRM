import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { BizmationCustomerSyncService } from './bizmation-customer-sync.service';
import { BizmationImportService } from './bizmation-import.service';

class SaveBizmationConfigDto {
  @IsOptional()
  @IsIn(['auto', 'manual'])
  mode?: 'auto' | 'manual';

  @IsOptional()
  @IsObject()
  fieldMap?: Record<string, string>;

  @IsOptional()
  @IsObject()
  statusMap?: Record<string, string>;

  @IsOptional()
  @IsObject()
  productMap?: Record<string, { productId: string; variantId?: string | null }>;

  @IsOptional()
  @IsString()
  accessToken?: string;

  @IsOptional()
  @IsString()
  apiToken?: string;
}

class DiscoverProductsQueryDto {
  @IsOptional()
  @IsString()
  jobId?: string;
}

class StartBizmationJobDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  fromId!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  toId!: number;

  @IsOptional()
  @IsIn(['auto', 'manual'])
  mode?: 'auto' | 'manual';
}

class MergeBizmationDto {
  @IsArray()
  @IsString({ each: true })
  ids!: string[];
}

class StagedQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2000)
  pageSize?: number;

  @IsOptional()
  @IsIn(['all', 'staged', 'unmapped', 'imported', 'skipped', 'failed', 'missing'])
  status?: 'all' | 'staged' | 'unmapped' | 'imported' | 'skipped' | 'failed' | 'missing';

  @IsOptional()
  @IsIn(['all', 'leftovers'])
  inbox?: 'all' | 'leftovers';
}

@Controller('crm/bizmation-import')
export class BizmationImportController {
  constructor(
    private readonly imports: BizmationImportService,
    private readonly customerSync: BizmationCustomerSyncService,
  ) {}

  private org(user: AuthUserPayload) {
    if (!user.organizationId) {
      throw new Error('Organization required');
    }
    return user.organizationId;
  }

  @Get('config')
  @RequirePermissions('settings.manage')
  getConfig(@CurrentUser() user: AuthUserPayload) {
    return this.imports.getConfig(this.org(user));
  }

  @Put('config')
  @RequirePermissions('settings.manage')
  saveConfig(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: SaveBizmationConfigDto,
  ) {
    return this.imports.saveConfig(this.org(user), body);
  }

  @Get('products')
  @RequirePermissions('settings.manage')
  discoverProducts(
    @CurrentUser() user: AuthUserPayload,
    @Query() query: DiscoverProductsQueryDto,
  ) {
    return this.imports.discoverProducts(this.org(user), query.jobId);
  }

  @Get('staged')
  @RequirePermissions('settings.manage')
  listReview(
    @CurrentUser() user: AuthUserPayload,
    @Query() query: StagedQueryDto,
  ) {
    return this.imports.listReview(
      this.org(user),
      query.page,
      query.pageSize,
      query.status,
      query.inbox,
    );
  }

  @Delete('staged')
  @RequirePermissions('settings.manage')
  clearReview(@CurrentUser() user: AuthUserPayload) {
    return this.imports.clearReview(this.org(user));
  }

  @Get('customer-sync')
  @RequirePermissions('settings.manage')
  getCustomerSync(@CurrentUser() user: AuthUserPayload) {
    return this.customerSync.getLatest(this.org(user));
  }

  @Post('customer-sync')
  @RequirePermissions('settings.manage')
  startCustomerSync(@CurrentUser() user: AuthUserPayload) {
    return this.customerSync.start(this.org(user));
  }

  @Post('customer-sync/:id/pause')
  @RequirePermissions('settings.manage')
  pauseCustomerSync(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    return this.customerSync.pause(this.org(user), id);
  }

  @Get('jobs')
  @RequirePermissions('settings.manage')
  listJobs(@CurrentUser() user: AuthUserPayload) {
    return this.imports.listJobs(this.org(user));
  }

  @Post('jobs')
  @RequirePermissions('settings.manage')
  startJob(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: StartBizmationJobDto,
  ) {
    return this.imports.startJob(this.org(user), body);
  }

  @Get('jobs/:id')
  @RequirePermissions('settings.manage')
  getJob(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.imports.getJob(this.org(user), id);
  }

  @Post('jobs/:id/stop')
  @RequirePermissions('settings.manage')
  stopJob(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.imports.stopJob(this.org(user), id);
  }

  @Get('jobs/:id/staged')
  @RequirePermissions('settings.manage')
  listStaged(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Query() query: StagedQueryDto,
  ) {
    return this.imports.listStaged(
      this.org(user),
      id,
      query.page,
      query.pageSize,
      query.status,
      query.inbox,
    );
  }

  @Post('merge')
  @RequirePermissions('settings.manage')
  merge(@CurrentUser() user: AuthUserPayload, @Body() body: MergeBizmationDto) {
    return this.imports.mergeSelected(this.org(user), body.ids ?? []);
  }
}
