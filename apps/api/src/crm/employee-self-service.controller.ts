import {
  Body,
  Controller,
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
  bulkApproveProfileRequestsPayloadSchema,
  reviewProfileChangeRequestPayloadSchema,
  updateEmployeeSelfServiceSettingsPayloadSchema,
  updateMyProfilePayloadSchema,
  updateMyRosterPayloadSchema,
} from '@laam/types';
import { memoryStorage } from 'multer';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { AttendanceService } from './attendance.service';
import { EmployeeSelfServiceService } from './employee-self-service.service';
import { PayrollService } from './payroll.service';

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

@ApiTags('CRM — Employee self-service')
@Controller('crm/hr/self-service')
export class EmployeeSelfServiceController {
  constructor(
    private readonly selfService: EmployeeSelfServiceService,
    private readonly attendance: AttendanceService,
    private readonly payroll: PayrollService,
  ) {}

  @Get('settings')
  @RequirePermissions('attendance.manage', 'settings.manage')
  getSettings(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.getHrSettings(user.organizationId!);
  }

  @Put('settings')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({
    summary: 'Open/close self-service and choose editable fields',
  })
  updateSettings(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.updateSettings(
      user.organizationId!,
      user.userId,
      updateEmployeeSelfServiceSettingsPayloadSchema.parse(body),
    );
  }

  @Get('me')
  @RequirePermissions('attendance.self')
  @ApiOperation({
    summary: 'Editable fields, open status and my change history',
  })
  async me(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    const [settings, pending] = await Promise.all([
      this.selfService.getSettings(orgId),
      this.selfService.getMyPending(orgId, user.userId),
    ]);
    const options = await this.selfService.getMeOptions(
      orgId,
      user.userId,
      settings.fieldModes,
      (employeeId) => this.payroll.getSelfServiceSalary(orgId, employeeId),
    );
    return { settings, pending, options };
  }

  @Get('me/requests')
  @RequirePermissions('attendance.self')
  @ApiOperation({ summary: 'My profile change history, one page at a time' })
  myRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.listMyRequests(
      user.organizationId!,
      user.userId,
      {
        page: page ? Number(page) : 1,
        pageSize: pageSize ? Number(pageSize) : 10,
      },
    );
  }

  @Put('me/profile')
  @RequirePermissions('attendance.self')
  updateMyProfile(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const orgId = user.organizationId!;
    return this.selfService.updateMyProfile(
      orgId,
      user.userId,
      updateMyProfilePayloadSchema.parse(body),
      {
        // null actor: the self-service history row is written by the caller.
        updateEmployee: (employeeId, payload) =>
          this.attendance.updateEmployee(orgId, employeeId, payload, null),
        salaryBlockedReason: (employeeId, gross) =>
          this.payroll.selfServiceSalaryBlockedReason(orgId, employeeId, gross),
        setGross: (employeeId, gross) =>
          this.payroll.setGrossFromSelfService(orgId, employeeId, gross),
      },
    );
  }

  @Get('me/roster')
  @RequirePermissions('attendance.self')
  @ApiOperation({
    summary: 'My picked shift / off days and what I can choose from',
  })
  getMyRoster(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.getMyRoster(user.organizationId!, user.userId);
  }

  @Put('me/roster')
  @RequirePermissions('attendance.self')
  @ApiOperation({
    summary: 'Pick my shift / weekly off days (starts tomorrow)',
  })
  updateMyRoster(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.updateMyRoster(
      user.organizationId!,
      user.userId,
      updateMyRosterPayloadSchema.parse(body),
    );
  }

  @Get('employees/:employeeId/roster')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({ summary: "HR: an employee's picked shift / off days" })
  getEmployeeRoster(
    @CurrentUser() user: AuthUserPayload,
    @Param('employeeId') employeeId: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.getEmployeeRoster(user.organizationId!, employeeId);
  }

  @Put('employees/:employeeId/roster')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({
    summary: "HR: set an employee's shift / weekly off days (starts tomorrow)",
  })
  updateEmployeeRoster(
    @CurrentUser() user: AuthUserPayload,
    @Param('employeeId') employeeId: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.updateEmployeeRoster(
      user.organizationId!,
      employeeId,
      user.userId,
      updateMyRosterPayloadSchema.parse(body),
    );
  }

  @Post('me/photo')
  @RequirePermissions('attendance.self')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: PHOTO_MAX_BYTES },
    }),
  )
  uploadMyPhoto(
    @CurrentUser() user: AuthUserPayload,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: PHOTO_MAX_BYTES })],
      }),
    )
    file: {
      buffer: Buffer;
      mimetype: string;
      size: number;
      originalname: string;
    },
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.uploadMyPhoto(
      user.organizationId!,
      user.userId,
      file,
    );
  }

  @Post('me/requests/:id/cancel')
  @RequirePermissions('attendance.self')
  cancelMyRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.cancelMyRequest(
      user.organizationId!,
      user.userId,
      id,
    );
  }

  @Get('requests')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  listRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.listRequests(user.organizationId!, {
      status: status || undefined,
      employeeId: employeeId || undefined,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 10,
    });
  }

  @Get('requests/pending-count')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  async pendingCount(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return { count: await this.selfService.pendingCount(user.organizationId!) };
  }

  @Get('requests/queue')
  @RequirePermissions('attendance.view', 'attendance.manage', 'settings.manage')
  profileQueue(@CurrentUser() user: AuthUserPayload) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.getProfileChangeQueue(user.organizationId!);
  }

  @Post('requests/bulk-approve')
  @RequirePermissions('attendance.manage', 'settings.manage')
  @ApiOperation({
    summary: 'Approve many requests; ones with warnings are skipped',
  })
  bulkApprove(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.attendance.requireOrg(user.organizationId);
    const { ids } = bulkApproveProfileRequestsPayloadSchema.parse(body);
    return this.selfService.bulkApprove(user.organizationId!, user.userId, ids);
  }

  @Post('requests/:id/approve')
  @RequirePermissions('attendance.manage', 'settings.manage')
  approve(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.review(
      user.organizationId!,
      id,
      user.userId,
      'approved',
      reviewProfileChangeRequestPayloadSchema.parse(body ?? {}),
    );
  }

  @Post('requests/:id/reject')
  @RequirePermissions('attendance.manage', 'settings.manage')
  reject(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.attendance.requireOrg(user.organizationId);
    return this.selfService.review(
      user.organizationId!,
      id,
      user.userId,
      'rejected',
      reviewProfileChangeRequestPayloadSchema.parse(body ?? {}),
    );
  }
}
