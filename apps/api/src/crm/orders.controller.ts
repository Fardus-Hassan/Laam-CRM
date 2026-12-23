import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  MaxFileSizeValidator,
  MessageEvent,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  Put,
  Query,
  Sse,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { memoryStorage } from 'multer';
import {
  bulkDeleteIncompletePayloadSchema,
  INCOMPLETE_ORDER_STATUS,
  recordOrderActivityPayloadSchema,
} from '@laam/types';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { actorFromUser } from '../common/actor.util';
import { PermissionResolverService } from '../common/permission-resolver.service';
import {
  canAccessOrder,
  canAccessOrderSlug,
  isOrderLookupSearch,
  orderAccessWhere,
} from '../common/order-access-acl';
import { CourierLiveTrackingService } from './courier-live-tracking.service';
import { ObjectStorageService } from './object-storage.service';
import { OrderPaymentsService } from './order-payments.service';
import { IncompleteOrdersService } from './incomplete-orders.service';
import { OrderPresenceService } from './order-presence.service';
import { OrderRealtimeService } from './order-realtime.service';
import {
  OrdersService,
  type CreateOrderInput,
  type OrderListFilterQuery,
} from './orders.service';
import type { Observable } from 'rxjs';
import { formatActorLabel } from '../common/actor.util';

class CreateOrderLineDto {
  @IsString()
  productName!: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  variantId?: string;

  @IsOptional()
  @IsString()
  variationLabel?: string;

  @IsNumber()
  @Min(1)
  quantity!: number;

  @IsNumber()
  unitPrice!: number;

  @IsOptional()
  @IsNumber()
  discount?: number;
}

class CreateOrderDto {
  @IsString()
  customerName!: string;

  @IsString()
  customerPhone!: string;

  @IsOptional()
  @IsString()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  altMobile?: string;

  @IsString()
  shippingAddress!: string;

  @IsOptional()
  @IsString()
  shippingArea?: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsString()
  source!: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  followUpDate?: string;

  @IsOptional()
  @IsString()
  statusReason?: string;

  @IsOptional()
  @IsString()
  paymentStatus?: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsNumber()
  deliveryCharge?: number;

  @IsOptional()
  @IsNumber()
  discount?: number;

  @IsOptional()
  @IsNumber()
  paidAmount?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderLineDto)
  lineItems!: CreateOrderLineDto[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  customerNote?: string;

  @IsOptional()
  @IsString()
  courierNote?: string;

  @IsOptional()
  @IsString()
  packingNote?: string;

  @IsOptional()
  @IsString()
  assignedAgentName?: string;

  @IsOptional()
  @IsString()
  assignedUserId?: string;

  @IsOptional()
  @IsIn(['auto_split', 'specific_member'])
  assignmentMode?: 'auto_split' | 'specific_member';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  routingTeamIds?: string[];

  @IsOptional()
  @IsString()
  routingUserId?: string;

  @IsOptional()
  @IsBoolean()
  skipFollowup?: boolean;

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsOptional()
  @IsString()
  leadId?: string;

  @IsOptional()
  @IsString()
  customerTag?: string;

  @IsOptional()
  @IsString()
  orderTag?: string;

  @IsOptional()
  @IsString()
  referenceNo?: string;

  @IsOptional()
  @IsString()
  orderDate?: string;

  @IsOptional()
  @IsNumber()
  courierChargedToMe?: number;

  @IsOptional()
  @IsString()
  pathaoCity?: string;

  @IsOptional()
  @IsString()
  pathaoZone?: string;

  @IsOptional()
  @IsString()
  pathaoArea?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  pathaoCityId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  pathaoZoneId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  pathaoAreaId?: number;

  @IsOptional()
  @IsString()
  carrybeeCity?: string;

  @IsOptional()
  @IsString()
  carrybeeZone?: string;

  @IsOptional()
  @IsString()
  carrybeeArea?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  carrybeeCityId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  carrybeeZoneId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  carrybeeAreaId?: number;

  @IsOptional()
  @IsString()
  utmSource?: string;

  @IsOptional()
  @IsString()
  utmId?: string;

  @IsOptional()
  @IsString()
  utmContent?: string;

  @IsOptional()
  @IsString()
  utmCampaign?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  courierWeightKg?: number;

  @IsOptional()
  @IsString()
  courierDeliveryType?: 'normal' | 'express';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachmentNames?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachmentUrls?: string[];
}

class BulkDeleteIncompleteDto {
  @IsArray()
  @IsString({ each: true })
  ids!: string[];
}

class UpdateOrderDto {
  @IsOptional()
  @IsString()
  customerName?: string;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsString()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  altMobile?: string;

  @IsOptional()
  @IsString()
  shippingAddress?: string;

  @IsOptional()
  @IsString()
  shippingArea?: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  followUpDate?: string;

  @IsOptional()
  @IsString()
  statusReason?: string;

  @IsOptional()
  @IsString()
  paymentStatus?: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsNumber()
  deliveryCharge?: number;

  @IsOptional()
  @IsNumber()
  discount?: number;

  @IsOptional()
  @IsNumber()
  paidAmount?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  customerNote?: string;

  @IsOptional()
  @IsString()
  courierNote?: string;

  @IsOptional()
  @IsString()
  packingNote?: string;

  @IsOptional()
  @IsString()
  referenceNo?: string;

  @IsOptional()
  @IsBoolean()
  skipFollowup?: boolean;

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsOptional()
  @IsString()
  customerTag?: string;

  @IsOptional()
  @IsString()
  orderTag?: string;

  @IsOptional()
  @IsString()
  assignedAgentName?: string;

  @IsOptional()
  @IsString()
  assignedUserId?: string;

  @IsOptional()
  @IsString()
  pathaoCity?: string;

  @IsOptional()
  @IsString()
  pathaoZone?: string;

  @IsOptional()
  @IsString()
  pathaoArea?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined || value === ''
      ? value
      : Number(value),
  )
  @IsNumber()
  pathaoCityId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined || value === ''
      ? value
      : Number(value),
  )
  @IsNumber()
  pathaoZoneId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined || value === ''
      ? value
      : Number(value),
  )
  @IsNumber()
  pathaoAreaId?: number | null;

  @IsOptional()
  @IsString()
  carrybeeCity?: string;

  @IsOptional()
  @IsString()
  carrybeeZone?: string;

  @IsOptional()
  @IsString()
  carrybeeArea?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined || value === ''
      ? value
      : Number(value),
  )
  @IsNumber()
  carrybeeCityId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined || value === ''
      ? value
      : Number(value),
  )
  @IsNumber()
  carrybeeZoneId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined || value === ''
      ? value
      : Number(value),
  )
  @IsNumber()
  carrybeeAreaId?: number | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderLineDto)
  lineItems?: CreateOrderLineDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachmentNames?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachmentUrls?: string[];

  @IsOptional()
  @IsString()
  utmSource?: string;

  @IsOptional()
  @IsString()
  utmId?: string;

  @IsOptional()
  @IsString()
  utmContent?: string;

  @IsOptional()
  @IsString()
  utmCampaign?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined || value === ''
      ? value
      : Number(value),
  )
  @IsNumber()
  courierWeightKg?: number | null;

  @IsOptional()
  @IsString()
  courierDeliveryType?: 'normal' | 'express' | null;

  @IsOptional()
  @IsString()
  fulfillmentWarehouseId?: string | null;

  @IsOptional()
  @IsBoolean()
  quietFulfillmentDefault?: boolean;
}

class RoutingRuleDto {
  @IsOptional()
  @IsString()
  mode?: 'auto_split' | 'specific_member';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  teamIds?: string[];

  @IsOptional()
  @IsString()
  assigneeUserId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  disabledUserIds?: string[];
}

class StatusRoutingRuleDto extends RoutingRuleDto {
  @IsString()
  status!: string;
}

class RoutingConfigDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => RoutingRuleDto)
  orderRouting?: RoutingRuleDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RoutingRuleDto)
  courierRouting?: RoutingRuleDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StatusRoutingRuleDto)
  statusRules?: StatusRoutingRuleDto[];
}

class CustomerCreateSourceDto {
  @IsOptional()
  @IsString()
  value?: string;
}

function parseBoolQuery(value?: string): boolean | undefined {
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return undefined;
}

function optionalNumberQuery(value?: string): number | undefined {
  return value != null && value !== '' ? Number(value) : undefined;
}

/** Order list filters from the query string — shared by the list and its summaries. */
function parseOrderListFilters(
  q: Record<string, string | undefined>,
): OrderListFilterQuery {
  return {
    status: q.status as never,
    source: q.source as never,
    search: q.search,
    courier: q.courier as never,
    courierStatusSlug: q.courierStatusSlug,
    employee: q.employee,
    district: q.district,
    excludeDistrict: parseBoolQuery(q.excludeDistrict),
    excludeStatus: parseBoolQuery(q.excludeStatus),
    excludeSource: parseBoolQuery(q.excludeSource),
    excludeCourier: parseBoolQuery(q.excludeCourier),
    websiteStoreIds: q.websiteStoreIds,
    utmProperty: q.utmProperty,
    utmValue: q.utmValue,
    recoveredFromIncomplete: parseBoolQuery(q.recoveredFromIncomplete),
    tz: q.tz,
    paymentStatus: q.paymentStatus as never,
    product: q.product,
    productId: q.productId,
    amountMin: optionalNumberQuery(q.amountMin),
    amountMax: optionalNumberQuery(q.amountMax),
    pathaoCity: q.pathaoCity,
    pathaoZone: q.pathaoZone,
    noteStatus: q.noteStatus as 'all' | 'has_note' | 'no_note' | undefined,
    dateRange: q.dateRange as never,
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
    createdTimeFrom: q.createdTimeFrom,
    createdTimeTo: q.createdTimeTo,
    courierDateRange: q.courierDateRange as never,
    courierDateFrom: q.courierDateFrom,
    courierDateTo: q.courierDateTo,
    courierTimeFrom: q.courierTimeFrom,
    courierTimeTo: q.courierTimeTo,
    followUpDue: parseBoolQuery(q.followUpDue),
    staleHours: optionalNumberQuery(q.staleHours),
    repeatCustomer: parseBoolQuery(q.repeatCustomer),
    outcome: q.outcome as 'success' | 'returned' | 'cancelled' | undefined,
    courierSubmitFailed: parseBoolQuery(q.courierSubmitFailed),
    incompleteReason: q.incompleteReason,
    sortBy: q.sortBy as never,
    sortDir: q.sortDir as never,
  };
}

@ApiTags('CRM — Orders')
@Controller('crm/orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly payments: OrderPaymentsService,
    private readonly incomplete: IncompleteOrdersService,
    private readonly storage: ObjectStorageService,
    private readonly orderRealtime: OrderRealtimeService,
    private readonly orderPresence: OrderPresenceService,
    private readonly permissions: PermissionResolverService,
    private readonly courierLive: CourierLiveTrackingService,
  ) {}

  private actor(user: AuthUserPayload) {
    return actorFromUser(user);
  }

  private toCreateInput(body: CreateOrderDto): CreateOrderInput {
    return {
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      customerEmail: body.customerEmail,
      altMobile: body.altMobile,
      shippingAddress: body.shippingAddress,
      shippingArea: body.shippingArea ?? body.district ?? '',
      district: body.district,
      source: body.source as CreateOrderInput['source'],
      status: (body.status ?? 'pending') as CreateOrderInput['status'],
      followUpDate: body.followUpDate,
      statusReason: body.statusReason,
      paymentStatus: body.paymentStatus as CreateOrderInput['paymentStatus'],
      paymentMethod: body.paymentMethod,
      deliveryCharge: body.deliveryCharge ?? 0,
      discount: body.discount ?? 0,
      paidAmount: body.paidAmount,
      lineItems: body.lineItems,
      notes: body.notes,
      customerNote: body.customerNote,
      courierNote: body.courierNote,
      packingNote: body.packingNote,
      assignedAgentName: body.assignedAgentName,
      assignedUserId: body.assignedUserId,
      assignmentMode: body.assignmentMode,
      routingTeamIds: body.routingTeamIds,
      routingUserId: body.routingUserId,
      skipFollowup: body.skipFollowup,
      couponCode: body.couponCode,
      leadId: body.leadId,
      customerTag: body.customerTag,
      orderTag: body.orderTag,
      referenceNo: body.referenceNo,
      orderDate: body.orderDate,
      courierChargedToMe: body.courierChargedToMe,
      pathaoCity: body.pathaoCity,
      pathaoZone: body.pathaoZone,
      pathaoArea: body.pathaoArea,
      pathaoCityId: body.pathaoCityId,
      pathaoZoneId: body.pathaoZoneId,
      pathaoAreaId: body.pathaoAreaId,
      carrybeeCity: body.carrybeeCity,
      carrybeeZone: body.carrybeeZone,
      carrybeeArea: body.carrybeeArea,
      carrybeeCityId: body.carrybeeCityId,
      carrybeeZoneId: body.carrybeeZoneId,
      carrybeeAreaId: body.carrybeeAreaId,
      utmSource: body.utmSource,
      utmId: body.utmId,
      utmContent: body.utmContent,
      utmCampaign: body.utmCampaign,
      courierWeightKg: body.courierWeightKg,
      courierDeliveryType: body.courierDeliveryType,
      attachmentNames: body.attachmentNames,
      attachmentUrls: body.attachmentUrls,
    };
  }

  @Get('meta/form-options')
  @RequirePermissions('orders.view', 'orders.create')
  @ApiOperation({
    summary: 'Create-order dropdowns and defaults (org-configurable)',
  })
  formOptions(@CurrentUser() user: AuthUserPayload) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.getFormOptions(user.organizationId!, user.userId);
  }

  @Get('meta/status-transition-shortcuts')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary:
      'Statuses this user most often moves to from a given status (personal shortcuts)',
  })
  statusTransitionShortcuts(
    @CurrentUser() user: AuthUserPayload,
    @Query('fromStatus') fromStatus?: string,
    @Query('limit') limitRaw?: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    const limit = limitRaw ? Number(limitRaw) : undefined;
    return this.orders.getStatusTransitionShortcuts(
      user.organizationId!,
      user.userId,
      String(fromStatus ?? ''),
      { limit: Number.isFinite(limit) ? limit : undefined },
    );
  }

  @Get('meta/status-counts')
  @RequirePermissions('orders.view')
  @ApiOperation({ summary: 'Order counts by status for sidebar nav badges' })
  async statusCounts(@CurrentUser() user: AuthUserPayload) {
    this.orders.requireOrg(user.organizationId);
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    const counts = await this.orders.getNavStatusCounts(user.organizationId!, {
      visibleToUserId: acl.assignedOnly ? user.userId : undefined,
      allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
    });
    if (!acl.restricted) return counts;
    const byStatus: Record<string, number> = {};
    for (const [slug, count] of Object.entries(counts.byStatus)) {
      if (canAccessOrderSlug(acl, slug)) byStatus[slug] = count;
    }
    return {
      ...counts,
      byStatus,
      byIncompleteReason: canAccessOrderSlug(acl, 'incomplete')
        ? counts.byIncompleteReason
        : {},
    };
  }

  @Get('meta/agent-summary')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary:
      'Per-agent breakdown (status, value, upsell) of the orders the list filters select',
  })
  async agentSummary(
    @CurrentUser() user: AuthUserPayload,
    @Query() query: Record<string, string | undefined>,
  ) {
    this.orders.requireOrg(user.organizationId);
    const filters = await this.aclScopedListFilters(user, query);
    const teamView = await this.permissions.userHasPermission(user.userId, [
      'orders.assign',
      'reports.view',
    ]);
    return this.orders.agentSummary(user.organizationId!, {
      ...filters,
      groupBy: query.groupBy === 'logistic' ? 'logistic' : 'sales',
      self: teamView ? undefined : { userId: user.userId, name: user.name },
    });
  }

  @Sse('meta/realtime')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary: 'SSE stream for org order list / nav count updates',
  })
  realtime(@CurrentUser() user: AuthUserPayload): Observable<MessageEvent> {
    this.orders.requireOrg(user.organizationId);
    return this.orderRealtime.watchOrganization(user.organizationId!);
  }

  @Get('meta/presence')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary: 'Orders currently open by someone (soft lock snapshot)',
  })
  listPresence(@CurrentUser() user: AuthUserPayload) {
    this.orders.requireOrg(user.organizationId);
    return { items: this.orderPresence.listOpen(user.organizationId!) };
  }

  @Post(':id/presence')
  @RequirePermissions('orders.view')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Heartbeat — mark this user as viewing the order (soft lock)',
  })
  async heartbeatPresence(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    const facts = await this.orders.findOrderAccessFacts(
      user.organizationId!,
      id,
    );
    if (!facts) throw new BadRequestException('Order not found');
    const firstOpened = await this.orders.markMemberOpened(
      user.organizationId!,
      facts.id,
      {
        userId: user.userId,
        name: formatActorLabel(user.name, user.email),
      },
    );
    const snapshot = this.orderPresence.heartbeat(
      user.organizationId!,
      facts.id,
      {
        userId: user.userId,
        name: formatActorLabel(user.name, user.email),
      },
    );
    return { ...snapshot, firstOpened };
  }

  @Delete(':id/presence')
  @RequirePermissions('orders.view')
  @HttpCode(200)
  @ApiOperation({ summary: 'Leave order viewing presence (clear soft lock)' })
  async leavePresence(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    const facts = await this.orders.findOrderAccessFacts(
      user.organizationId!,
      id,
    );
    if (!facts) throw new BadRequestException('Order not found');
    return this.orderPresence.leave(
      user.organizationId!,
      facts.id,
      user.userId,
    );
  }

  @Post('bulk/follow-up')
  @RequirePermissions('orders.confirm', 'orders.create', 'orders.assign')
  @ApiOperation({
    summary:
      'Bulk set follow-up date: move orders to On Hold (promotes to Hold Followup on due date)',
  })
  async bulkFollowUp(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { orderIds?: string[]; followUpDate?: string; statusReason?: string },
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrdersAccess(user, body.orderIds ?? []);
    return this.orders.bulkSetFollowUp(
      user.organizationId!,
      body.orderIds ?? [],
      body.followUpDate ?? '',
      this.actor(user),
      body.statusReason,
    );
  }

  @Post('bulk')
  @RequirePermissions(
    'orders.confirm',
    'orders.create',
    'orders.assign',
    'orders.cancel',
  )
  @ApiOperation({ summary: 'Bulk order actions (status change, assign, …)' })
  async bulkAction(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: {
      action?: string;
      orderIds?: string[];
      status?: string;
      followUpDate?: string;
      statusReason?: string;
      employeeName?: string;
      employeeUserId?: string;
      employeeUserIds?: string[];
      courier?: string;
      fulfillmentWarehouseId?: string;
      confirmRemoteCancelled?: boolean;
      assignmentMode?: 'auto_split' | 'specific_member';
      routingTeamIds?: string[];
      routingUserId?: string;
    },
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrdersAccess(user, body.orderIds ?? []);
    return this.orders.bulkAction(
      user.organizationId!,
      {
        action: body.action ?? 'status_change',
        orderIds: body.orderIds ?? [],
        status: body.status,
        followUpDate: body.followUpDate,
        statusReason: body.statusReason,
        employeeName: body.employeeName,
        employeeUserId: body.employeeUserId,
        employeeUserIds: body.employeeUserIds,
        courier: body.courier,
        fulfillmentWarehouseId: body.fulfillmentWarehouseId,
        confirmRemoteCancelled: body.confirmRemoteCancelled,
        assignmentMode: body.assignmentMode,
        routingTeamIds: body.routingTeamIds,
        routingUserId: body.routingUserId,
      },
      this.actor(user),
    );
  }

  @Get('meta/routing-config')
  @RequirePermissions(
    'orders.assign',
    'settings.manage',
    'orders.confirm',
    'courier.manage',
  )
  @ApiOperation({
    summary: 'Get org default routing config for order/courier assignment',
  })
  getRoutingConfig(@CurrentUser() user: AuthUserPayload) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.getRoutingConfig(user.organizationId!);
  }

  @Patch('meta/routing-config')
  @RequirePermissions('orders.assign', 'settings.manage')
  @ApiOperation({
    summary: 'Update org default routing config for order/courier assignment',
  })
  updateRoutingConfig(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: RoutingConfigDto,
  ) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.updateRoutingConfig(user.organizationId!, {
      orderRouting: body.orderRouting
        ? {
            mode: body.orderRouting.mode ?? 'auto_split',
            teamIds: body.orderRouting.teamIds ?? [],
            assigneeUserId: body.orderRouting.assigneeUserId,
            disabledUserIds: body.orderRouting.disabledUserIds ?? [],
          }
        : undefined,
      courierRouting: body.courierRouting
        ? {
            mode: body.courierRouting.mode ?? 'auto_split',
            teamIds: body.courierRouting.teamIds ?? [],
            assigneeUserId: body.courierRouting.assigneeUserId,
            disabledUserIds: body.courierRouting.disabledUserIds ?? [],
          }
        : undefined,
      statusRules: body.statusRules?.map((rule) => ({
        status: rule.status,
        mode: rule.mode ?? 'auto_split',
        teamIds: rule.teamIds ?? [],
        assigneeUserId: rule.assigneeUserId,
        disabledUserIds: rule.disabledUserIds ?? [],
      })),
    });
  }

  @Patch('meta/customer-create-source')
  @RequirePermissions('orders.create', 'settings.manage')
  @ApiOperation({
    summary:
      'Default order source when creating an order from a customer record',
  })
  setCustomerCreateSource(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: CustomerCreateSourceDto,
  ) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.setCustomerCreateSource(
      user.organizationId!,
      body.value ?? '',
    );
  }

  @Get('meta/form-options/manage')
  @RequirePermissions('orders.create', 'settings.manage')
  @ApiOperation({ summary: 'List form options for settings CRUD' })
  listFormOptions(
    @CurrentUser() user: AuthUserPayload,
    @Query('kind') kind?: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.listFormOptionRows(user.organizationId!, kind);
  }

  @Post('meta/form-options')
  @RequirePermissions('orders.create', 'settings.manage')
  @ApiOperation({ summary: 'Create form option' })
  createFormOption(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: { kind: string; value?: string; label: string; sortOrder?: number },
  ) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.createFormOption(user.organizationId!, body);
  }

  @Post('meta/statuses/ensure')
  @RequirePermissions('orders.create', 'orders.confirm', 'settings.manage')
  @ApiOperation({
    summary:
      'Ensure a status exists in org form options (ops + settings can call)',
  })
  ensureStatus(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { value?: string; label?: string },
  ) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.ensureStatusFormOption(user.organizationId!, {
      value: body.value ?? '',
      label: body.label,
    });
  }

  @Patch('meta/form-options/:id')
  @RequirePermissions('orders.create', 'settings.manage')
  @ApiOperation({ summary: 'Update form option' })
  updateFormOption(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body()
    body: {
      label?: string;
      value?: string;
      sortOrder?: number;
      isActive?: boolean;
    },
  ) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.updateFormOption(user.organizationId!, id, body);
  }

  @Delete('meta/form-options/:id')
  @RequirePermissions('orders.create', 'settings.manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete form option' })
  async deleteFormOption(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.orders.deleteFormOption(user.organizationId!, id);
  }

  @Get('meta/customer-lookup')
  @RequirePermissions('orders.view', 'orders.create')
  @ApiOperation({
    summary: 'Lookup customer profile by phone from past orders',
  })
  customerLookup(
    @CurrentUser() user: AuthUserPayload,
    @Query('phone') phone?: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.lookupCustomer(user.organizationId!, phone ?? '');
  }

  @Get('check-duplicate')
  @RequirePermissions('orders.view', 'orders.create')
  @ApiOperation({
    summary: 'Check duplicate order by phone (optional 72h window + products)',
  })
  checkDuplicate(
    @CurrentUser() user: AuthUserPayload,
    @Query('phone') phone?: string,
    @Query('windowHours') windowHoursRaw?: string,
    @Query('productIds') productIdsRaw?: string | string[],
  ) {
    this.orders.requireOrg(user.organizationId);
    const windowHours = windowHoursRaw ? Number(windowHoursRaw) : undefined;
    const productIds = Array.isArray(productIdsRaw)
      ? productIdsRaw
      : typeof productIdsRaw === 'string' && productIdsRaw.trim()
        ? productIdsRaw
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : undefined;
    return this.orders.checkDuplicate(user.organizationId!, phone ?? '', {
      windowHours: Number.isFinite(windowHours) ? windowHours : undefined,
      productIds,
    });
  }

  @Get('scan-lookup')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary: 'Find an order from a scanned barcode (order number, or legacy mobile)',
  })
  async scanLookup(
    @CurrentUser() user: AuthUserPayload,
    @Query('code') code?: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    const result = await this.orders.lookupScanCode(
      user.organizationId!,
      code ?? '',
    );
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    if (!acl.restricted) return result;
    return {
      orders: result.orders.filter((order) =>
        canAccessOrderSlug(acl, order.status),
      ),
    };
  }

  @Get('by-phone')
  @RequirePermissions('orders.view')
  @ApiOperation({ summary: 'List orders for a customer phone (history)' })
  async listByPhone(
    @CurrentUser() user: AuthUserPayload,
    @Query('phone') phone?: string,
    @Query('exclude') exclude?: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    // Phone lookup is intentional discovery — status ACL only, not assignee.
    return this.orders.listByPhone(
      user.organizationId!,
      phone ?? '',
      exclude,
      orderAccessWhere(acl, user.userId, { enforceAssigned: false }),
    );
  }

  @Get(':idOrNumber/courier')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary:
      'Courier progress for an order (status-derived until booking live)',
  })
  async courierTracking(
    @CurrentUser() user: AuthUserPayload,
    @Param('idOrNumber') idOrNumber: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, idOrNumber);
    return this.orders.getCourierTracking(user.organizationId!, idOrNumber);
  }

  @Get(':idOrNumber/courier/live')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary: 'Live parcel tracking from Pathao / Carrybee (read-only)',
  })
  async courierLiveTracking(
    @CurrentUser() user: AuthUserPayload,
    @Param('idOrNumber') idOrNumber: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, idOrNumber);
    return this.courierLive.getLiveTracking(user.organizationId!, idOrNumber);
  }

  @Get()
  @RequirePermissions('orders.view')
  @ApiOperation({ summary: 'List orders' })
  async list(
    @CurrentUser() user: AuthUserPayload,
    @Query() query: Record<string, string | undefined>,
  ) {
    this.orders.requireOrg(user.organizationId);
    const filters = await this.aclScopedListFilters(user, query);
    return this.orders.list(user.organizationId!, {
      ...filters,
      page: Number(query.page ?? 1) || 1,
      pageSize: Number(query.pageSize ?? 20) || 20,
      part:
        query.part === 'rows' || query.part === 'summary'
          ? query.part
          : undefined,
    });
  }

  private async aclScopedListFilters(
    user: AuthUserPayload,
    query: Record<string, string | undefined>,
  ): Promise<OrderListFilterQuery> {
    const filters = parseOrderListFilters(query);
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    if (filters.status && !canAccessOrderSlug(acl, filters.status)) {
      throw new ForbiddenException(
        'You do not have access to this order status',
      );
    }
    return {
      ...filters,
      allowedStatusSlugs: acl.restricted ? acl.allowedSlugs : undefined,
      // Queues stay "my orders"; search/lookup can find anyone's order.
      visibleToUserId:
        acl.assignedOnly && !isOrderLookupSearch(filters.search)
          ? user.userId
          : undefined,
    };
  }

  /**
   * Status ACL for one order. Assigned-only is queue-scoped — agents may open
   * and work orders found by phone / order # / search within allowed statuses.
   */
  private async assertOrderAccess(user: AuthUserPayload, idOrNumber: string) {
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    if (!acl.restricted) return;
    const facts = await this.orders.findOrderAccessFacts(
      user.organizationId!,
      idOrNumber,
    );
    if (
      facts &&
      !canAccessOrder(acl, user.userId, facts, { enforceAssigned: false })
    ) {
      throw new ForbiddenException('You do not have access to this order');
    }
  }

  private async assertOrdersAccess(user: AuthUserPayload, ids: string[]) {
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    if (!acl.restricted) return;
    if (!ids.length) return;
    const rows = await this.orders.findOrdersAccessFacts(
      user.organizationId!,
      ids,
    );
    const blocked = rows.filter(
      (row) =>
        !canAccessOrder(acl, user.userId, row, { enforceAssigned: false }),
    );
    if (blocked.length) {
      throw new ForbiddenException(
        `You do not have access to ${blocked.length} of the selected orders`,
      );
    }
  }

  @Get('payments')
  @RequirePermissions('orders.view')
  @ApiOperation({ summary: 'List order payment ledger rows' })
  async listPayments(
    @CurrentUser() user: AuthUserPayload,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('method') method?: string,
    @Query('dateRange') dateRange?: string,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '20',
  ) {
    this.orders.requireOrg(user.organizationId);
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    return this.payments.list(
      user.organizationId!,
      {
        search,
        status: status as never,
        method: method as never,
        dateRange: dateRange as never,
        page: Number(page) || 1,
        pageSize: Number(pageSize) || 20,
      },
      orderAccessWhere(acl, user.userId),
    );
  }

  @Post('payments/:paymentId/reconcile')
  @RequirePermissions('orders.confirm', 'orders.create', 'orders.assign')
  @ApiOperation({ summary: 'Reconcile payment — mark order fully paid' })
  async reconcilePayment(
    @CurrentUser() user: AuthUserPayload,
    @Param('paymentId') paymentId: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    const orderId = await this.payments.findOrderIdForPayment(
      user.organizationId!,
      paymentId,
    );
    if (orderId) await this.assertOrderAccess(user, orderId);
    return this.payments.reconcile(
      user.organizationId!,
      paymentId,
      actorFromUser(user),
    );
  }

  @Post(':id/payments')
  @RequirePermissions('orders.confirm', 'orders.create', 'orders.assign')
  @ApiOperation({ summary: 'Record a collection against an order' })
  async recordPayment(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: { amount?: number; method?: string; note?: string },
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.payments.recordCollection(
      user.organizationId!,
      id,
      {
        amount: Number(body.amount),
        method: body.method,
        note: body.note,
      },
      actorFromUser(user),
    );
  }

  private async assertIncompleteAccess(user: AuthUserPayload) {
    const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
    if (!canAccessOrderSlug(acl, INCOMPLETE_ORDER_STATUS)) {
      throw new ForbiddenException(
        'You do not have access to Incomplete orders',
      );
    }
  }

  @Get('incomplete/report')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary: 'Incomplete funnel for a Dhaka date range (from/to YYYY-MM-DD)',
  })
  async incompleteReport(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('websiteStoreIds') websiteStoreIds?: string,
    @Query('timeFrom') timeFrom?: string,
    @Query('timeTo') timeTo?: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertIncompleteAccess(user);
    return this.incomplete.report(
      user.organizationId!,
      { from, to, timeFrom, timeTo },
      (websiteStoreIds ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    );
  }

  @Get('incomplete/settings')
  @RequirePermissions('orders.view', 'settings.manage')
  @ApiOperation({ summary: 'Incomplete conversion rules and website status names' })
  async incompleteSettings(@CurrentUser() user: AuthUserPayload) {
    this.orders.requireOrg(user.organizationId);
    return this.incomplete.getSettings(user.organizationId!);
  }

  @Put('incomplete/settings')
  @RequirePermissions('settings.manage')
  @ApiOperation({
    summary: 'Choose which statuses are not a conversion, and name website statuses',
  })
  async updateIncompleteSettings(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.orders.requireOrg(user.organizationId);
    return this.incomplete.updateSettings(user.organizationId!, body);
  }

  @Get('incomplete/sync')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary: 'Whether "Sync from Woo" is possible (REST keys present)',
  })
  async incompleteSyncStatus(@CurrentUser() user: AuthUserPayload) {
    this.orders.requireOrg(user.organizationId);
    await this.assertIncompleteAccess(user);
    return this.incomplete.syncStatus(user.organizationId!);
  }

  @Post('incomplete/sync')
  @HttpCode(200)
  @RequirePermissions('orders.create')
  @ApiOperation({
    summary:
      'Pull recently modified WooCommerce orders (missed webhooks, live CIP edits)',
  })
  async incompleteSync(@CurrentUser() user: AuthUserPayload) {
    this.orders.requireOrg(user.organizationId);
    await this.assertIncompleteAccess(user);
    return this.incomplete.syncFromWoo(user.organizationId!);
  }

  @Post('incomplete/bulk-delete')
  @HttpCode(200)
  @RequirePermissions('orders.cancel')
  @ApiOperation({
    summary: 'Move selected Incomplete orders to the recycle bin',
  })
  async incompleteBulkDelete(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: BulkDeleteIncompleteDto,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertIncompleteAccess(user);
    const parsed = bulkDeleteIncompletePayloadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Select 1–200 orders',
      );
    }
    await this.assertOrdersAccess(user, parsed.data.ids);
    return this.orders.bulkDeleteIncomplete(
      user.organizationId!,
      parsed.data.ids,
      this.actor(user),
    );
  }

  @Get(':idOrNumber')
  @RequirePermissions('orders.view')
  @ApiOperation({ summary: 'Get order by ID or order number' })
  async get(
    @CurrentUser() user: AuthUserPayload,
    @Param('idOrNumber') idOrNumber: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, idOrNumber);
    return this.orders.getByIdOrNumber(user.organizationId!, idOrNumber);
  }

  @Post()
  @RequirePermissions('orders.create')
  @ApiOperation({ summary: 'Create order' })
  create(@CurrentUser() user: AuthUserPayload, @Body() body: CreateOrderDto) {
    this.orders.requireOrg(user.organizationId);
    return this.orders.create(
      user.organizationId!,
      this.toCreateInput(body),
      this.actor(user),
    );
  }

  @Post('attachments')
  @RequirePermissions('orders.create')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: 'Upload order attachment (before create)' })
  async uploadAttachment(
    @CurrentUser() user: AuthUserPayload,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 })],
        fileIsRequired: true,
      }),
    )
    file: Express.Multer.File,
  ) {
    this.orders.requireOrg(user.organizationId);
    return this.storage.uploadOrderAttachment(user.organizationId!, {
      buffer: file.buffer,
      mimetype: file.mimetype,
      size: file.size,
      originalname: file.originalname,
    });
  }

  @Post(':id/courier/pathao/book')
  @RequirePermissions('courier.manage', 'orders.confirm')
  @ApiOperation({
    summary: 'Book order with Pathao (org Settings credentials)',
  })
  async bookPathao(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.bookWithPathao(
      user.organizationId!,
      id,
      this.actor(user),
    );
  }

  @Post(':id/courier/pathao/sync')
  @RequirePermissions('courier.manage', 'orders.view', 'orders.confirm')
  @ApiOperation({ summary: 'Refresh Pathao courier status (Short Info)' })
  async syncPathao(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.syncPathaoStatus(user.organizationId!, id);
  }

  @Post(':id/courier/carrybee/book')
  @RequirePermissions('courier.manage', 'orders.confirm')
  @ApiOperation({
    summary: 'Book order with Carrybee (org Settings credentials)',
  })
  async bookCarrybee(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.bookWithCarrybee(
      user.organizationId!,
      id,
      this.actor(user),
    );
  }

  @Post(':id/courier/carrybee/sync')
  @RequirePermissions('courier.manage', 'orders.view', 'orders.confirm')
  @ApiOperation({ summary: 'Refresh Carrybee courier status' })
  async syncCarrybee(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.syncCarrybeeStatus(user.organizationId!, id);
  }

  @Post(':id/courier/cancel')
  @RequirePermissions('courier.manage', 'orders.cancel', 'orders.confirm')
  @ApiOperation({
    summary:
      'Cancel Pathao/Carrybee consignment for this order and clear local courier link',
  })
  async cancelCourier(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body?: { reason?: string },
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.cancelCourierShipment(
      user.organizationId!,
      id,
      this.actor(user),
      body?.reason?.trim() || 'Cancelled from CRM',
    );
  }

  @Post(':id/courier/unlink')
  @RequirePermissions('courier.manage', 'orders.cancel', 'orders.confirm')
  @ApiOperation({
    summary:
      'Unlink courier: tries remote cancel first; force-clear with confirmRemoteCancelled when already cancelled in panel',
  })
  async unlinkCourier(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body?: { confirmRemoteCancelled?: boolean },
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.unlinkCourierShipment(
      user.organizationId!,
      id,
      this.actor(user),
      { confirmRemoteCancelled: Boolean(body?.confirmRemoteCancelled) },
    );
  }

  @Post(':id/return-lines')
  @RequirePermissions('orders.confirm', 'orders.cancel', 'orders.create')
  @ApiOperation({
    summary: 'Record partial/full line returns and restock returned qty',
  })
  async returnLines(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: { lines?: Array<{ lineItemId?: string; quantity?: number }> },
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.returnLines(
      user.organizationId!,
      id,
      {
        lines: (body.lines ?? [])
          .filter((l) => l.lineItemId && l.quantity)
          .map((l) => ({
            lineItemId: String(l.lineItemId),
            quantity: Number(l.quantity),
          })),
      },
      this.actor(user),
    );
  }

  @Get(':id/activities')
  @RequirePermissions('orders.view')
  @ApiOperation({
    summary: 'Paginated Activity (newest first). Use before= for next page.',
  })
  async listActivities(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    const parsedLimit = limit ? Number.parseInt(limit, 10) : 5;
    return this.orders.listTimeline(user.organizationId!, id, {
      before: before?.trim() || undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : 5,
    });
  }

  @Post(':id/activities')
  @RequirePermissions(
    'orders.view',
    'orders.create',
    'orders.confirm',
    'orders.cancel',
    'orders.assign',
  )
  @ApiOperation({
    summary:
      'Record a detail-page client action in Activity (WhatsApp, print, phone copy)',
  })
  async recordActivity(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    const parsed = recordOrderActivityPayloadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Invalid activity payload',
      );
    }
    return this.orders.recordClientActivity(
      user.organizationId!,
      id,
      parsed.data.action,
      this.actor(user),
      parsed.data.description,
    );
  }

  @Patch(':id')
  @RequirePermissions(
    'orders.create',
    'orders.confirm',
    'orders.cancel',
    'orders.assign',
  )
  @ApiOperation({ summary: 'Update order fields and/or status' })
  async update(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: UpdateOrderDto,
  ) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.update(
      user.organizationId!,
      id,
      body as Parameters<OrdersService['update']>[2],
      this.actor(user),
    );
  }

  @Delete(':id')
  @RequirePermissions('orders.cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Soft-delete order (recycle bin + restock if needed)',
  })
  async remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.orders.requireOrg(user.organizationId);
    await this.assertOrderAccess(user, id);
    return this.orders.softDelete(user.organizationId!, id, this.actor(user));
  }
}
