import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  bulkUpsertMyRosterDayPayloadSchema,
  bulkUpsertRosterAssignmentsPayloadSchema,
  copyRosterWeekPayloadSchema,
  createShiftTemplatePayloadSchema,
  updateShiftTemplatePayloadSchema,
  upsertMyRosterDayPayloadSchema,
  upsertRosterAssignmentPayloadSchema,
} from '@laam/types';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import {
  ATTENDANCE_TIMEZONE,
  formatDateInTimeZone,
} from './attendance-daily.util';
import { AttendanceService } from './attendance.service';
import { EmployeeSelfServiceService } from './employee-self-service.service';
import { RosterService } from './roster.service';

function parseBody<T>(schema: { parse: (data: unknown) => T }, body: unknown): T {
  return schema.parse(body);
}

@ApiTags('CRM — Roster')
@Controller('crm/roster')
export class RosterController {
  constructor(
    private readonly roster: RosterService,
    private readonly attendance: AttendanceService,
    private readonly selfService: EmployeeSelfServiceService,
  ) {}

  @Get('templates')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
  )
  listTemplates(@CurrentUser() user: AuthUserPayload) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.listTemplates(user.organizationId!);
  }

  @Post('templates')
  @RequirePermissions('attendance.manage', 'settings.manage')
  createTemplate(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.createTemplate(
      user.organizationId!,
      parseBody(createShiftTemplatePayloadSchema, body),
    );
  }

  @Put('templates/:id')
  @RequirePermissions('attendance.manage', 'settings.manage')
  updateTemplate(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.updateTemplate(
      user.organizationId!,
      id,
      parseBody(updateShiftTemplatePayloadSchema, body),
    );
  }

  @Delete('templates/:id')
  @RequirePermissions('attendance.manage', 'settings.manage')
  deactivateTemplate(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.softDeactivateTemplate(user.organizationId!, id);
  }

  @Delete('templates/:id/permanent')
  @RequirePermissions('attendance.manage', 'settings.manage')
  deleteTemplate(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.deleteTemplate(user.organizationId!, id);
  }

  @Get('board')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
  )
  getBoard(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('employeeId') employeeId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.getBoard(user.organizationId!, {
      from,
      to,
      employeeId: employeeId || undefined,
      q: q?.trim() || undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('assignments')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
  )
  listAssignments(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('employeeId') employeeId?: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.listAssignments(user.organizationId!, {
      from,
      to,
      employeeId: employeeId || undefined,
    });
  }

  @Put('assignments')
  @RequirePermissions('attendance.manage', 'settings.manage')
  upsertAssignment(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.upsertAssignment(
      user.organizationId!,
      parseBody(upsertRosterAssignmentPayloadSchema, body),
    );
  }

  @Post('assignments/bulk')
  @RequirePermissions('attendance.manage', 'settings.manage')
  bulkUpsert(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.bulkUpsert(
      user.organizationId!,
      parseBody(bulkUpsertRosterAssignmentsPayloadSchema, body),
    );
  }

  @Delete('assignments/:employeeId/:date')
  @RequirePermissions('attendance.manage', 'settings.manage')
  deleteAssignment(
    @CurrentUser() user: AuthUserPayload,
    @Param('employeeId') employeeId: string,
    @Param('date') date: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.deleteAssignment(
      user.organizationId!,
      employeeId,
      date,
    );
  }

  @Post('copy-range')
  @RequirePermissions('attendance.manage', 'settings.manage')
  copyRange(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.copyRange(
      user.organizationId!,
      parseBody(copyRosterWeekPayloadSchema, body),
    );
  }

  @Get('today')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
  )
  async todayCoverage(
    @CurrentUser() user: AuthUserPayload,
    @Query('date') date?: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const target =
      date?.trim() || formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);

    const [onDuty, dailyRaw, activeEmployeeIds] = await Promise.all([
      this.roster.listOnDuty(orgId, target),
      this.attendance.listDaily(orgId, { from: target, to: target }),
      this.attendance.listActiveEmployeeIds(orgId),
    ]);
    const dailyRows = Array.isArray(dailyRaw) ? dailyRaw : dailyRaw.items;
    const mismatches = await this.roster.listMismatches(orgId, {
      date: target,
      dailyRows,
      activeEmployeeIds,
    });

    return {
      date: target,
      onDutyCount: onDuty.length,
      mismatchCount: mismatches.length,
      mismatches: mismatches.slice(0, 6),
    };
  }

  @Get('on-duty')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
  )
  onDuty(
    @CurrentUser() user: AuthUserPayload,
    @Query('date') date?: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.listOnDuty(user.organizationId!, date);
  }

  @Get('mismatches')
  @RequirePermissions(
    'attendance.view',
    'attendance.manage',
    'settings.manage',
  )
  async mismatches(
    @CurrentUser() user: AuthUserPayload,
    @Query('date') date?: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const target =
      date?.trim() || formatDateInTimeZone(new Date(), ATTENDANCE_TIMEZONE);

    const [dailyRaw, activeEmployeeIds] = await Promise.all([
      this.attendance.listDaily(orgId, { from: target, to: target }),
      this.attendance.listActiveEmployeeIds(orgId),
    ]);
    const dailyRows = Array.isArray(dailyRaw) ? dailyRaw : dailyRaw.items;

    return this.roster.listMismatches(orgId, {
      date: target,
      dailyRows,
      activeEmployeeIds,
    });
  }

  @Get('me/assignments')
  @RequirePermissions('attendance.self')
  myAssignments(
    @CurrentUser() user: AuthUserPayload,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.myAssignments(
      user.organizationId!,
      user.userId,
      from,
      to,
    );
  }

  @Get('me/templates')
  @RequirePermissions('attendance.self')
  myActiveTemplates(@CurrentUser() user: AuthUserPayload) {
    this.roster.requireOrg(user.organizationId);
    return this.roster.listActiveTemplates(user.organizationId!);
  }

  @Put('me/assignments')
  @RequirePermissions('attendance.self')
  async upsertMyAssignment(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.roster.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const { employee } = await this.selfService.ensureMyRosterBoardEdit(
      orgId,
      user.userId,
    );
    return this.roster.upsertMyDayAssignment(
      orgId,
      employee.id,
      parseBody(upsertMyRosterDayPayloadSchema, body),
    );
  }

  @Post('me/assignments/bulk')
  @RequirePermissions('attendance.self')
  async bulkUpsertMyAssignments(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: unknown,
  ) {
    this.roster.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const { employee } = await this.selfService.ensureMyRosterBoardEdit(
      orgId,
      user.userId,
    );
    return this.roster.bulkUpsertMyDayAssignments(
      orgId,
      employee.id,
      parseBody(bulkUpsertMyRosterDayPayloadSchema, body),
    );
  }

  @Delete('me/assignments/:date')
  @RequirePermissions('attendance.self')
  async deleteMyAssignment(
    @CurrentUser() user: AuthUserPayload,
    @Param('date') date: string,
  ) {
    this.roster.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const { employee } = await this.selfService.ensureMyRosterBoardEdit(
      orgId,
      user.userId,
    );
    return this.roster.deleteMyDayAssignment(orgId, employee.id, date);
  }
}
