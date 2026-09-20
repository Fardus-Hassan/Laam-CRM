import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateEmployeeAssetPayload,
  EmployeeAsset,
  UpdateEmployeeAssetPayload,
} from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';

const CATEGORIES = new Set([
  'laptop',
  'phone',
  'sim',
  'id_card',
  'accessory',
  'other',
]);
const STATUSES = new Set(['assigned', 'returned', 'lost']);

@Injectable()
export class EmployeeAssetService {
  constructor(private readonly prisma: PrismaService) {}

  private map(row: {
    id: string;
    employeeId: string;
    name: string;
    category: string;
    serialNumber: string | null;
    assignedOn: string;
    returnedOn: string | null;
    status: string;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): EmployeeAsset {
    return {
      id: row.id,
      employeeId: row.employeeId,
      name: row.name,
      category: (CATEGORIES.has(row.category) ? row.category : 'other') as EmployeeAsset['category'],
      serialNumber: row.serialNumber,
      assignedOn: row.assignedOn,
      returnedOn: row.returnedOn,
      status: (STATUSES.has(row.status) ? row.status : 'assigned') as EmployeeAsset['status'],
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async requireEmployee(organizationId: string, employeeId: string) {
    const emp = await this.prisma.attendanceEmployee.findFirst({
      where: { id: employeeId, organizationId },
      select: { id: true },
    });
    if (!emp) throw new NotFoundException('Employee not found');
  }

  async list(organizationId: string, employeeId: string): Promise<EmployeeAsset[]> {
    await this.requireEmployee(organizationId, employeeId);
    const rows = await this.prisma.employeeAsset.findMany({
      where: { organizationId, employeeId },
      orderBy: [{ status: 'asc' }, { assignedOn: 'desc' }],
    });
    return rows.map((r) => this.map(r));
  }

  async create(
    organizationId: string,
    employeeId: string,
    payload: CreateEmployeeAssetPayload,
  ): Promise<EmployeeAsset> {
    await this.requireEmployee(organizationId, employeeId);
    const row = await this.prisma.employeeAsset.create({
      data: {
        organizationId,
        employeeId,
        name: payload.name.trim(),
        category: payload.category ?? 'other',
        serialNumber: payload.serialNumber?.trim() || null,
        assignedOn: payload.assignedOn,
        status: 'assigned',
        notes: payload.notes?.trim() || null,
      },
    });
    return this.map(row);
  }

  async update(
    organizationId: string,
    employeeId: string,
    assetId: string,
    payload: UpdateEmployeeAssetPayload,
  ): Promise<EmployeeAsset> {
    const existing = await this.prisma.employeeAsset.findFirst({
      where: { id: assetId, organizationId, employeeId },
    });
    if (!existing) throw new NotFoundException('Asset not found');

    const nextStatus = payload.status ?? existing.status;
    if (nextStatus === 'returned' && !(payload.returnedOn ?? existing.returnedOn)) {
      throw new BadRequestException('returnedOn is required when status is returned');
    }

    const row = await this.prisma.employeeAsset.update({
      where: { id: assetId },
      data: {
        ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
        ...(payload.category !== undefined ? { category: payload.category } : {}),
        ...(payload.serialNumber !== undefined
          ? { serialNumber: payload.serialNumber?.trim() || null }
          : {}),
        ...(payload.assignedOn !== undefined
          ? { assignedOn: payload.assignedOn }
          : {}),
        ...(payload.returnedOn !== undefined
          ? { returnedOn: payload.returnedOn?.trim() || null }
          : {}),
        ...(payload.status !== undefined ? { status: payload.status } : {}),
        ...(payload.notes !== undefined
          ? { notes: payload.notes?.trim() || null }
          : {}),
      },
    });
    return this.map(row);
  }

  async remove(
    organizationId: string,
    employeeId: string,
    assetId: string,
  ): Promise<{ ok: true }> {
    const existing = await this.prisma.employeeAsset.findFirst({
      where: { id: assetId, organizationId, employeeId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Asset not found');
    await this.prisma.employeeAsset.delete({ where: { id: assetId } });
    return { ok: true };
  }
}
