import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  createStaffProductPurchasePayloadSchema,
  listStaffProductPurchasesQuerySchema,
  updateStaffProductPurchasePayloadSchema,
} from '@laam/types';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { StaffProductPurchaseService } from './staff-product-purchase.service';

function parseBody<T>(schema: { parse: (data: unknown) => T }, body: unknown): T {
  return schema.parse(body);
}

@ApiTags('CRM — Staff product purchases')
@Controller('crm/payroll/staff-purchases')
export class StaffProductPurchaseController {
  constructor(private readonly purchases: StaffProductPurchaseService) {}

  @Get('queue')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  queue(@CurrentUser() user: AuthUserPayload) {
    this.purchases.requireOrg(user.organizationId);
    return this.purchases.getDraftQueue(user.organizationId!);
  }

  @Get()
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  list(
    @CurrentUser() user: AuthUserPayload,
    @Query('yearMonth') yearMonth?: string,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.purchases.requireOrg(user.organizationId);
    const query = listStaffProductPurchasesQuerySchema.parse({
      yearMonth: yearMonth || undefined,
      employeeId: employeeId || undefined,
      status: status || undefined,
      q: q || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
    });
    return this.purchases.list(user.organizationId!, {
      ...query,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 50,
    });
  }

  @Get(':id')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  get(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.purchases.requireOrg(user.organizationId);
    return this.purchases.get(user.organizationId!, id);
  }

  @Post()
  @RequirePermissions('payroll.manage', 'attendance.manage')
  create(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.purchases.requireOrg(user.organizationId);
    return this.purchases.create(
      user.organizationId!,
      parseBody(createStaffProductPurchasePayloadSchema, body),
      { userId: user.userId },
    );
  }

  @Put(':id')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  update(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.purchases.requireOrg(user.organizationId);
    return this.purchases.update(
      user.organizationId!,
      id,
      parseBody(updateStaffProductPurchasePayloadSchema, body),
    );
  }

  @Patch(':id/approve')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  approve(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.purchases.requireOrg(user.organizationId);
    return this.purchases.approve(user.organizationId!, id, {
      userId: user.userId,
    });
  }

  @Patch(':id/cancel')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  cancel(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.purchases.requireOrg(user.organizationId);
    return this.purchases.cancel(user.organizationId!, id);
  }
}
