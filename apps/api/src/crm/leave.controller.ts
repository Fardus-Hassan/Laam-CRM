import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  adjustLeaveWithoutPayPayloadSchema,
  bulkReviewLeaveRequestsPayloadSchema,
  createLeaveRequestForEmployeePayloadSchema,
  createLeaveRequestPayloadSchema,
  createLeaveTypePayloadSchema,
  createOrgHolidayPayloadSchema,
  leaveDayOptionsQuerySchema,
  previewLeaveDaysPayloadSchema,
  updateLeaveLwpSettingsPayloadSchema,
  updateLeaveRequestPayloadSchema,
  updateOrgHolidayPayloadSchema,
  listLeaveBalancesQuerySchema,
  listLeaveRequestsQuerySchema,
  reviewLeaveRequestPayloadSchema,
  updateLeaveBalanceEntitlementPayloadSchema,
  updateLeaveTypePayloadSchema,
} from '@laam/types';
import type { Response } from 'express';
import { memoryStorage } from 'multer';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { LeaveService } from './leave.service';
import { ObjectStorageService } from './object-storage.service';

function parseBody<T>(schema: { parse: (data: unknown) => T }, body: unknown): T {
  return schema.parse(body);
}

@ApiTags('CRM — Leave')
@Controller('crm/leave')
export class LeaveController {
  constructor(
    private readonly leave: LeaveService,
    private readonly storage: ObjectStorageService,
  ) {}

  @Get('types')
  @RequirePermissions('leave.self', 'leave.view', 'leave.manage')
  listTypes(
    @CurrentUser() user: AuthUserPayload,
    @Query('audience') audience?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listTypes(user.organizationId!, {
      audience: audience === 'employee' ? 'employee' : 'hr',
    });
  }

  @Get('lwp-settings')
  @RequirePermissions('leave.manage', 'leave.view', 'leave.self')
  getLwpSettings(@CurrentUser() user: AuthUserPayload) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.getLwpSettings(user.organizationId!);
  }

  @Put('lwp-settings')
  @RequirePermissions('leave.manage')
  updateLwpSettings(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.updateLwpSettings(
      user.organizationId!,
      parseBody(updateLeaveLwpSettingsPayloadSchema, body),
    );
  }

  @Get('employees/:employeeId/lwp-cut-estimate')
  @RequirePermissions('leave.manage', 'leave.view', 'leave.self')
  estimateLwpCut(
    @CurrentUser() user: AuthUserPayload,
    @Param('employeeId') employeeId: string,
    @Query('days') days?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    const unpaidDays = Number(days ?? 0);
    if (!Number.isFinite(unpaidDays) || unpaidDays < 0) {
      throw new BadRequestException('days must be a non-negative number');
    }
    return this.leave.estimateLwpCutForEmployee(
      user.organizationId!,
      employeeId,
      unpaidDays,
    );
  }

  @Post('types')
  @RequirePermissions('leave.manage')
  createType(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.createType(
      user.organizationId!,
      parseBody(createLeaveTypePayloadSchema, body),
      user.userId,
    );
  }

  @Put('types/:id')
  @RequirePermissions('leave.manage')
  updateType(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.updateType(
      user.organizationId!,
      id,
      parseBody(updateLeaveTypePayloadSchema, body),
      user.userId,
    );
  }

  @Delete('types/:id')
  @RequirePermissions('leave.manage')
  async deleteType(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.leave.requireOrg(user.organizationId);
    await this.leave.deleteType(user.organizationId!, id, user.userId);
    return { ok: true };
  }

  @Get('balances')
  @RequirePermissions('leave.view', 'leave.manage')
  listBalances(
    @CurrentUser() user: AuthUserPayload,
    @Query('employeeId') employeeId?: string,
    @Query('year') year?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    const query = listLeaveBalancesQuerySchema.parse({
      employeeId: employeeId || undefined,
      year: year || undefined,
      q: q?.trim() || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
    });
    return this.leave.listBalances(user.organizationId!, {
      ...query,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 50,
      actorUserId: user.userId,
    });
  }

  @Get('balances/summary')
  @RequirePermissions('leave.view', 'leave.manage')
  balancesSummary(
    @CurrentUser() user: AuthUserPayload,
    @Query('year') year?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.balancesSummary(user.organizationId!, {
      year: year ? Number(year) : undefined,
      actorUserId: user.userId,
    });
  }

  @Put('balances/:id')
  @RequirePermissions('leave.manage')
  updateBalanceEntitlement(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    const payload = parseBody(updateLeaveBalanceEntitlementPayloadSchema, body);
    return this.leave.updateBalanceEntitlement(
      user.organizationId!,
      id,
      payload.entitledDays,
      user.userId,
    );
  }

  @Get('me/balances')
  @RequirePermissions('leave.self')
  myBalances(@CurrentUser() user: AuthUserPayload) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listMyBalances(user.organizationId!, user.userId);
  }

  @Get('me/application-context')
  @RequirePermissions('leave.self')
  @ApiOperation({
    summary: 'Autofill context for the digital leave application form',
  })
  applicationContext(@CurrentUser() user: AuthUserPayload) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.getApplicationContext(
      user.organizationId!,
      user.userId,
    );
  }

  @Get('day-options')
  @RequirePermissions('leave.self', 'leave.view', 'leave.manage')
  @ApiOperation({
    summary:
      'Leave calendar days for one employee, including roster-board shifts on weekends and holidays',
  })
  leaveDayOptions(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.leaveDayOptions(
      user.organizationId!,
      user.userId,
      parseBody(leaveDayOptionsQuerySchema, {
        from: from?.trim(),
        to: to?.trim(),
        employeeId: employeeId?.trim() || undefined,
      }),
    );
  }

  @Post('preview-days')
  @RequirePermissions('leave.self', 'leave.view', 'leave.manage')
  @ApiOperation({
    summary:
      'Preview working leave days for picked dates (roster offs + holidays)',
  })
  previewLeaveDays(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.previewLeaveDays(
      user.organizationId!,
      user.userId,
      parseBody(previewLeaveDaysPayloadSchema, body),
    );
  }

  @Get('requests/export')
  @RequirePermissions('leave.view', 'leave.manage')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportRequests(
    @CurrentUser() user: AuthUserPayload,
    @Res() res: Response,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    const csv = await this.leave.exportRequestsCsv(user.organizationId!, {
      status: status || undefined,
      employeeId: employeeId || undefined,
      actorUserId: user.userId,
    });
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="leave-requests-${Date.now()}.csv"`,
    );
    res.send(csv);
  }

  @Get('inbox/queue')
  @RequirePermissions('leave.view', 'leave.manage')
  inboxQueue(@CurrentUser() user: AuthUserPayload) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.getInboxQueue(user.organizationId!, user.userId);
  }

  @Get('requests')
  @RequirePermissions('leave.view', 'leave.manage')
  listRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    const query = listLeaveRequestsQuerySchema.parse({
      status: status || undefined,
      employeeId: employeeId || undefined,
      q: q?.trim() || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
      from: from || undefined,
      to: to || undefined,
    });
    return this.leave.listRequests(user.organizationId!, {
      ...query,
      actorUserId: user.userId,
    });
  }

  @Post('requests')
  @RequirePermissions('leave.manage')
  createForEmployee(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    const payload = parseBody(createLeaveRequestForEmployeePayloadSchema, body);
    const { employeeId, ...rest } = payload;
    return this.leave.createRequest(
      user.organizationId!,
      user.userId,
      employeeId,
      rest,
    );
  }

  @Put('requests/:id')
  @RequirePermissions('leave.manage')
  updateForEmployee(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.updatePendingRequest(
      user.organizationId!,
      user.userId,
      id,
      parseBody(updateLeaveRequestPayloadSchema, body),
    );
  }

  @Post('requests/bulk-review')
  @RequirePermissions('leave.manage')
  bulkReview(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.bulkReviewRequests(
      user.organizationId!,
      user.userId,
      parseBody(bulkReviewLeaveRequestsPayloadSchema, body),
    );
  }

  @Post('attachments')
  @RequirePermissions('leave.self', 'leave.view', 'leave.manage')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadAttachment(
    @CurrentUser() user: AuthUserPayload,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    this.leave.requireOrg(user.organizationId);
    if (!file) throw new BadRequestException('file is required');
    return this.storage.uploadLeaveAttachment(user.organizationId!, {
      buffer: file.buffer,
      mimetype: file.mimetype,
      originalname: file.originalname,
      size: file.size,
    });
  }

  @Get('me/requests')
  @RequirePermissions('leave.self')
  myRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listMyRequests(user.organizationId!, user.userId, {
      status: status || undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Post('me/requests')
  @RequirePermissions('leave.self')
  createMyRequest(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.createMyRequest(
      user.organizationId!,
      user.userId,
      parseBody(createLeaveRequestPayloadSchema, body),
    );
  }

  @Put('me/requests/:id')
  @RequirePermissions('leave.self')
  updateMyRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.updateMyRequest(
      user.organizationId!,
      user.userId,
      id,
      parseBody(updateLeaveRequestPayloadSchema, body),
    );
  }

  @Post('me/requests/:id/cancel')
  @RequirePermissions('leave.self')
  cancelMyRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.cancelMyRequest(user.organizationId!, user.userId, id);
  }

  @Post('requests/:id/approve')
  @RequirePermissions('leave.manage', 'leave.view')
  approve(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.reviewRequest(
      user.organizationId!,
      id,
      user.userId,
      'approved',
      parseBody(reviewLeaveRequestPayloadSchema, body ?? {}),
    );
  }

  @Post('requests/:id/reject')
  @RequirePermissions('leave.manage', 'leave.view')
  reject(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.reviewRequest(
      user.organizationId!,
      id,
      user.userId,
      'rejected',
      parseBody(reviewLeaveRequestPayloadSchema, body ?? {}),
    );
  }

  @Post('requests/:id/revoke')
  @RequirePermissions('leave.manage')
  revoke(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.revokeApprovedRequest(
      user.organizationId!,
      id,
      user.userId,
      parseBody(reviewLeaveRequestPayloadSchema, body ?? {}),
    );
  }

  @Post('requests/:id/adjust-lwp')
  @RequirePermissions('leave.manage')
  @ApiOperation({ summary: 'Adjust LWP on an approved leave (rebalances used)' })
  adjustLwp(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.adjustApprovedWithoutPay(
      user.organizationId!,
      id,
      user.userId,
      parseBody(adjustLeaveWithoutPayPayloadSchema, body),
    );
  }

  @Get('holidays')
  @RequirePermissions(
    'leave.self',
    'leave.view',
    'leave.manage',
    'attendance.self',
    'attendance.view',
    'attendance.manage',
  )
  listHolidays(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listHolidays(user.organizationId!, {
      from: from || undefined,
      to: to || undefined,
    });
  }

  @Post('holidays')
  @RequirePermissions('leave.manage')
  createHoliday(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.createHoliday(
      user.organizationId!,
      parseBody(createOrgHolidayPayloadSchema, body),
      user.userId,
    );
  }

  @Put('holidays/:id')
  @RequirePermissions('leave.manage')
  updateHoliday(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.updateHoliday(
      user.organizationId!,
      id,
      parseBody(updateOrgHolidayPayloadSchema, body),
      user.userId,
    );
  }

  @Delete('holidays/:id')
  @RequirePermissions('leave.manage')
  deleteHoliday(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.deleteHoliday(user.organizationId!, id, user.userId);
  }

  @Get('activities')
  @RequirePermissions('leave.view', 'leave.manage')
  listActivities(
    @CurrentUser() user: AuthUserPayload,
    @Query('leaveRequestId') leaveRequestId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('take') take?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    const parsedPage = page ? Number(page) : undefined;
    const parsedPageSize = pageSize
      ? Number(pageSize)
      : take
        ? Number(take)
        : undefined;
    return this.leave.listActivities(user.organizationId!, {
      leaveRequestId: leaveRequestId?.trim() || undefined,
      page:
        parsedPage != null && Number.isFinite(parsedPage) && parsedPage >= 1
          ? Math.floor(parsedPage)
          : undefined,
      pageSize:
        parsedPageSize != null &&
        Number.isFinite(parsedPageSize) &&
        parsedPageSize >= 1
          ? Math.floor(parsedPageSize)
          : undefined,
      actorUserId: user.userId,
    });
  }

  @Get('me/calendar')
  @RequirePermissions('leave.self')
  myCalendar(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('leaveTypeId') leaveTypeId?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    if (!from?.trim() || !to?.trim()) {
      throw new BadRequestException('from and to are required (YYYY-MM-DD)');
    }
    return this.leave.myCalendar(
      user.organizationId!,
      user.userId,
      from.trim(),
      to.trim(),
      { leaveTypeId: leaveTypeId || undefined },
    );
  }

  @Get('off-today')
  @RequirePermissions('leave.view', 'leave.manage')
  offToday(@CurrentUser() user: AuthUserPayload) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.getOffToday(user.organizationId!, user.userId);
  }

  @Get('calendar')
  @RequirePermissions('leave.view', 'leave.manage')
  calendar(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
    @Query('leaveTypeId') leaveTypeId?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    if (!from?.trim() || !to?.trim()) {
      throw new BadRequestException('from and to are required (YYYY-MM-DD)');
    }
    return this.leave.calendar(user.organizationId!, from.trim(), to.trim(), {
      employeeId: employeeId || undefined,
      leaveTypeId: leaveTypeId || undefined,
      actorUserId: user.userId,
    });
  }
}
