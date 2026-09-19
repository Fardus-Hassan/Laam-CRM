import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  MaxFileSizeValidator,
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
  createAttendanceCorrectionRequestPayloadSchema,
  createAttendanceDevicePayloadSchema,
  createAttendanceEmployeePayloadSchema,
  createHrOrgOptionPayloadSchema,
  createManualAttendancePunchPayloadSchema,
  reviewAttendanceCorrectionRequestPayloadSchema,
  simulateAttendancePunchPayloadSchema,
  updateAttendanceDevicePayloadSchema,
  updateAttendanceEmployeePayloadSchema,
  updateAttendancePolicyPayloadSchema,
  updateHrOrgOptionPayloadSchema,
} from '@laam/types';
import { memoryStorage } from 'multer';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { AttendanceService } from './attendance.service';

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
  constructor(private readonly attendance: AttendanceService) {}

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
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    return this.attendance.listDaily(user.organizationId!, {
      ...range,
      employeeId: employeeId || undefined,
      teamId: teamId || undefined,
      customRoleId: customRoleId || undefined,
    });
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
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    return this.attendance.getPeriodSummary(user.organizationId!, {
      ...range,
      employeeId: employeeId || undefined,
      teamId: teamId || undefined,
      customRoleId: customRoleId || undefined,
    });
  }

  @Get('alerts/today')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Today late/absent attendance alerts for HR' })
  todayAlerts(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.getTodayAlerts(user.organizationId!);
  }

  @Get('me/daily')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'dashboard.view',
    'settings.manage',
  )
  async myDaily(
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
    if (!emp) return [];
    return this.attendance.listDaily(user.organizationId!, {
      ...range,
      employeeId: emp.id,
    });
  }

  @Get('me/summary')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'dashboard.view',
    'settings.manage',
  )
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
      };
    }
    return this.attendance.getPeriodSummary(user.organizationId!, {
      ...range,
      employeeId: emp.id,
    });
  }

  @Get('me/profile')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'dashboard.view',
    'settings.manage',
  )
  async myProfile(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    const emp = await this.attendance.getEmployeeByUserId(
      user.organizationId!,
      user.userId,
    );
    if (!emp) return { linked: false as const, employee: null };
    const list = await this.attendance.listEmployees(user.organizationId!);
    const employee = list.find((e) => e.id === emp.id) ?? null;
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
  @RequirePermissions('settings.manage')
  listDevices(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listDevices(user.organizationId!);
  }

  @Post('devices')
  @RequirePermissions('settings.manage')
  createDevice(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createAttendanceDevicePayloadSchema, body);
    return this.attendance.createDevice(user.organizationId!, payload);
  }

  @Put('devices/:id')
  @RequirePermissions('settings.manage')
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
  @RequirePermissions('settings.manage')
  async deleteDevice(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.attendance.requireOrg(user.organizationId);
    await this.attendance.deleteDevice(user.organizationId!, id);
    return { ok: true };
  }

  @Post('devices/:id/simulate-punch')
  @RequirePermissions('settings.manage')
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

  @Delete('punches/:id')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({ summary: 'Delete a punch (correction undo)' })
  async deletePunch(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.attendance.requireOrg(user.organizationId);
    await this.attendance.deletePunch(user.organizationId!, id, user.userId);
    return { ok: true };
  }

  @Get('me/correction-requests')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'dashboard.view',
    'settings.manage',
  )
  listMyCorrectionRequests(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listMyCorrectionRequests(
      user.organizationId!,
      user.userId,
    );
  }

  @Post('me/correction-requests')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'dashboard.view',
    'settings.manage',
  )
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

  @Get('correction-requests')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  listCorrectionRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listCorrectionRequests(user.organizationId!, {
      status: status || undefined,
    });
  }

  @Post('correction-requests/:id/approve')
  @RequirePermissions('attendance.manage', 'settings.manage')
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
  @RequirePermissions('attendance.manage', 'settings.manage')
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

  @Get('employees')
  @RequirePermissions('settings.manage', 'attendance.view', 'attendance.manage')
  listEmployees(
    @CurrentUser() user: AuthUserPayload,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('department') department?: string,
    @Query('designation') designation?: string,
    @Query('crmAccess') crmAccess?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const filters = {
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
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      sortBy:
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
    // Paginated response when page/pageSize requested (Employees directory).
    if (filters.page != null || filters.pageSize != null) {
      return this.attendance.listEmployeesPage(user.organizationId!, {
        ...filters,
        page: filters.page ?? 1,
        pageSize: filters.pageSize ?? 25,
      });
    }
    return this.attendance.listEmployees(user.organizationId!, filters);
  }

  @Get('employees/counts')
  @RequirePermissions('settings.manage', 'attendance.view', 'attendance.manage')
  employeeCounts(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.employeeCounts(user.organizationId!);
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
  createEmployee(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createAttendanceEmployeePayloadSchema, body);
    return this.attendance.createEmployee(
      user.organizationId!,
      payload,
      user.userId,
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
  updateEmployee(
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
    );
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
  uploadEmployeePhoto(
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
    return this.attendance.uploadEmployeePhoto(user.organizationId!, id, file);
  }

  @Get('punches')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  listPunches(
    @CurrentUser() user: AuthUserPayload,
    @Query('limit') limit?: string,
    @Query('deviceId') deviceId?: string,
    @Query('devicePin') devicePin?: string,
    @Query('manualOnly') manualOnly?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listPunches(user.organizationId!, {
      limit: limit ? Number(limit) : undefined,
      deviceId,
      devicePin,
      manualOnly: manualOnly === '1' || manualOnly === 'true',
    });
  }
}
