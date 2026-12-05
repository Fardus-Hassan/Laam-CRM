import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import type { RecycleBinItem, RecycleEntityType } from '@laam/types';
import { RECYCLE_BIN_RETENTION_DAYS } from '@laam/types';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { actorFromUser } from '../common/actor.util';
import { InventoryCatalogService } from './inventory-catalog.service';
import { OrdersService } from './orders.service';

class RecycleListQueryDto {
  @IsOptional()
  @IsIn(['order', 'customer', 'product', 'brand', 'category', 'lead', 'contact'])
  entityType?: RecycleEntityType;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

class RecycleBulkDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  ids!: string[];
}

@Controller('crm/recycle-bin')
export class RecycleBinController {
  constructor(
    private readonly catalog: InventoryCatalogService,
    private readonly orders: OrdersService,
  ) {}

  private actor(user: AuthUserPayload) {
    return actorFromUser(user);
  }

  private purgeAt(deletedAt: Date): string {
    const at = new Date(deletedAt);
    at.setDate(at.getDate() + RECYCLE_BIN_RETENTION_DAYS);
    return at.toISOString();
  }

  private retentionCutoff() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - RECYCLE_BIN_RETENTION_DAYS);
    return cutoff;
  }

  @Get()
  @RequirePermissions('recycle.view', 'recycle.manage')
  async list(
    @CurrentUser() user: AuthUserPayload,
    @Query() query: RecycleListQueryDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));

    // Default / order view: SQL-paginated soft-deleted orders (high volume).
    if (!query.entityType || query.entityType === 'order') {
      const deletedOrders = await this.orders.listDeletedForRecycleBin(orgId, {
        search: query.search,
        page,
        pageSize,
      });
      const items: RecycleBinItem[] = deletedOrders.rows.map((order) => {
        const deletedAt = order.deletedAt!;
        return {
          id: `order:${order.id}`,
          entityType: 'order' as const,
          entityId: order.id,
          title: `#${order.orderNumber} · ${order.customerName}`,
          subtitle: `${order.customerPhone} · ${order.status}`,
          deletedBy: order.createdByName ?? 'Unknown',
          deletedAt: deletedAt.toISOString(),
          purgeAt: this.purgeAt(deletedAt),
        };
      });
      return {
        items,
        total: deletedOrders.total,
        page: deletedOrders.page,
        pageSize: deletedOrders.pageSize,
      };
    }

    // Catalog entity filters (product/brand/…) — small sets, page in memory.
    const catalogItems = await this.catalog.listRecycleBin(orgId, {
      entityType: query.entityType,
      search: query.search,
    });
    const cutoff = this.retentionCutoff().getTime();
    const items = catalogItems
      .filter((item) => new Date(item.deletedAt).getTime() >= cutoff)
      .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total: items.length,
      page,
      pageSize,
    };
  }

  @Post('bulk-restore')
  @RequirePermissions('recycle.manage', 'inventory.delete', 'orders.cancel')
  async bulkRestore(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: RecycleBulkDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const actor = this.actor(user);
    let restored = 0;
    let failed = 0;
    const orderIds: string[] = [];
    const otherIds: string[] = [];
    for (const id of body.ids) {
      if (id.startsWith('order:')) orderIds.push(id.slice(6));
      else otherIds.push(id);
    }
    if (orderIds.length) {
      const result = await this.orders.bulkRestoreDeleted(orgId, orderIds, actor);
      restored += result.restored;
      failed += result.failed;
    }
    for (const id of otherIds) {
      try {
        await this.catalog.restoreRecycleItem(orgId, id, actor);
        restored += 1;
      } catch {
        failed += 1;
      }
    }
    return { restored, failed };
  }

  @Post('bulk-purge')
  @RequirePermissions('recycle.manage', 'inventory.delete', 'orders.cancel')
  async bulkPurge(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: RecycleBulkDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const actor = this.actor(user);
    let purged = 0;
    let failed = 0;
    const orderIds: string[] = [];
    const otherIds: string[] = [];
    for (const id of body.ids) {
      if (id.startsWith('order:')) orderIds.push(id.slice(6));
      else otherIds.push(id);
    }
    if (orderIds.length) {
      const result = await this.orders.bulkPurgeDeleted(orgId, orderIds);
      purged += result.purged;
      failed += result.failed;
    }
    for (const id of otherIds) {
      try {
        await this.catalog.purgeRecycleItem(orgId, id, actor);
        purged += 1;
      } catch {
        failed += 1;
      }
    }
    return { purged, failed };
  }

  @Post(':id/restore')
  @RequirePermissions('recycle.manage', 'inventory.delete', 'orders.cancel')
  async restore(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    if (id.startsWith('order:')) {
      await this.orders.restoreDeleted(
        user.organizationId!,
        id.slice(6),
        this.actor(user),
      );
      return { ok: true };
    }
    await this.catalog.restoreRecycleItem(
      user.organizationId!,
      id,
      this.actor(user),
    );
    return { ok: true };
  }

  @Delete(':id')
  @RequirePermissions('recycle.manage', 'inventory.delete', 'orders.cancel')
  async purge(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    if (id.startsWith('order:')) {
      await this.orders.purgeDeleted(user.organizationId!, id.slice(6));
      return { ok: true };
    }
    await this.catalog.purgeRecycleItem(
      user.organizationId!,
      id,
      this.actor(user),
    );
    return { ok: true };
  }
}
