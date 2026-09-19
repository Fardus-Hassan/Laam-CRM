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
import { ApiTags } from '@nestjs/swagger';
import {
  bulkReviewLeaveRequestsPayloadSchema,
  createLeaveRequestForEmployeePayloadSchema,
  createLeaveRequestPayloadSchema,
  createLeaveTypePayloadSchema,
  createOrgHolidayPayloadSchema,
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
  @RequirePermissions(
    'leave.view',
    'leave.manage',
    'dashboard.view',
    'attendance.view',
    'attendance.manage',
  )
  listTypes(@CurrentUser() user: AuthUserPayload) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listTypes(user.organizationId!);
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

  @Get('balances')
  @RequirePermissions('leave.view', 'leave.manage')
  listBalances(
    @CurrentUser() user: AuthUserPayload,
    @Query('employeeId') employeeId?: string,
    @Query('year') year?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listBalances(user.organizationId!, {
      employeeId: employeeId || undefined,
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
  @RequirePermissions(
    'leave.view',
    'leave.manage',
    'dashboard.view',
    'attendance.view',
  )
  myBalances(@CurrentUser() user: AuthUserPayload) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listMyBalances(user.organizationId!, user.userId);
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

  @Get('requests')
  @RequirePermissions('leave.view', 'leave.manage', 'dashboard.view', 'attendance.view')
  listRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listRequests(user.organizationId!, {
      status: status || undefined,
      employeeId: employeeId || undefined,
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
  @RequirePermissions(
    'leave.view',
    'leave.manage',
    'dashboard.view',
    'attendance.view',
  )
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
  @RequirePermissions(
    'leave.view',
    'leave.manage',
    'dashboard.view',
    'attendance.view',
  )
  myRequests(@CurrentUser() user: AuthUserPayload) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listMyRequests(user.organizationId!, user.userId);
  }

  @Post('me/requests')
  @RequirePermissions(
    'leave.view',
    'leave.manage',
    'dashboard.view',
    'attendance.view',
  )
  createMyRequest(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.createMyRequest(
      user.organizationId!,
      user.userId,
      parseBody(createLeaveRequestPayloadSchema, body),
    );
  }

  @Post('me/requests/:id/cancel')
  @RequirePermissions(
    'leave.view',
    'leave.manage',
    'dashboard.view',
    'attendance.view',
  )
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

  @Get('holidays')
  @RequirePermissions('leave.view', 'leave.manage', 'attendance.view', 'attendance.manage')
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
    @Query('take') take?: string,
  ) {
    this.leave.requireOrg(user.organizationId);
    return this.leave.listActivities(user.organizationId!, {
      leaveRequestId: leaveRequestId || undefined,
      take: take ? Number(take) : undefined,
      actorUserId: user.userId,
    });
  }

  @Get('me/calendar')
  @RequirePermissions(
    'leave.view',
    'leave.manage',
    'dashboard.view',
    'attendance.view',
  )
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

  @Get('calendar')
  @RequirePermissions('leave.view', 'leave.manage', 'attendance.view', 'attendance.manage')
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
