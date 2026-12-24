import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  MaxFileSizeValidator,
  NotFoundException,
  Param,
  ParseFilePipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  completeEmployeePromotionPayloadSchema,
  createAttendanceCorrectionRequestPayloadSchema,
  bulkLateConsiderPayloadSchema,
  bulkMarkPresentPayloadSchema,
  createAttendanceLateConsiderationPayloadSchema,
  createMyLateConsiderationPayloadSchema,
  listAttendanceLateConsiderationsQuerySchema,
  reviewAttendanceLateConsiderationPayloadSchema,
  updateAttendanceCorrectionRequestPayloadSchema,
  createAttendanceDevicePayloadSchema,
  createAttendanceEmployeePayloadSchema,
  createEmployeeAssetPayloadSchema,
  createHrOrgOptionPayloadSchema,
  createManualAttendancePunchPayloadSchema,
  extendEmployeeCareerTrackPayloadSchema,
  listAttendanceCorrectionRequestsQuerySchema,
  attendanceReportQuerySchema,
  listAttendanceDailyQuerySchema,
  makeEmployeePermanentPayloadSchema,
  reviewAttendanceCorrectionRequestPayloadSchema,
  setEmployeeCareerTrackPayloadSchema,
  setEmployeePromotionReviewPayloadSchema,
  simulateAttendancePunchPayloadSchema,
  updateAttendanceDevicePayloadSchema,
  updateManualAttendancePunchPayloadSchema,
  updateAttendanceEmployeePayloadSchema,
  updateAttendancePolicyPayloadSchema,
  updateEmployeeAssetPayloadSchema,
  updateHrOrgOptionPayloadSchema,
} from '@laam/types';
import type { ListAttendanceEmployeesQuery } from '@laam/types';
import { memoryStorage } from 'multer';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { AttendanceService, type EmployeeViewOptions } from './attendance.service';
import { EmployeeAssetService } from './employee-asset.service';
import { EmployeeCareerService } from './employee-career.service';

function parseBody<T>(schema: { parse: (data: unknown) => T }, body: unknown): T {
  return schema.parse(body);
}

function requireDateRange(from?: string, to?: string) {
  if (!from?.trim() || !to?.trim()) {
    throw new BadRequestException('from and to query params are required (YYYY-MM-DD)');
  }
  return { from: from.trim(), to: to.trim() };
}

@ApiTags('CRM — Attendance')
@Controller('crm/attendance')
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly career: EmployeeCareerService,
    private readonly assets: EmployeeAssetService,
    private readonly permissions: PermissionResolverService,
  ) {}

  /** Payroll staff see and edit full salary account numbers; others see the last 4. */
  private async employeeView(user: AuthUserPayload): Promise<EmployeeViewOptions> {
    return {
      payrollAccess: await this.permissions.userHasPermission(user.userId, [
        'payroll.view',
        'payroll.manage',
        'attendance.manage',
      ]),
    };
  }

  @Get('policy')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  getPolicy(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.getPolicy(user.organizationId!);
  }

  @Put('policy')
  @RequirePermissions('attendance.manage', 'settings.manage')
  upsertPolicy(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(updateAttendancePolicyPayloadSchema, body);
    return this.attendance.upsertPolicy(user.organizationId!, payload);
  }

  @Get('daily')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Daily attendance rows for HR (computed from punches)' })
  listDaily(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
    @Query('teamId') teamId?: string,
    @Query('customRoleId') customRoleId?: string,
    @Query('department') department?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    const query = listAttendanceDailyQuerySchema.parse({
      ...range,
      employeeId: employeeId || undefined,
      teamId: teamId || undefined,
      customRoleId: customRoleId || undefined,
      department: department?.trim() || undefined,
      q: q?.trim() || undefined,
      status: status || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
      sortBy: sortBy || undefined,
      sortDir: sortDir || undefined,
    });
    return this.attendance.listDaily(user.organizationId!, query);
  }

  @Get('report-filters')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Team and department lists for the attendance report' })
  attendanceReportFilters(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listAttendanceReportFilters(user.organizationId!);
  }

  @Get('report')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Attendance report sheet for a date range' })
  attendanceReport(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('teamId') teamId?: string | string[],
    @Query('department') department?: string | string[],
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    const query = attendanceReportQuerySchema.parse({
      ...range,
      teamIds: teamId || undefined,
      departments: department || undefined,
      q: q?.trim() || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
    });
    return this.attendance.getAttendanceReport(user.organizationId!, query);
  }

  @Get('summary')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  periodSummary(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
    @Query('teamId') teamId?: string,
    @Query('customRoleId') customRoleId?: string,
    @Query('department') department?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    return this.attendance.getPeriodSummary(user.organizationId!, {
      ...range,
      employeeId: employeeId || undefined,
      teamId: teamId || undefined,
      customRoleId: customRoleId || undefined,
      department: department?.trim() || undefined,
    });
  }

  @Get('alerts/today')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Today late/absent attendance alerts for HR' })
  todayAlerts(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.getTodayAlerts(user.organizationId!);
  }

  @Get('hr-dashboard')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({
    summary: 'HR dashboard: status, attendance trend ratios, request activity',
  })
  hrDashboard(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('date') date?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    return this.attendance.getHrAttendanceDashboard(user.organizationId!, {
      ...range,
      date: date?.trim() || undefined,
    });
  }

  @Get('hr-dashboard/status')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'HR attendance status for a single date' })
  hrDashboardStatus(
    @CurrentUser() user: AuthUserPayload,
    @Query('date') date?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const day = date?.trim();
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      throw new BadRequestException('date must be YYYY-MM-DD');
    }
    return this.attendance.getHrAttendanceStatus(user.organizationId!, day);
  }

  @Get('hr-dashboard/trend')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'HR attendance trend ratios by day' })
  hrDashboardTrend(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    return this.attendance.getHrAttendanceTrend(
      user.organizationId!,
      range.from,
      range.to,
    );
  }

  @Get('hr-dashboard/requests')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Who applied for leave / late consider / correction' })
  hrDashboardRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    return this.attendance.getHrRequestsOverview(
      user.organizationId!,
      range.from,
      range.to,
    );
  }

  @Get('me/daily')
  @RequirePermissions('attendance.self')
  async myDaily(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortDir') sortDir?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    const emp = await this.attendance.getEmployeeByUserId(
      user.organizationId!,
      user.userId,
    );
    if (!emp) return [];
    const query = listAttendanceDailyQuerySchema.parse({
      ...range,
      status: status || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
      sortDir: sortDir || undefined,
    });
    return this.attendance.listDaily(user.organizationId!, {
      ...query,
      employeeId: emp.id,
    });
  }

  @Get('me/summary')
  @RequirePermissions('attendance.self')
  async mySummary(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    const emp = await this.attendance.getEmployeeByUserId(
      user.organizationId!,
      user.userId,
    );
    if (!emp) {
      return {
        ...range,
        employeeId: null,
        presentDays: 0,
        absentDays: 0,
        weekendDays: 0,
        lateCheckIns: 0,
        earlyCheckOuts: 0,
        totalWorkedMinutes: 0,
        workingDays: 0,
        totalWorkingDays: 0,
        totalPresent: 0,
        totalAbsent: 0,
        totalApprovedLeave: 0,
        totalUnpaidLeave: 0,
        totalHalfDayLeave: 0,
        totalLate: 0,
        totalEarlyLeave: 0,
        earlyLeaveDays: 0,
        overtimeDays: 0,
        totalOvertimeMinutes: 0,
        extraDutyDays: 0,
      };
    }
    return this.attendance.getPeriodSummary(user.organizationId!, {
      ...range,
      employeeId: emp.id,
    });
  }

  @Get('me/profile')
  @RequirePermissions('attendance.self')
  async myProfile(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    const emp = await this.attendance.getEmployeeByUserId(
      user.organizationId!,
      user.userId,
    );
    if (!emp) return { linked: false as const, employee: null };
    const employee = await this.attendance.getEmployee(
      user.organizationId!,
      emp.id,
      { payrollAccess: true },
    );
    return { linked: Boolean(employee), employee };
  }

  @Get('connection')
  @RequirePermissions('settings.manage', 'attendance.manage')
  @ApiOperation({ summary: 'ADMS connection instructions for ZKTeco devices' })
  connection(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.getConnectionInfoWithCounts(user.organizationId!);
  }

  @Get('devices')
  @RequirePermissions('settings.manage', 'attendance.manage')
  listDevices(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listDevices(user.organizationId!);
  }

  @Post('devices')
  @RequirePermissions('settings.manage', 'attendance.manage')
  createDevice(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createAttendanceDevicePayloadSchema, body);
    return this.attendance.createDevice(user.organizationId!, payload);
  }

  @Put('devices/:id')
  @RequirePermissions('settings.manage', 'attendance.manage')
  updateDevice(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(updateAttendanceDevicePayloadSchema, body);
    return this.attendance.updateDevice(user.organizationId!, id, payload);
  }

  @Delete('devices/:id')
  @RequirePermissions('settings.manage', 'attendance.manage')
  async deleteDevice(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.attendance.requireOrg(user.organizationId);
    await this.attendance.deleteDevice(user.organizationId!, id);
    return { ok: true };
  }

  @Post('devices/:id/simulate-punch')
  @RequirePermissions('settings.manage', 'attendance.manage')
  @ApiOperation({ summary: 'Simulate a device punch (dev / smoke test)' })
  simulatePunch(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(simulateAttendancePunchPayloadSchema, body);
    return this.attendance.simulatePunch(user.organizationId!, id, payload);
  }

  @Post('punches/manual')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Add a manual correction punch (Bangladesh local time)' })
  createManualPunch(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createManualAttendancePunchPayloadSchema, body);
    return this.attendance.createManualPunch(
      user.organizationId!,
      user.userId,
      payload,
    );
  }

  @Put('punches/:id')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Edit a manual correction punch (Bangladesh local time)' })
  updateManualPunch(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(updateManualAttendancePunchPayloadSchema, body);
    return this.attendance.updateManualPunch(
      user.organizationId!,
      id,
      user.userId,
      payload,
    );
  }

  @Delete('punches/:id')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Delete a punch (correction undo)' })
  async deletePunch(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.attendance.requireOrg(user.organizationId);
    await this.attendance.deletePunch(user.organizationId!, id, user.userId);
    return { ok: true };
  }

  @Get('me/correction-requests')
  @RequirePermissions('attendance.self')
  listMyCorrectionRequests(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listMyCorrectionRequests(
      user.organizationId!,
      user.userId,
    );
  }

  @Post('me/correction-requests')
  @RequirePermissions('attendance.self')
  createMyCorrectionRequest(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createAttendanceCorrectionRequestPayloadSchema, body);
    return this.attendance.createCorrectionRequest(
      user.organizationId!,
      user.userId,
      payload,
    );
  }

  @Put('me/correction-requests/:id')
  @RequirePermissions('attendance.self')
  @ApiOperation({ summary: 'Edit a pending punch correction request' })
  updateMyCorrectionRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(
      updateAttendanceCorrectionRequestPayloadSchema,
      body,
    );
    return this.attendance.updateMyCorrectionRequest(
      user.organizationId!,
      user.userId,
      id,
      payload,
    );
  }

  @Post('me/correction-requests/:id/cancel')
  @RequirePermissions('attendance.self')
  @ApiOperation({ summary: 'Withdraw a pending punch correction request' })
  cancelMyCorrectionRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.cancelMyCorrectionRequest(
      user.organizationId!,
      user.userId,
      id,
    );
  }

  @Get('correction-requests/queue')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
    'leave.view',
  )
  correctionQueue(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.getCorrectionQueue(
      user.organizationId!,
      user.userId,
    );
  }

  @Get('correction-requests')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
    'leave.view',
  )
  @ApiOperation({
    summary: 'List punch correction requests (paginated; pending first)',
  })
  listCorrectionRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    const query = listAttendanceCorrectionRequestsQuerySchema.parse({
      ...range,
      status: status || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
    });
    return this.attendance.listCorrectionRequests(user.organizationId!, {
      ...query,
      actorUserId: user.userId,
    });
  }

  @Post('correction-requests/:id/approve')
  @RequirePermissions(
    'attendance.manage',
    'attendance.view',
    'settings.manage',
    'leave.view',
  )
  approveCorrectionRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(
      reviewAttendanceCorrectionRequestPayloadSchema,
      body ?? {},
    );
    return this.attendance.reviewCorrectionRequest(
      user.organizationId!,
      id,
      user.userId,
      'approved',
      payload,
    );
  }

  @Post('correction-requests/:id/reject')
  @RequirePermissions(
    'attendance.manage',
    'attendance.view',
    'settings.manage',
    'leave.view',
  )
  rejectCorrectionRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(
      reviewAttendanceCorrectionRequestPayloadSchema,
      body ?? {},
    );
    return this.attendance.reviewCorrectionRequest(
      user.organizationId!,
      id,
      user.userId,
      'rejected',
      payload,
    );
  }

  @Get('me/late-considerations')
  @RequirePermissions('attendance.self')
  @ApiOperation({ summary: 'List my late-consider requests' })
  listMyLateConsiderations(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listMyLateConsiderations(
      user.organizationId!,
      user.userId,
      { from, to },
    );
  }

  @Post('late-considerations/attachments')
  @RequirePermissions(
    'attendance.self',
    'attendance.view',
    'attendance.manage',
    'settings.manage',
  )
  @ApiOperation({ summary: 'Upload a late-consider proof attachment' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadLateConsiderationAttachment(
    @CurrentUser() user: AuthUserPayload,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    this.attendance.requireOrg(user.organizationId);
    if (!file) throw new BadRequestException('file is required');
    return this.attendance.uploadLateConsiderationAttachment(
      user.organizationId!,
      {
        buffer: file.buffer,
        mimetype: file.mimetype,
        originalname: file.originalname,
        size: file.size,
      },
    );
  }

  @Post('me/late-considerations')
  @RequirePermissions('attendance.self')
  @ApiOperation({
    summary: 'Apply to have a late day considered (no salary cut if approved)',
  })
  createMyLateConsideration(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createMyLateConsiderationPayloadSchema, body);
    return this.attendance.createMyLateConsideration(
      user.organizationId!,
      user.userId,
      payload,
    );
  }

  @Post('me/late-considerations/:id/cancel')
  @RequirePermissions('attendance.self')
  @ApiOperation({ summary: 'Withdraw a pending late-consider request' })
  cancelMyLateConsideration(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.cancelMyLateConsideration(
      user.organizationId!,
      user.userId,
      id,
    );
  }

  @Get('late-considerations')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
    'leave.view',
  )
  @ApiOperation({
    summary:
      'List late-consider requests (paginated). pending_manager = LM; pending = HR.',
  })
  listLateConsiderations(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const query = listAttendanceLateConsiderationsQuerySchema.parse({
      from,
      to,
      employeeId: employeeId || undefined,
      status: status || undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
    return this.attendance.listLateConsiderations(user.organizationId!, {
      ...query,
      actorUserId: user.userId,
    });
  }

  @Post('late-considerations')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({
    summary:
      'HR create approved late consider (or pending). Prefer employee apply + approve.',
  })
  createLateConsideration(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(
      createAttendanceLateConsiderationPayloadSchema,
      body,
    );
    return this.attendance.createLateConsideration(
      user.organizationId!,
      user.userId,
      { ...payload, status: payload.status ?? 'approved' },
    );
  }

  @Post('late-considerations/bulk')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({
    summary:
      'Bulk approve late consider for a date (all / department / team / employees) with one reason',
  })
  bulkLateConsider(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(bulkLateConsiderPayloadSchema, body);
    return this.attendance.bulkLateConsider(
      user.organizationId!,
      user.userId,
      payload,
    );
  }

  @Post('punches/bulk-present')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({
    summary:
      'Bulk mark present with MANUAL punches (e.g. device offline) for all / dept / team / employees',
  })
  bulkMarkPresent(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(bulkMarkPresentPayloadSchema, body);
    return this.attendance.bulkMarkPresent(
      user.organizationId!,
      user.userId,
      payload,
    );
  }

  @Post('late-considerations/:id/approve')
  @RequirePermissions(
    'attendance.manage',
    'attendance.view',
    'settings.manage',
    'leave.view',
  )
  @ApiOperation({
    summary:
      'Approve late-consider (line manager forwards to HR; HR final-approves)',
  })
  approveLateConsideration(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(
      reviewAttendanceLateConsiderationPayloadSchema,
      body ?? {},
    );
    return this.attendance.approveLateConsideration(
      user.organizationId!,
      user.userId,
      id,
      payload,
    );
  }

  @Post('late-considerations/:id/reject')
  @RequirePermissions(
    'attendance.manage',
    'attendance.view',
    'settings.manage',
    'leave.view',
  )
  @ApiOperation({ summary: 'Reject employee late-consider request' })
  rejectLateConsideration(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(
      reviewAttendanceLateConsiderationPayloadSchema,
      body ?? {},
    );
    return this.attendance.rejectLateConsideration(
      user.organizationId!,
      user.userId,
      id,
      payload,
    );
  }

  @Delete('late-considerations/:id')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Revoke / delete a late consideration' })
  revokeLateConsideration(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.revokeLateConsideration(user.organizationId!, id);
  }

  @Get('employees')
  @RequirePermissions('settings.manage', 'attendance.view', 'attendance.manage')
  async listEmployees(
    @CurrentUser() user: AuthUserPayload,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('department') department?: string,
    @Query('designation') designation?: string,
    @Query('crmAccess') crmAccess?: string,
    @Query('joinedFrom') joinedFrom?: string,
    @Query('joinedTo') joinedTo?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const filters: ListAttendanceEmployeesQuery = {
      q: q?.trim() || undefined,
      status:
        status === 'all' || status === 'active' || status === 'inactive'
          ? status
          : undefined,
      department: department?.trim() || undefined,
      designation: designation?.trim() || undefined,
      crmAccess:
        crmAccess === 'all' ||
        crmAccess === 'hr_only' ||
        crmAccess === 'invited' ||
        crmAccess === 'active' ||
        crmAccess === 'suspended' ||
        crmAccess === 'linked'
          ? crmAccess
          : undefined,
      joinedFrom: joinedFrom?.trim() || undefined,
      joinedTo: joinedTo?.trim() || undefined,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 25,
      sortBy:
        sortBy === 'employeeId' ||
        sortBy === 'name' ||
        sortBy === 'joiningDate' ||
        sortBy === 'tenure' ||
        sortBy === 'status' ||
        sortBy === 'department' ||
        sortBy === 'designation'
          ? sortBy
          : undefined,
      sortDir: sortDir === 'asc' || sortDir === 'desc' ? sortDir : undefined,
    };
    return this.attendance.listEmployeesPage(
      user.organizationId!,
      {
        ...filters,
        page: filters.page ?? 1,
        pageSize: filters.pageSize ?? 25,
      },
      await this.employeeView(user),
    );
  }

  @Get('employees/counts')
  @RequirePermissions('settings.manage', 'attendance.view', 'attendance.manage')
  employeeCounts(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.employeeCounts(user.organizationId!);
  }

  @Get('career-due/queue')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  careerDueQueue(
    @CurrentUser() user: AuthUserPayload,
    @Query('withinDays') withinDays?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const days = withinDays ? Number(withinDays) : 45;
    return this.career.getDueSoonQueue(
      user.organizationId!,
      Number.isFinite(days) ? days : 45,
    );
  }

  @Get('career-due')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  careerDue(
    @CurrentUser() user: AuthUserPayload,
    @Query('withinDays') withinDays?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const days = withinDays ? Number(withinDays) : 45;
    return this.career.listDueSoon(
      user.organizationId!,
      Number.isFinite(days) ? days : 45,
    );
  }

  @Post('career-due/notify')
  @RequirePermissions('attendance.manage', 'settings.manage')
  careerDueNotify(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.career.notifyDueSoon(user.organizationId!);
  }

  @Get('employees/:id/career-events')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  listCareerEvents(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.career.listEvents(user.organizationId!, id, {
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 10,
    });
  }

  @Put('employees/:id/career-track')
  @RequirePermissions('attendance.manage', 'settings.manage')
  setCareerTrack(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.career.setTrack(
      user.organizationId!,
      id,
      parseBody(setEmployeeCareerTrackPayloadSchema, body),
      user.userId,
    );
  }

  @Post('employees/:id/career-track/extend')
  @RequirePermissions('attendance.manage', 'settings.manage')
  extendCareerTrack(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.career.extendTrack(
      user.organizationId!,
      id,
      parseBody(extendEmployeeCareerTrackPayloadSchema, body),
      user.userId,
    );
  }

  @Post('employees/:id/make-permanent')
  @RequirePermissions('attendance.manage', 'settings.manage')
  makePermanent(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.career.makePermanent(
      user.organizationId!,
      id,
      parseBody(makeEmployeePermanentPayloadSchema, body),
      user.userId,
    );
  }

  @Put('employees/:id/promotion-review')
  @RequirePermissions('attendance.manage', 'settings.manage')
  setPromotionReview(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.career.setPromotionReview(
      user.organizationId!,
      id,
      parseBody(setEmployeePromotionReviewPayloadSchema, body),
      user.userId,
    );
  }

  @Post('employees/:id/promotion/complete')
  @RequirePermissions('attendance.manage', 'settings.manage')
  completePromotion(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.career.completePromotion(
      user.organizationId!,
      id,
      parseBody(completeEmployeePromotionPayloadSchema, body),
      user.userId,
    );
  }

  @Get('employees/:id/assets')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  listAssets(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.attendance.requireOrg(user.organizationId);
    return this.assets.list(user.organizationId!, id);
  }

  @Post('employees/:id/assets')
  @RequirePermissions('attendance.manage', 'settings.manage')
  createAsset(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.assets.create(
      user.organizationId!,
      id,
      parseBody(createEmployeeAssetPayloadSchema, body),
    );
  }

  @Put('employees/:id/assets/:assetId')
  @RequirePermissions('attendance.manage', 'settings.manage')
  updateAsset(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Param('assetId') assetId: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.assets.update(
      user.organizationId!,
      id,
      assetId,
      parseBody(updateEmployeeAssetPayloadSchema, body),
    );
  }

  @Delete('employees/:id/assets/:assetId')
  @RequirePermissions('attendance.manage', 'settings.manage')
  deleteAsset(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Param('assetId') assetId: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.assets.remove(user.organizationId!, id, assetId);
  }

  @Get('employees/:id')
  @RequirePermissions('settings.manage', 'attendance.view', 'attendance.manage')
  async getEmployee(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const row = await this.attendance.getEmployee(
      user.organizationId!,
      id,
      await this.employeeView(user),
    );
    if (!row) throw new NotFoundException('Employee not found');
    return row;
  }

  @Get('hr-options')
  @RequirePermissions('settings.manage', 'attendance.view', 'attendance.manage')
  listHrOptions(
    @CurrentUser() user: AuthUserPayload,
    @Query('kind') kind?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const parsedKind =
      kind === 'department' || kind === 'designation' ? kind : undefined;
    return this.attendance.listHrOptions(
      user.organizationId!,
      parsedKind,
      includeInactive === '1' || includeInactive === 'true',
    );
  }

  @Post('hr-options')
  @RequirePermissions('settings.manage', 'attendance.manage')
  createHrOption(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createHrOrgOptionPayloadSchema, body);
    return this.attendance.createHrOption(user.organizationId!, payload);
  }

  @Put('hr-options/:id')
  @RequirePermissions('settings.manage', 'attendance.manage')
  updateHrOption(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(updateHrOrgOptionPayloadSchema, body);
    return this.attendance.updateHrOption(user.organizationId!, id, payload);
  }

  @Delete('hr-options/:id')
  @RequirePermissions('settings.manage', 'attendance.manage')
  async deleteHrOption(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    await this.attendance.deleteHrOption(user.organizationId!, id);
    return { ok: true };
  }

  @Post('employees')
  @RequirePermissions('settings.manage', 'attendance.manage')
  async createEmployee(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createAttendanceEmployeePayloadSchema, body);
    return this.attendance.createEmployee(
      user.organizationId!,
      payload,
      user.userId,
      await this.employeeView(user),
    );
  }

  @Post('employees/sync-from-users')
  @RequirePermissions('settings.manage', 'attendance.manage')
  syncEmployeesFromUsers(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.syncEmployeesFromUsers(user.organizationId!);
  }

  @Put('employees/:id')
  @RequirePermissions('settings.manage', 'attendance.manage')
  async updateEmployee(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(updateAttendanceEmployeePayloadSchema, body);
    return this.attendance.updateEmployee(
      user.organizationId!,
      id,
      payload,
      user.userId,
      await this.employeeView(user),
    );
  }

  @Delete('employees/:id/purge')
  @RequirePermissions('settings.manage', 'attendance.manage')
  @ApiOperation({
    summary:
      'Permanently delete an employee with no HR history (duplicate add). Blocked if punches, leave, payroll, etc. exist.',
  })
  async purgeEmployee(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    await this.attendance.purgeEmployee(user.organizationId!, id);
    return { ok: true };
  }

  @Delete('employees/:id')
  @RequirePermissions('settings.manage', 'attendance.manage')
  async deleteEmployee(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.attendance.requireOrg(user.organizationId);
    await this.attendance.deleteEmployee(user.organizationId!, id);
    return { ok: true };
  }

  @Post('employees/:id/photo')
  @RequirePermissions('settings.manage', 'attendance.manage')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  async uploadEmployeePhoto(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 2 * 1024 * 1024 })],
      }),
    )
    file: { buffer: Buffer; mimetype: string; size: number; originalname: string },
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.uploadEmployeePhoto(
      user.organizationId!,
      id,
      file,
      user.userId,
      await this.employeeView(user),
    );
  }

  @Get('punches')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  listPunches(
    @CurrentUser() user: AuthUserPayload,
    @Query('limit') limit?: string,
    @Query('deviceId') deviceId?: string,
    @Query('devicePin') devicePin?: string,
    @Query('manualOnly') manualOnly?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listPunches(user.organizationId!, {
      limit: limit ? Number(limit) : undefined,
      deviceId,
      devicePin,
      manualOnly: manualOnly === '1' || manualOnly === 'true',
      from: from || undefined,
      to: to || undefined,
    });
  }
}
