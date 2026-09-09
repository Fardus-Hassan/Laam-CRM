import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AttendanceConnectionInfo,
  AttendanceDailyRow,
  AttendanceDevice,
  AttendanceEmployee,
  AttendancePeriodSummary,
  AttendancePolicy,
  AttendancePunch,
  CreateAttendanceDevicePayload,
  CreateAttendanceEmployeePayload,
  SimulateAttendancePunchPayload,
  UpdateAttendanceDevicePayload,
  UpdateAttendanceEmployeePayload,
  UpdateAttendancePolicyPayload,
} from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import {
  buildDailyRow,
  eachDateInclusive,
  FALLBACK_ATTENDANCE_POLICY,
  formatDateInTimeZone,
  summarizeDailyRows,
} from './attendance-daily.util';
import { parseAttLogBody } from './zkteco-adms.util';

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  requireOrg(organizationId: string | null | undefined): asserts organizationId is string {
    if (!organizationId) throw new BadRequestException('Organization required');
  }

  getConnectionInfo(organizationId: string, publicApiBase?: string): AttendanceConnectionInfo {
    const base =
      (publicApiBase ??
        process.env['PUBLIC_API_URL'] ??
        process.env['API_PUBLIC_URL'] ??
        process.env['NEXT_PUBLIC_API_URL'] ??
        '')
        .trim()
        .replace(/\/api\/?$/, '')
        .replace(/\/$/, '') ||
      `http://localhost:${process.env['PORT'] ?? '3333'}`;

    return {
      admsBaseUrl: base,
      admsPathHint: '/iclock/cdata',
      instructions: [
        'Open device Menu → Comm → Cloud / ADMS (or Cloud Server).',
        `Set Server Address to the host of: ${base}`,
        'Set Port to your API port (e.g. 3333 local, 443 for HTTPS).',
        'Enable Cloud / ADMS and save. Device path is usually /iclock/cdata.',
        'Add the device Serial Number in CRM first, then point the device here.',
        'Warning: changing the server URL may disconnect the device from Rysenova.',
      ],
      deviceCount: 0,
      enabledDeviceCount: 0,
    };
  }

  async getConnectionInfoWithCounts(
    organizationId: string,
  ): Promise<AttendanceConnectionInfo> {
    const [deviceCount, enabledDeviceCount] = await Promise.all([
      this.prisma.attendanceDevice.count({ where: { organizationId } }),
      this.prisma.attendanceDevice.count({
        where: { organizationId, enabled: true },
      }),
    ]);
    return {
      ...this.getConnectionInfo(organizationId),
      deviceCount,
      enabledDeviceCount,
    };
  }

  private mapDevice(row: {
    id: string;
    name: string;
    shortName: string | null;
    serialNumber: string;
    brandName: string;
    deviceModel: string | null;
    locationName: string | null;
    enabled: boolean;
    lastSeenAt: Date | null;
    lastError: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): AttendanceDevice {
    return {
      id: row.id,
      name: row.name,
      shortName: row.shortName,
      serialNumber: row.serialNumber,
      brandName: row.brandName,
      deviceModel: row.deviceModel,
      locationName: row.locationName,
      enabled: row.enabled,
      lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
      lastError: row.lastError,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapEmployee(row: {
    id: string;
    devicePin: string;
    name: string;
    employeeCode: string | null;
    phone: string | null;
    department: string | null;
    userId: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    user?: { name: string; email: string } | null;
  }): AttendanceEmployee {
    return {
      id: row.id,
      devicePin: row.devicePin,
      name: row.name,
      employeeCode: row.employeeCode,
      phone: row.phone,
      department: row.department,
      userId: row.userId,
      userName: row.user?.name ?? null,
      userEmail: row.user?.email ?? null,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async resolveLinkedUser(
    organizationId: string,
    userId: string | null | undefined,
  ): Promise<{ id: string; name: string; email: string } | null> {
    if (!userId) return null;
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId },
      select: { id: true, name: true, email: true },
    });
    if (!user) throw new BadRequestException('CRM user not found in this organization');
    return user;
  }

  async listDevices(organizationId: string): Promise<AttendanceDevice[]> {
    const rows = await this.prisma.attendanceDevice.findMany({
      where: { organizationId },
      orderBy: [{ locationName: 'asc' }, { name: 'asc' }],
    });
    return rows.map((row) => this.mapDevice(row));
  }

  async createDevice(
    organizationId: string,
    payload: CreateAttendanceDevicePayload,
  ): Promise<AttendanceDevice> {
    const serialNumber = payload.serialNumber.trim().toUpperCase();
    const existing = await this.prisma.attendanceDevice.findUnique({
      where: { serialNumber },
    });
    if (existing) {
      throw new ConflictException(
        existing.organizationId === organizationId
          ? 'This serial number is already registered'
          : 'This serial number is already used by another organization',
      );
    }

    const row = await this.prisma.attendanceDevice.create({
      data: {
        organizationId,
        name: payload.name.trim(),
        shortName: payload.shortName?.trim() || null,
        serialNumber,
        brandName: payload.brandName?.trim() || 'ZKTeco',
        deviceModel: payload.deviceModel?.trim() || null,
        locationName: payload.locationName?.trim() || null,
        enabled: payload.enabled ?? true,
      },
    });
    return this.mapDevice(row);
  }

  async updateDevice(
    organizationId: string,
    id: string,
    payload: UpdateAttendanceDevicePayload,
  ): Promise<AttendanceDevice> {
    const current = await this.prisma.attendanceDevice.findFirst({
      where: { id, organizationId },
    });
    if (!current) throw new NotFoundException('Device not found');

    if (payload.serialNumber) {
      const serialNumber = payload.serialNumber.trim().toUpperCase();
      if (serialNumber !== current.serialNumber) {
        const clash = await this.prisma.attendanceDevice.findUnique({
          where: { serialNumber },
        });
        if (clash) throw new ConflictException('Serial number already in use');
      }
    }

    const row = await this.prisma.attendanceDevice.update({
      where: { id },
      data: {
        ...(payload.name != null ? { name: payload.name.trim() } : {}),
        ...(payload.shortName !== undefined
          ? { shortName: payload.shortName?.trim() || null }
          : {}),
        ...(payload.serialNumber != null
          ? { serialNumber: payload.serialNumber.trim().toUpperCase() }
          : {}),
        ...(payload.brandName != null
          ? { brandName: payload.brandName.trim() || 'ZKTeco' }
          : {}),
        ...(payload.deviceModel !== undefined
          ? { deviceModel: payload.deviceModel?.trim() || null }
          : {}),
        ...(payload.locationName !== undefined
          ? { locationName: payload.locationName?.trim() || null }
          : {}),
        ...(payload.enabled != null ? { enabled: payload.enabled } : {}),
      },
    });
    return this.mapDevice(row);
  }

  async deleteDevice(organizationId: string, id: string): Promise<void> {
    const current = await this.prisma.attendanceDevice.findFirst({
      where: { id, organizationId },
    });
    if (!current) throw new NotFoundException('Device not found');
    await this.prisma.attendanceDevice.delete({ where: { id } });
  }

  async listEmployees(organizationId: string): Promise<AttendanceEmployee[]> {
    const rows = await this.prisma.attendanceEmployee.findMany({
      where: { organizationId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: [{ name: 'asc' }],
    });
    return rows.map((row) => this.mapEmployee(row));
  }

  async createEmployee(
    organizationId: string,
    payload: CreateAttendanceEmployeePayload,
  ): Promise<AttendanceEmployee> {
    const devicePin = payload.devicePin.trim();
    const linkedUser = await this.resolveLinkedUser(organizationId, payload.userId);
    const name = payload.name?.trim() || linkedUser?.name;
    if (!name) throw new BadRequestException('Name is required when no CRM user is linked');

    try {
      const row = await this.prisma.attendanceEmployee.create({
        data: {
          organizationId,
          devicePin,
          name,
          employeeCode: payload.employeeCode?.trim() || null,
          phone: payload.phone?.trim() || null,
          department: payload.department?.trim() || null,
          userId: linkedUser?.id ?? null,
          isActive: payload.isActive ?? true,
        },
        include: { user: { select: { name: true, email: true } } },
      });
      return this.mapEmployee(row);
    } catch {
      throw new ConflictException(
        'Device PIN or CRM user is already linked to another attendance employee',
      );
    }
  }

  async updateEmployee(
    organizationId: string,
    id: string,
    payload: UpdateAttendanceEmployeePayload,
  ): Promise<AttendanceEmployee> {
    const current = await this.prisma.attendanceEmployee.findFirst({
      where: { id, organizationId },
    });
    if (!current) throw new NotFoundException('Employee not found');

    const linkedUser =
      payload.userId === undefined
        ? undefined
        : await this.resolveLinkedUser(organizationId, payload.userId);

    try {
      const row = await this.prisma.attendanceEmployee.update({
        where: { id },
        data: {
          ...(payload.devicePin != null ? { devicePin: payload.devicePin.trim() } : {}),
          ...(payload.name !== undefined
            ? {
                name:
                  payload.name?.trim() ||
                  linkedUser?.name ||
                  current.name,
              }
            : linkedUser
              ? { name: current.name?.trim() ? current.name : linkedUser.name }
              : {}),
          ...(payload.employeeCode !== undefined
            ? { employeeCode: payload.employeeCode?.trim() || null }
            : {}),
          ...(payload.phone !== undefined
            ? { phone: payload.phone?.trim() || null }
            : {}),
          ...(payload.department !== undefined
            ? { department: payload.department?.trim() || null }
            : {}),
          ...(payload.userId !== undefined
            ? { userId: linkedUser?.id ?? null }
            : {}),
          ...(payload.isActive != null ? { isActive: payload.isActive } : {}),
        },
        include: { user: { select: { name: true, email: true } } },
      });
      return this.mapEmployee(row);
    } catch {
      throw new ConflictException(
        'Device PIN or CRM user is already linked to another attendance employee',
      );
    }
  }

  async deleteEmployee(organizationId: string, id: string): Promise<void> {
    const current = await this.prisma.attendanceEmployee.findFirst({
      where: { id, organizationId },
    });
    if (!current) throw new NotFoundException('Employee not found');
    await this.prisma.attendanceEmployee.delete({ where: { id } });
  }

  async listPunches(
    organizationId: string,
    options: { limit?: number; deviceId?: string; devicePin?: string } = {},
  ): Promise<AttendancePunch[]> {
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const rows = await this.prisma.attendancePunch.findMany({
      where: {
        organizationId,
        ...(options.deviceId ? { deviceId: options.deviceId } : {}),
        ...(options.devicePin ? { devicePin: options.devicePin } : {}),
      },
      include: {
        device: { select: { name: true, locationName: true } },
        employee: { select: { name: true } },
      },
      orderBy: { punchedAt: 'desc' },
      take: limit,
    });

    return rows.map((row) => ({
      id: row.id,
      serialNumber: row.serialNumber,
      devicePin: row.devicePin,
      deviceId: row.deviceId,
      deviceName: row.device?.name ?? null,
      locationName: row.device?.locationName ?? null,
      employeeId: row.employeeId,
      employeeName: row.employee?.name ?? null,
      punchedAt: row.punchedAt.toISOString(),
      statusCode: row.statusCode,
      verifyType: row.verifyType,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async ingestAttLog(serialNumberRaw: string, body: string): Promise<{ accepted: number }> {
    const serialNumber = serialNumberRaw.trim().toUpperCase();
    if (!serialNumber) return { accepted: 0 };

    const device = await this.prisma.attendanceDevice.findUnique({
      where: { serialNumber },
    });
    if (!device || !device.enabled) {
      return { accepted: 0 };
    }

    await this.prisma.attendanceDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date(), lastError: null },
    });

    const parsed = parseAttLogBody(body);
    if (!parsed.length) return { accepted: 0 };

    const pins = [...new Set(parsed.map((p) => p.devicePin))];
    const employees = await this.prisma.attendanceEmployee.findMany({
      where: {
        organizationId: device.organizationId,
        devicePin: { in: pins },
        isActive: true,
      },
    });
    const employeeByPin = new Map(employees.map((e) => [e.devicePin, e]));

    let accepted = 0;
    for (const punch of parsed) {
      try {
        await this.prisma.attendancePunch.create({
          data: {
            organizationId: device.organizationId,
            deviceId: device.id,
            serialNumber,
            devicePin: punch.devicePin,
            employeeId: employeeByPin.get(punch.devicePin)?.id ?? null,
            punchedAt: punch.punchedAt,
            statusCode: punch.statusCode,
            verifyType: punch.verifyType,
            rawLine: punch.rawLine.slice(0, 500),
          },
        });
        accepted += 1;
      } catch {
        // duplicate unique → ignore (idempotent)
      }
    }
    return { accepted };
  }

  async touchDevice(serialNumberRaw: string): Promise<boolean> {
    const serialNumber = serialNumberRaw.trim().toUpperCase();
    if (!serialNumber) return false;
    const device = await this.prisma.attendanceDevice.findUnique({
      where: { serialNumber },
    });
    if (!device || !device.enabled) return false;
    await this.prisma.attendanceDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date(), lastError: null },
    });
    return true;
  }

  async simulatePunch(
    organizationId: string,
    deviceId: string,
    payload: SimulateAttendancePunchPayload,
  ): Promise<AttendancePunch> {
    const device = await this.prisma.attendanceDevice.findFirst({
      where: { id: deviceId, organizationId },
    });
    if (!device) throw new NotFoundException('Device not found');
    if (!device.enabled) throw new BadRequestException('Device is disabled');

    const punchedAt = payload.punchedAt ? new Date(payload.punchedAt) : new Date();
    // Keep explicit Z so ATTLOG parse does not reinterpret UTC digits as Asia/Dhaka local.
    const stamp = `${punchedAt.toISOString().slice(0, 19).replace('T', ' ')}Z`;
    const body = [
      payload.devicePin.trim(),
      stamp,
      String(payload.statusCode ?? 0),
      String(payload.verifyType ?? 1),
    ].join('\t');

    const parsed = parseAttLogBody(body);
    const normalizedAt = parsed[0]?.punchedAt ?? punchedAt;

    const result = await this.ingestAttLog(device.serialNumber, body);
    const existing = await this.prisma.attendancePunch.findFirst({
      where: {
        organizationId,
        serialNumber: device.serialNumber,
        devicePin: payload.devicePin.trim(),
        punchedAt: normalizedAt,
      },
      include: {
        device: { select: { name: true, locationName: true } },
        employee: { select: { name: true } },
      },
    });
    if (!existing) {
      throw new BadRequestException(
        result.accepted
          ? 'Punch saved but could not be loaded'
          : 'Simulate punch was not accepted',
      );
    }
    return {
      id: existing.id,
      serialNumber: existing.serialNumber,
      devicePin: existing.devicePin,
      deviceId: existing.deviceId,
      deviceName: existing.device?.name ?? null,
      locationName: existing.device?.locationName ?? null,
      employeeId: existing.employeeId,
      employeeName: existing.employee?.name ?? null,
      punchedAt: existing.punchedAt.toISOString(),
      statusCode: existing.statusCode,
      verifyType: existing.verifyType,
      createdAt: existing.createdAt.toISOString(),
    };
  }

  private mapPolicy(row: {
    workStartTime: string;
    workEndTime: string;
    lateGraceMinutes: number;
    earlyLeaveGraceMinutes: number;
    weekendDays: number[];
    timezone: string;
    updatedAt?: Date;
  }): AttendancePolicy {
    return {
      workStartTime: row.workStartTime,
      workEndTime: row.workEndTime,
      lateGraceMinutes: row.lateGraceMinutes,
      earlyLeaveGraceMinutes: row.earlyLeaveGraceMinutes,
      weekendDays: row.weekendDays,
      timezone: row.timezone,
      updatedAt: row.updatedAt?.toISOString(),
    };
  }

  async getPolicy(organizationId: string): Promise<AttendancePolicy> {
    const row = await this.prisma.attendancePolicy.findUnique({
      where: { organizationId },
    });
    if (!row) return { ...FALLBACK_ATTENDANCE_POLICY };
    return this.mapPolicy(row);
  }

  async upsertPolicy(
    organizationId: string,
    payload: UpdateAttendancePolicyPayload,
  ): Promise<AttendancePolicy> {
    const current = await this.getPolicy(organizationId);
    const next = {
      workStartTime: payload.workStartTime ?? current.workStartTime,
      workEndTime: payload.workEndTime ?? current.workEndTime,
      lateGraceMinutes: payload.lateGraceMinutes ?? current.lateGraceMinutes,
      earlyLeaveGraceMinutes:
        payload.earlyLeaveGraceMinutes ?? current.earlyLeaveGraceMinutes,
      weekendDays: payload.weekendDays ?? current.weekendDays,
      timezone: payload.timezone ?? current.timezone,
    };
    if (parseHm(next.workStartTime) >= parseHm(next.workEndTime)) {
      throw new BadRequestException('Work end time must be after start time');
    }
    const row = await this.prisma.attendancePolicy.upsert({
      where: { organizationId },
      create: { organizationId, ...next },
      update: next,
    });
    return this.mapPolicy(row);
  }

  async getEmployeeByUserId(organizationId: string, userId: string) {
    return this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
    });
  }

  async listDaily(
    organizationId: string,
    options: { from: string; to: string; employeeId?: string },
  ): Promise<AttendanceDailyRow[]> {
    const from = options.from.trim();
    const to = options.to.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      throw new BadRequestException('from/to must be YYYY-MM-DD');
    }
    if (from > to) throw new BadRequestException('from must be <= to');

    const policy = await this.getPolicy(organizationId);
    const employees = await this.prisma.attendanceEmployee.findMany({
      where: {
        organizationId,
        isActive: true,
        ...(options.employeeId ? { id: options.employeeId } : {}),
      },
      orderBy: { name: 'asc' },
    });
    if (!employees.length) return [];

    const rangeStart = new Date(`${from}T00:00:00.000Z`);
    // pad end by 1 day for timezone overflow
    const rangeEnd = new Date(`${to}T23:59:59.999Z`);
    rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 1);

    const punches = await this.prisma.attendancePunch.findMany({
      where: {
        organizationId,
        punchedAt: { gte: rangeStart, lte: rangeEnd },
        ...(options.employeeId
          ? { employeeId: options.employeeId }
          : {
              OR: [
                { employeeId: { in: employees.map((e) => e.id) } },
                { devicePin: { in: employees.map((e) => e.devicePin) } },
              ],
            }),
      },
      orderBy: { punchedAt: 'asc' },
    });

    const dates = eachDateInclusive(from, to);
    const rows: AttendanceDailyRow[] = [];

    for (const emp of employees) {
      for (const date of dates) {
        const dayPunches = punches.filter((p) => {
          const matchesEmp =
            p.employeeId === emp.id ||
            (!p.employeeId && p.devicePin === emp.devicePin);
          if (!matchesEmp) return false;
          return formatDateInTimeZone(p.punchedAt, policy.timezone) === date;
        });
        rows.push(
          buildDailyRow({
            date,
            employeeId: emp.id,
            employeeName: emp.name,
            devicePin: emp.devicePin,
            department: emp.department,
            punches: dayPunches.map((p) => p.punchedAt),
            policy,
          }),
        );
      }
    }

    return rows;
  }

  async getPeriodSummary(
    organizationId: string,
    options: { from: string; to: string; employeeId?: string },
  ): Promise<AttendancePeriodSummary> {
    const rows = await this.listDaily(organizationId, options);
    return summarizeDailyRows(rows, options.from, options.to, options.employeeId);
  }
}

function parseHm(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}
