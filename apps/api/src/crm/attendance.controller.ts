import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createAttendanceDevicePayloadSchema,
  createAttendanceEmployeePayloadSchema,
  simulateAttendancePunchPayloadSchema,
  updateAttendanceDevicePayloadSchema,
  updateAttendanceEmployeePayloadSchema,
  updateAttendancePolicyPayloadSchema,
} from '@laam/types';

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
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    return this.attendance.listDaily(user.organizationId!, {
      ...range,
      employeeId: employeeId || undefined,
    });
  }

  @Get('summary')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  periodSummary(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const range = requireDateRange(from, to);
    return this.attendance.getPeriodSummary(user.organizationId!, {
      ...range,
      employeeId: employeeId || undefined,
    });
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

  @Get('employees')
  @RequirePermissions('settings.manage', 'attendance.view', 'attendance.manage')
  listEmployees(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listEmployees(user.organizationId!);
  }

  @Post('employees')
  @RequirePermissions('settings.manage')
  createEmployee(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(createAttendanceEmployeePayloadSchema, body);
    return this.attendance.createEmployee(user.organizationId!, payload);
  }

  @Put('employees/:id')
  @RequirePermissions('settings.manage')
  updateEmployee(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    const payload = parseBody(updateAttendanceEmployeePayloadSchema, body);
    return this.attendance.updateEmployee(user.organizationId!, id, payload);
  }

  @Delete('employees/:id')
  @RequirePermissions('settings.manage')
  async deleteEmployee(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.attendance.requireOrg(user.organizationId);
    await this.attendance.deleteEmployee(user.organizationId!, id);
    return { ok: true };
  }

  @Get('punches')
  @RequirePermissions('settings.manage')
  listPunches(
    @CurrentUser() user: AuthUserPayload,
    @Query('limit') limit?: string,
    @Query('deviceId') deviceId?: string,
    @Query('devicePin') devicePin?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.attendance.listPunches(user.organizationId!, {
      limit: limit ? Number(limit) : undefined,
      deviceId,
      devicePin,
    });
  }
}
