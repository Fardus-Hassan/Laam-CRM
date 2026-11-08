import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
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
  addLoanCashRepaymentPayloadSchema,
  createEmployeeLoanPayloadSchema,
  listPayrollActivitiesQuerySchema,
  updateEmployeeLoanPayloadSchema,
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
import { memoryStorage } from 'multer';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { PayrollActivityService } from './payroll-activity.service';
import { PayrollLoanService } from './payroll-loan.service';
import { PayrollPayItemImportService } from './payroll-pay-item-import.service';
import { PayrollService } from './payroll.service';

function parseBody<T>(schema: { parse: (data: unknown) => T }, body: unknown): T {
  return schema.parse(body);
}

function requireYearMonth(value: string | undefined): string {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new BadRequestException('yearMonth must be YYYY-MM');
  }
  return value;
}

function sendXlsx(res: Response, filename: string, file: Buffer) {
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(file);
}

@ApiTags('CRM — Payroll')
@Controller('crm/payroll')
export class PayrollController {
  constructor(
    private readonly payroll: PayrollService,
    private readonly activity: PayrollActivityService,
    private readonly loans: PayrollLoanService,
    private readonly payItemImport: PayrollPayItemImportService,
  ) {}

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
      user.userId,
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
      user.userId,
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
      user.userId,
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
    @Query('sortBy') sortBy?: string,
    @Query('sortDesc') sortDesc?: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    const query = listPayrollProfilesQuerySchema.parse({
      employeeId: employeeId || undefined,
      q: q || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
      sortBy: sortBy || undefined,
      sortDesc: sortDesc || undefined,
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

  @Delete('profiles/:id')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  deleteProfile(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.deleteProfile(user.organizationId!, id);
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
    @Query('sortBy') sortBy?: string,
    @Query('sortDesc') sortDesc?: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    const query = listPayrollLinesQuerySchema.parse({
      yearMonth,
      q: q || undefined,
      page: page || undefined,
      pageSize: pageSize || undefined,
      sortBy: sortBy || undefined,
      sortDesc: sortDesc || undefined,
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
      { userId: user.userId, name: user.name || user.email || user.userId },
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
    const file = await this.payroll.exportSalarySheet(
      user.organizationId!,
      yearMonth,
      user.userId,
    );
    sendXlsx(res, `salary-sheet-${yearMonth}.xlsx`, file);
  }

  @Get('periods/:yearMonth/payment-advice.xlsx')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  async exportPaymentAdvice(
    @CurrentUser() user: AuthUserPayload,
    @Param('yearMonth') yearMonth: string,
    @Res() res: Response,
  ) {
    this.payroll.requireOrg(user.organizationId);
    const file = await this.payroll.exportBankAdvice(
      user.organizationId!,
      yearMonth,
      user.userId,
    );
    sendXlsx(res, `payment-advice-${yearMonth}.xlsx`, file);
  }

  @Get('activities')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  listActivities(
    @CurrentUser() user: AuthUserPayload,
    @Query() query: Record<string, string | undefined>,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.activity.list(
      user.organizationId!,
      parseBody(listPayrollActivitiesQuerySchema, query),
    );
  }

  @Get('pay-items/template.xlsx')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  async payItemTemplate(
    @CurrentUser() user: AuthUserPayload,
    @Query('yearMonth') yearMonth: string,
    @Res() res: Response,
  ) {
    this.payroll.requireOrg(user.organizationId);
    const ym = requireYearMonth(yearMonth);
    const file = await this.payItemImport.template(user.organizationId!, ym);
    sendXlsx(res, `monthly-amounts-${ym}.xlsx`, file);
  }

  @Post('pay-items/import')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  importPayItems(
    @CurrentUser() user: AuthUserPayload,
    @Query('yearMonth') yearMonth: string,
    @Query('dryRun') dryRun: string | undefined,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 2 * 1024 * 1024 })],
      }),
    )
    file: { buffer: Buffer },
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.payItemImport.import(
      user.organizationId!,
      user.userId,
      requireYearMonth(yearMonth),
      file.buffer,
      dryRun === '1' || dryRun === 'true',
    );
  }

  @Get('loans')
  @RequirePermissions('payroll.view', 'payroll.manage', 'attendance.manage')
  listLoans(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.loans.list(user.organizationId!, { status, employeeId });
  }

  @Post('loans')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  createLoan(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.payroll.requireOrg(user.organizationId);
    return this.loans.create(
      user.organizationId!,
      user.userId,
      parseBody(createEmployeeLoanPayloadSchema, body),
    );
  }

  @Patch('loans/:id')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  updateLoan(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.loans.update(
      user.organizationId!,
      id,
      user.userId,
      parseBody(updateEmployeeLoanPayloadSchema, body),
    );
  }

  @Post('loans/:id/repayments')
  @RequirePermissions('payroll.manage', 'attendance.manage')
  addLoanRepayment(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.payroll.requireOrg(user.organizationId);
    return this.loans.addCashRepayment(
      user.organizationId!,
      id,
      user.userId,
      parseBody(addLoanCashRepaymentPayloadSchema, body),
    );
  }

  @Get('me/payslips')
  @RequirePermissions('payroll.self')
  myPayslips(@CurrentUser() user: AuthUserPayload) {
    this.payroll.requireOrg(user.organizationId);
    return this.payroll.myPayslips(user.organizationId!, user.userId);
  }
}
