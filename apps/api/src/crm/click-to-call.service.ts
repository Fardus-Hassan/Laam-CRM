import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ClickToCallDialPayload,
  ClickToCallDialResult,
  ClickToCallHangupResult,
  ClickToCallSettings,
  UpsertClickToCallPayload,
} from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import { decryptSecret, encryptSecret } from './credentials-crypto.util';
import { OrderActivityService } from './order-activity.service';

const REQUEST_TIMEOUT_MS = 20_000;

type StoredSecrets = {
  clickToCallUrl: string;
  hangupUrl: string;
  agentEmail: string;
  authorization: string;
};

function maskUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname.length > 24 ? `${u.pathname.slice(0, 24)}…` : u.pathname}`;
  } catch {
    return '***';
  }
}

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!user || !domain) return '***';
  const visible = user.slice(0, Math.min(2, user.length));
  return `${visible}***@${domain}`;
}

/** BD local form preferred by dialer samples: 01XXXXXXXXX */
export function toDialerPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length >= 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('88') && digits.length >= 12) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith('0')) return digits;
  if (digits.length === 10) return `0${digits}`;
  return digits;
}

@Injectable()
export class ClickToCallService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orderActivity: OrderActivityService,
  ) {}

  requireOrg(
    organizationId: string | null | undefined,
  ): asserts organizationId is string {
    if (!organizationId) throw new BadRequestException('Organization required');
  }

  async getPublic(
    organizationId: string,
    userId?: string | null,
  ): Promise<ClickToCallSettings> {
    const row = await this.prisma.clickToCallIntegration.findUnique({
      where: { organizationId },
    });
    const myDialerAgentEmail = userId
      ? await this.resolveWorkEmailForUser(organizationId, userId)
      : null;
    if (!row) {
      return emptySettings(myDialerAgentEmail);
    }
    const secrets = this.readSecrets(row.credentialsEnc);
    return {
      enabled: row.enabled,
      hasCredentials: Boolean(
        secrets?.clickToCallUrl && secrets?.hangupUrl && secrets?.authorization,
      ),
      clickToCallUrlMasked: secrets?.clickToCallUrl
        ? maskUrl(secrets.clickToCallUrl)
        : null,
      hangupUrlMasked: secrets?.hangupUrl ? maskUrl(secrets.hangupUrl) : null,
      agentEmailMasked: secrets?.agentEmail
        ? maskEmail(secrets.agentEmail)
        : null,
      hasAuthorization: Boolean(secrets?.authorization),
      myDialerAgentEmail,
      lastCalledAt: row.lastCalledAt?.toISOString() ?? null,
      lastError: row.lastError,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async upsert(
    organizationId: string,
    payload: UpsertClickToCallPayload,
    userId?: string | null,
  ): Promise<ClickToCallSettings> {
    const existing = await this.prisma.clickToCallIntegration.findUnique({
      where: { organizationId },
    });
    const prev = this.readSecrets(existing?.credentialsEnc ?? null) ?? {
      clickToCallUrl: '',
      hangupUrl: '',
      agentEmail: '',
      authorization: '',
    };

    const next: StoredSecrets = {
      clickToCallUrl: payload.clickToCallUrl?.trim() || prev.clickToCallUrl,
      hangupUrl: payload.hangupUrl?.trim() || prev.hangupUrl,
      agentEmail: payload.agentEmail?.trim() || prev.agentEmail,
      authorization: payload.authorization?.trim() || prev.authorization,
    };

    if (!next.clickToCallUrl || !next.hangupUrl || !next.authorization) {
      throw new BadRequestException(
        'clickToCallUrl, hangupUrl, and authorization are required (or keep existing)',
      );
    }

    await this.prisma.clickToCallIntegration.upsert({
      where: { organizationId },
      create: {
        organizationId,
        enabled: payload.enabled ?? true,
        credentialsEnc: encryptSecret(JSON.stringify(next)),
        lastError: null,
      },
      update: {
        ...(payload.enabled != null ? { enabled: payload.enabled } : {}),
        credentialsEnc: encryptSecret(JSON.stringify(next)),
        lastError: null,
      },
    });

    return this.getPublic(organizationId, userId);
  }

  async disconnect(
    organizationId: string,
    userId?: string | null,
  ): Promise<ClickToCallSettings> {
    await this.prisma.clickToCallIntegration.deleteMany({
      where: { organizationId },
    });
    return emptySettings(
      userId
        ? await this.resolveWorkEmailForUser(organizationId, userId)
        : null,
    );
  }

  async updateMyDialerAgentEmail(
    organizationId: string,
    userId: string,
    dialerAgentEmail: string,
  ): Promise<ClickToCallSettings> {
    const email = dialerAgentEmail.trim().toLowerCase();
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId },
      select: { id: true },
    });
    if (!employee) {
      throw new BadRequestException(
        'No employee profile is linked to your login. Ask HR to link your user, then set Work email on My profile.',
      );
    }
    await this.prisma.$transaction([
      this.prisma.attendanceEmployee.update({
        where: { id: employee.id },
        data: { email: email || null },
      }),
      // Keep legacy user field in sync for Users admin until fully retired.
      this.prisma.user.updateMany({
        where: { id: userId, organizationId },
        data: { dialerAgentEmail: email || null },
      }),
    ]);
    return this.getPublic(organizationId, userId);
  }

  async dial(
    organizationId: string,
    payload: ClickToCallDialPayload,
    agentUserId?: string | null,
  ): Promise<ClickToCallDialResult> {
    const { secrets, row } = await this.requireReady(organizationId);
    const agentEmail = await this.resolveAgentEmail(
      organizationId,
      agentUserId,
      secrets.agentEmail,
    );
    const phoneNumber = toDialerPhone(payload.phoneNumber);
    if (phoneNumber.length < 10) {
      throw new BadRequestException('Invalid phone number');
    }

    if (payload.orderId) {
      const order = await this.prisma.order.findFirst({
        where: { id: payload.orderId, organizationId },
        select: { id: true },
      });
      if (!order) throw new NotFoundException('Order not found');
    }

    const attempt = await this.prisma.callAttempt.create({
      data: {
        organizationId,
        orderId: payload.orderId ?? null,
        phoneNumber,
        agentEmail,
        agentUserId: agentUserId ?? null,
        status: 'dialing',
      },
    });

    try {
      const provider = await this.postJson(secrets.clickToCallUrl, secrets.authorization, {
        agent_email: agentEmail,
        phone_number: phoneNumber,
        calling_history_id: attempt.id,
      });

      const ok = isProviderSuccess(provider);
      await this.prisma.callAttempt.update({
        where: { id: attempt.id },
        data: {
          status: ok ? 'success' : 'error',
          providerRaw: provider as object,
          error: ok ? null : providerMessage(provider),
        },
      });
      await this.prisma.clickToCallIntegration.update({
        where: { organizationId },
        data: {
          lastCalledAt: new Date(),
          lastError: ok ? null : providerMessage(provider),
        },
      });

      if (!ok) {
        const failMsg =
          providerMessage(provider) || 'Click-to-call provider rejected the request';
        await this.recordCallActivity({
          organizationId,
          orderId: payload.orderId,
          agentUserId,
          ok: false,
          phoneNumber,
          detail: failMsg,
        });
        throw new BadGatewayException(failMsg);
      }

      await this.recordCallActivity({
        organizationId,
        orderId: payload.orderId,
        agentUserId,
        ok: true,
        phoneNumber,
      });

      return {
        ok: true,
        callingHistoryId: attempt.id,
        phoneNumber,
        message: providerMessage(provider) || 'Call placed',
      };
    } catch (e) {
      if (e instanceof BadGatewayException || e instanceof BadRequestException) {
        throw e;
      }
      const message = e instanceof Error ? e.message : 'Click-to-call failed';
      await this.prisma.callAttempt.update({
        where: { id: attempt.id },
        data: { status: 'error', error: message },
      });
      await this.prisma.clickToCallIntegration.update({
        where: { id: row.id },
        data: { lastError: message },
      });
      await this.recordCallActivity({
        organizationId,
        orderId: payload.orderId,
        agentUserId,
        ok: false,
        phoneNumber,
        detail: message,
      });
      throw new BadGatewayException(message);
    }
  }

  async hangup(
    organizationId: string,
    agentUserId?: string | null,
  ): Promise<ClickToCallHangupResult> {
    const { secrets } = await this.requireReady(organizationId);
    const agentEmail = await this.resolveAgentEmail(
      organizationId,
      agentUserId,
      secrets.agentEmail,
    );
    try {
      const provider = await this.postJson(secrets.hangupUrl, secrets.authorization, {
        agent_email: agentEmail,
      });
      const ok = isProviderSuccess(provider);
      if (!ok) {
        throw new BadGatewayException(
          providerMessage(provider) || 'Hangup rejected by provider',
        );
      }
      const recentSince = new Date(Date.now() - 60 * 60 * 1000);
      const activeAttempts = await this.prisma.callAttempt.findMany({
        where: {
          organizationId,
          ...(agentUserId ? { agentUserId } : {}),
          status: { in: ['dialing', 'success'] },
          createdAt: { gte: recentSince },
          orderId: { not: null },
        },
        select: { orderId: true, phoneNumber: true },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
      await this.prisma.callAttempt.updateMany({
        where: {
          organizationId,
          ...(agentUserId ? { agentUserId } : {}),
          status: { in: ['dialing', 'success'] },
          createdAt: { gte: recentSince },
        },
        data: { status: 'hung_up' },
      });
      const actorName = await this.orderActivity.actorName(agentUserId);
      const seenOrders = new Set<string>();
      for (const attempt of activeAttempts) {
        if (!attempt.orderId || seenOrders.has(attempt.orderId)) continue;
        seenOrders.add(attempt.orderId);
        await this.orderActivity.record({
          organizationId,
          orderId: attempt.orderId,
          type: 'call',
          label: 'Call hung up',
          description: attempt.phoneNumber
            ? `Phone ${attempt.phoneNumber}`
            : undefined,
          actorUserId: agentUserId ?? null,
          actorName,
        });
      }
      return {
        ok: true,
        message: providerMessage(provider) || 'Hangup Successfully',
      };
    } catch (e) {
      if (e instanceof BadGatewayException) throw e;
      throw new BadGatewayException(
        e instanceof Error ? e.message : 'Hangup failed',
      );
    }
  }

  private async recordCallActivity(input: {
    organizationId: string;
    orderId?: string | null;
    agentUserId?: string | null;
    ok: boolean;
    phoneNumber: string;
    detail?: string;
  }): Promise<void> {
    if (!input.orderId) return;
    const actorName = await this.orderActivity.actorName(input.agentUserId);
    await this.orderActivity.record({
      organizationId: input.organizationId,
      orderId: input.orderId,
      type: 'call',
      label: input.ok ? 'Call placed' : 'Call failed',
      description: input.detail
        ? `Phone ${input.phoneNumber} — ${input.detail}`
        : `Phone ${input.phoneNumber}`,
      actorUserId: input.agentUserId ?? null,
      actorName,
    });
    if (input.agentUserId) {
      const now = new Date();
      await this.prisma.order.updateMany({
        where: { id: input.orderId, organizationId: input.organizationId },
        data: { memberEditedAt: now, memberOpenedAt: now },
      });
    }
  }

  /** Profile Work email for the CRM user (AttendanceEmployee.email). */
  private async resolveWorkEmailForUser(
    organizationId: string,
    userId: string,
  ): Promise<string | null> {
    const employee = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId },
      select: { email: true },
    });
    const work = employee?.email?.trim();
    if (work) return work.toLowerCase();

    // Legacy: Users → Dialer agent email, if Work email was never set.
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId },
      select: { dialerAgentEmail: true },
    });
    return user?.dialerAgentEmail?.trim()?.toLowerCase() || null;
  }

  /**
   * Prefer the caller's employee Work email (My profile).
   * Org Click-to-call agent email is fallback only.
   */
  private async resolveAgentEmail(
    organizationId: string,
    agentUserId: string | null | undefined,
    orgFallback: string,
  ): Promise<string> {
    if (agentUserId) {
      const mine = await this.resolveWorkEmailForUser(organizationId, agentUserId);
      if (mine) return mine;
    }
    const fallback = orgFallback?.trim();
    if (fallback) return fallback.toLowerCase();
    throw new BadRequestException(
      'Set Work email on your employee profile (My profile) before calling. Softphone login must match that email.',
    );
  }

  private async requireReady(organizationId: string) {
    const row = await this.prisma.clickToCallIntegration.findUnique({
      where: { organizationId },
    });
    if (!row?.enabled) {
      throw new BadRequestException(
        'Click-to-call is not enabled. Configure it under Settings → Click to call.',
      );
    }
    const secrets = this.readSecrets(row.credentialsEnc);
    if (!secrets?.clickToCallUrl || !secrets.hangupUrl || !secrets.authorization) {
      throw new BadRequestException('Click-to-call credentials are incomplete');
    }
    return { row, secrets };
  }

  private readSecrets(credentialsEnc: string | null | undefined): StoredSecrets | null {
    if (!credentialsEnc) return null;
    try {
      return JSON.parse(decryptSecret(credentialsEnc)) as StoredSecrets;
    } catch {
      return null;
    }
  }

  private async postJson(
    url: string,
    authorization: string,
    body: Record<string, unknown>,
  ): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authorization,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await res.text();
      let json: unknown = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        throw new BadGatewayException(
          `Dialer returned non-JSON (${res.status}): ${text.slice(0, 200)}`,
        );
      }
      if (!res.ok && !isProviderSuccess(json)) {
        throw new BadGatewayException(
          providerMessage(json) || `Dialer HTTP ${res.status}`,
        );
      }
      return json;
    } finally {
      clearTimeout(timer);
    }
  }
}

function emptySettings(myDialerAgentEmail: string | null = null): ClickToCallSettings {
  return {
    enabled: false,
    hasCredentials: false,
    clickToCallUrlMasked: null,
    hangupUrlMasked: null,
    agentEmailMasked: null,
    hasAuthorization: false,
    myDialerAgentEmail,
    lastCalledAt: null,
    lastError: null,
    updatedAt: new Date().toISOString(),
  };
}

function isProviderSuccess(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const root = payload as Record<string, unknown>;
  const status = String(root.status ?? '').toUpperCase();
  const code = String(root.response_code ?? '');
  if (status === 'SUCCESS' || code === '200') return true;
  const data = root.data;
  if (data && typeof data === 'object') {
    const inner = String((data as Record<string, unknown>).status ?? '').toUpperCase();
    if (inner === 'SUCCESS') return true;
  }
  return false;
}

function providerMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const root = payload as Record<string, unknown>;
  const data = root.data;
  if (data && typeof data === 'object') {
    const reason = (data as Record<string, unknown>).result_reason;
    if (typeof reason === 'string' && reason.trim()) return reason.trim();
  }
  if (typeof root.message === 'string') return root.message;
  return undefined;
}
