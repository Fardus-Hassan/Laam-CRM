import { Body, Controller, Get, MessageEvent, Post, Sse } from '@nestjs/common';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { Observable } from 'rxjs';

import { CurrentUser, type AuthUserPayload } from '../common/decorators';
import { StaffPresenceService } from './staff-presence.service';

class PresenceTabDto {
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  tabId!: string;
}

class PresenceHeartbeatDto extends PresenceTabDto {
  /** active = this tab is visible and recently used. away = hidden or idle. */
  @IsIn(['active', 'away'])
  state!: 'active' | 'away';
}

@Controller('crm/presence')
export class StaffPresenceController {
  constructor(private readonly presence: StaffPresenceService) {}

  @Get()
  list(@CurrentUser() user: AuthUserPayload) {
    if (!user.organizationId) return [];
    return this.presence.list(user.organizationId);
  }

  @Sse('stream')
  stream(@CurrentUser() user: AuthUserPayload): Observable<MessageEvent> {
    if (!user.organizationId) {
      return new Observable((subscriber) => {
        subscriber.next({ data: { type: 'presence', people: [] } } as MessageEvent);
      });
    }
    return this.presence.watch(user.organizationId);
  }

  @Post('heartbeat')
  heartbeat(@CurrentUser() user: AuthUserPayload, @Body() body: PresenceHeartbeatDto) {
    if (user.organizationId) {
      this.presence.heartbeat(user.organizationId, user.userId, body.tabId, body.state);
    }
    return { ok: true };
  }

  @Post('leave')
  leave(@CurrentUser() user: AuthUserPayload, @Body() body: PresenceTabDto) {
    if (user.organizationId) {
      this.presence.leave(user.organizationId, user.userId, body.tabId);
    }
    return { ok: true };
  }
}
