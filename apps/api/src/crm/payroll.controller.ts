import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  createPayrollAllowanceTypePayloadSchema,
  createPayrollPayItemTypePayloadSchema,
  generatePayrollPeriodPayloadSchema,
  savePayrollPayItemEntriesPayloadSchema,
  updatePayrollPayItemTypePayloadSchema,
  listPayrollLinesQuerySchema,
  listPayrollProfilesQuerySchema,
  salaryStructurePayloadSchema,
  updatePayrollAllowanceTypePayloadSchema,
  updatePayrollOrgSettingsPayloadSchema,
  upsertEmployeeSalaryProfilePayloadSchema,
} from '@laam/types';
import type { Response } from 'express';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { PayrollService } from './payroll.service';

function parseBody<T>(schema: { parse: (data: unknown) => T }, body: unknown): T {
  return schema.parse(body);
}

@ApiTags('CRM — Payroll')
@Controller('crm/payroll')
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}

  @Get('settings')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  getSettings(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.getSettings(user.organizationId!);
  }

  @Put('settings')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  updateSettings(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.updateSettings(
      user.organizationId!,
      parseBody(updatePayrollOrgSettingsPayloadSchema, body),
    );
  }

  @Get('salary-structure')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  getSalaryStructure(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.getSalaryStructure(user.organizationId!);
  }

  @Put('salary-structure')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  saveSalaryStructure(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.saveSalaryStructure(
      user.organizationId!,
      user.userId,
      parseBody(salaryStructurePayloadSchema, body),
    );
  }

  @Get('allowance-types')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  listAllowanceTypes(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.listAllowanceTypes(user.organizationId!, {
      includeInactive: true,
    });
  }

  @Post('allowance-types')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  createAllowanceType(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.createAllowanceType(
      user.organizationId!,
      parseBody(createPayrollAllowanceTypePayloadSchema, body),
    );
  }

  @Patch('allowance-types/:id')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  updateAllowanceType(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.updateAllowanceType(
      user.organizationId!,
      id,
      parseBody(updatePayrollAllowanceTypePayloadSchema, body),
    );
  }

  @Patch('allowance-types/:id/deactivate')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  deactivateAllowanceType(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.deleteAllowanceType(user.organizationId!, id).then(() => ({
      ok: true,
    }));
  }

  @Get('pay-item-types')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  listPayItemTypes(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.listPayItemTypes(user.organizationId!, {
      includeInactive: true,
    });
  }

  @Post('pay-item-types')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  createPayItemType(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.createPayItemType(
      user.organizationId!,
      parseBody(createPayrollPayItemTypePayloadSchema, body),
    );
  }

  @Patch('pay-item-types/:id')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  updatePayItemType(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.updatePayItemType(
      user.organizationId!,
      id,
      parseBody(updatePayrollPayItemTypePayloadSchema, body),
    );
  }

  @Get('pay-items/entries')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  listPayItemEntries(
    @CurrentUser() user: AuthUserPayload,
    @Query('yearMonth') yearMonth: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.listPayItemEntries(user.organizationId!, yearMonth ?? '');
  }

  @Put('pay-items/entries')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  savePayItemEntries(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.savePayItemEntries(
      user.organizationId!,
      user.userId ?? null,
      parseBody(savePayrollPayItemEntriesPayloadSchema, body),
    );
  }

  @Get('profiles')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  listProfiles(
    @CurrentUser() user: AuthUserPayload,
    @Query('employeeId') employeeId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    const query = listPayrollProfilesQuerySchema.parse({
      employeeId: employeeId || undefined,
      q: q || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
    });
    return this.payroll.listProfiles(user.organizationId!, {
      ...query,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 50,
    });
  }

  @Put('profiles')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  upsertProfile(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.upsertProfile(
      user.organizationId!,
      parseBody(upsertEmployeeSalaryProfilePayloadSchema, body),
    );
  }

  @Post('profiles/seed-from-template')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  seedProfiles(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.seedProfilesFromTemplate(user.organizationId!);
  }

  @Get('periods')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  listPeriods(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.listPeriods(user.organizationId!);
  }

  @Get('periods/current')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  currentPeriod(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.getCurrentPeriodSnapshot(user.organizationId!);
  }

  @Get('periods/:yearMonth/lines')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  listPeriodLines(
    @CurrentUser() user: AuthUserPayload,
    @Param('yearMonth') yearMonth: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    const query = listPayrollLinesQuerySchema.parse({
      yearMonth,
      q: q || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
    });
    return this.payroll.listPeriodLines(user.organizationId!, query);
  }

  @Get('periods/:yearMonth')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  getPeriod(
    @CurrentUser() user: AuthUserPayload,
    @Param('yearMonth') yearMonth: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.getPeriod(user.organizationId!, yearMonth);
  }

  @Post('periods/generate')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  generate(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.generatePeriod(
      user.organizationId!,
      parseBody(generatePayrollPeriodPayloadSchema, body),
    );
  }

  @Patch('periods/:yearMonth/approve')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  approve(
    @CurrentUser() user: AuthUserPayload,
    @Param('yearMonth') yearMonth: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.approvePeriod(user.organizationId!, yearMonth, {
      userId: user.userId,
      name: user.name || user.email || user.userId,
    });
  }

  @Patch('periods/:yearMonth/paid')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  markPaid(
    @CurrentUser() user: AuthUserPayload,
    @Param('yearMonth') yearMonth: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.markPaid(user.organizationId!, yearMonth, {
      userId: user.userId,
      name: user.name || user.email || user.userId,
    });
  }

  @Get('periods/:yearMonth/export')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(
    @CurrentUser() user: AuthUserPayload,
    @Param('yearMonth') yearMonth: string,
    @Res() res: Response,
  ) {
    this.payroll.requireOrg(user.organizationId);
    const period = await this.payroll.getPeriod(
      user.organizationId!,
      yearMonth,
    );
    const csv = this.payroll.exportPeriodCsv(period);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="payroll-${yearMonth}.csv"`,
    );
    res.send(csv);
  }

  @Get('periods/:yearMonth/salary-sheet.xlsx')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  async exportSalarySheet(
    @CurrentUser() user: AuthUserPayload,
    @Param('yearMonth') yearMonth: string,
    @Res() res: Response,
  ) {
    this.payroll.requireOrg(user.organizationId);
    const file = await this.payroll.exportSalarySheet(user.organizationId!, yearMonth);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="salary-sheet-${yearMonth}.xlsx"`,
    );
    res.send(file);
  }

  @Get('me/payslips')
  @RequirePermissions('payroll.self')
  myPayslips(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.myPayslips(user.organizationId!, user.userId);
  }
}
