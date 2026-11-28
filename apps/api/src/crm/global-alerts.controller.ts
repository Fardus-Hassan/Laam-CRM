import {
  Body,
  Controller,
  Delete,
  Get,
  MaxFileSizeValidator,
  MessageEvent,
  Param,
  ParseFilePipe,
  Post,
  Sse,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type {
  CreateGlobalAlertPayload,
  RunGlobalAlertTemplatePayload,
  SaveGlobalAlertTemplatePayload,
} from '@laam/types';

import { CurrentUser, RequirePermissions, type AuthUserPayload } from '../common/decorators';
import { GlobalAlertsService } from './global-alerts.service';
import { ObjectStorageService } from './object-storage.service';

@Controller('crm/alerts')
export class GlobalAlertsController {
  constructor(
    private readonly alerts: GlobalAlertsService,
    private readonly storage: ObjectStorageService,
  ) {}

  @Get('active')
  active(@CurrentUser() user: AuthUserPayload) {
    return this.alerts.activeForUser(user.organizationId!, user.userId);
  }

  @Sse('stream')
  stream(@CurrentUser() user: AuthUserPayload): Observable<MessageEvent> {
    return this.alerts.watchActive(user.organizationId!, user.userId);
  }

  @Get('audience')
  @RequirePermissions('alerts.manage')
  audience(@CurrentUser() user: AuthUserPayload) {
    return this.alerts.audienceOptions(user.organizationId!);
  }

  @Get('open')
  @RequirePermissions('alerts.manage')
  open(@CurrentUser() user: AuthUserPayload) {
    return this.alerts.listOpen(user.organizationId!);
  }

  @Get('templates')
  @RequirePermissions('alerts.manage')
  templates(@CurrentUser() user: AuthUserPayload) {
    return this.alerts.listTemplates(user.organizationId!);
  }

  @Post('templates')
  @RequirePermissions('alerts.manage')
  saveTemplate(@CurrentUser() user: AuthUserPayload, @Body() body: SaveGlobalAlertTemplatePayload) {
    return this.alerts.saveTemplate(user.organizationId!, user.userId, body);
  }

  @Delete('templates/:id')
  @RequirePermissions('alerts.manage')
  async deleteTemplate(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    await this.alerts.deleteTemplate(user.organizationId!, id);
    return { ok: true };
  }

  @Post('templates/:id/run')
  @RequirePermissions('alerts.manage')
  runTemplate(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: RunGlobalAlertTemplatePayload,
  ) {
    const minutes = Number(body?.durationMinutes ?? 0);
    return this.alerts.runTemplate(
      user.organizationId!,
      user.userId,
      id,
      Number.isFinite(minutes) ? minutes : 0,
    );
  }

  @Post()
  @RequirePermissions('alerts.manage')
  create(@CurrentUser() user: AuthUserPayload, @Body() body: CreateGlobalAlertPayload) {
    return this.alerts.create(user.organizationId!, user.userId, body);
  }

  @Post('attachments')
  @RequirePermissions('alerts.manage')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUserPayload,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 })],
        fileIsRequired: true,
      }),
    )
    file: Express.Multer.File,
  ) {
    return this.storage.uploadAlertAttachment(user.organizationId!, {
      buffer: file.buffer,
      mimetype: file.mimetype,
      size: file.size,
      originalname: file.originalname,
    });
  }

  @Post(':id/dismiss')
  async dismiss(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    await this.alerts.dismiss(user.organizationId!, user.userId, id);
    return { ok: true };
  }

  @Post(':id/end')
  @RequirePermissions('alerts.manage')
  async end(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    await this.alerts.endForEveryone(user.organizationId!, id);
    return { ok: true };
  }
}
