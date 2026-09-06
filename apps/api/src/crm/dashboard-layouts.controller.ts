import {
  Body,
  Controller,
  Delete,
  Get,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { DashboardLayoutService } from './dashboard-layout.service';

@ApiTags('CRM — Dashboard layouts')
@Controller('crm/dashboard-layouts')
export class DashboardLayoutsController {
  constructor(private readonly layouts: DashboardLayoutService) {}

  @Get()
  @RequirePermissions('dashboard.view', 'settings.manage', 'settings.view')
  @ApiOperation({
    summary:
      'Get org dashboard layout for Org Admin / custom role id (preferred)',
  })
  getLayout(
    @CurrentUser() user: AuthUserPayload,
    @Query('roleId') roleId?: string,
    @Query('role') role?: string,
    @Query('template') template?: string,
  ) {
    this.layouts.requireOrg(user.organizationId);
    return this.layouts.getLayout(user.organizationId!, {
      roleId,
      role,
      template,
    });
  }

  @Put()
  @RequirePermissions('settings.manage')
  @ApiOperation({
    summary: 'Save org dashboard layout for Org Admin or a custom role',
  })
  updateLayout(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    this.layouts.requireOrg(user.organizationId);
    return this.layouts.updateLayout(user.organizationId!, body);
  }

  @Delete()
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Reset org dashboard layout to system default' })
  resetLayout(
    @CurrentUser() user: AuthUserPayload,
    @Query('roleId') roleId?: string,
    @Query('role') role?: string,
    @Query('template') template?: string,
  ) {
    this.layouts.requireOrg(user.organizationId);
    return this.layouts.resetLayout(user.organizationId!, {
      roleId,
      role,
      template,
    });
  }
}
