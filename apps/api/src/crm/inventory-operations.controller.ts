import {
  Body,
  Controller,
  Delete,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { memoryStorage } from 'multer';
import type {
  AdjustmentReason,
  ApprovePurchasePayload,
  CreateMixerRecipePayload,
  CreatePurchasePayload,
  CreatePurchaseReturnPayload,
  CreateSupplierPayload,
  IssueStoreMaterialsPayload,
  PurchasePaymentStatus,
  ReceivePurchasePayload,
  UpdateMixerRecipePayload,
  UpdatePurchasePayload,
  UpdateSupplierPayload,
} from '@laam/types';

import {
  CurrentUser,
  RequirePermissions,
  type AuthUserPayload,
} from '../common/decorators';
import { actorFromUser } from '../common/actor.util';
import { InventoryCatalogService } from './inventory-catalog.service';
import { InventoryOperationsService } from './inventory-operations.service';
import { ObjectStorageService } from './object-storage.service';

class PurchaseLineDto {
  @IsString()
  @MinLength(1)
  productId!: string;

  @IsString()
  @MinLength(1)
  variantId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.000001)
  quantity!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitCost!: number;

  @IsOptional()
  @IsString()
  uomId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  uomCode?: string;
}

class PurchaseAttachmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @IsString()
  @MinLength(1)
  url!: string;

  @IsOptional()
  @IsString()
  key?: string;
}

class CreatePurchaseDto {
  @IsString()
  @MinLength(1)
  supplierId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  purchaseNumber!: string;

  @IsOptional()
  @IsIn(['unpaid', 'partial', 'paid'])
  paymentStatus?: PurchasePaymentStatus;

  @IsString()
  purchaseDate!: string;

  @IsOptional()
  @IsString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PurchaseAttachmentDto)
  attachments?: PurchaseAttachmentDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PurchaseLineDto)
  lines!: PurchaseLineDto[];
}

class ApprovePurchaseLineDto {
  @IsString()
  @MinLength(1)
  lineId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitCost?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  lineTotal?: number;
}

class ApprovePurchaseDto {
  @IsIn(['full', 'per_unit'])
  paymentMode!: 'full' | 'per_unit';

  @IsOptional()
  @IsIn(['unpaid', 'partial', 'paid'])
  paymentStatus?: PurchasePaymentStatus;

  /** Optional invoice sum (full mode usually sends per-line lineTotal). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  billTotal?: number;

  /** full → lineTotal per material; per_unit → unitCost per material. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ApprovePurchaseLineDto)
  lines?: ApprovePurchaseLineDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PurchaseAttachmentDto)
  attachments?: PurchaseAttachmentDto[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

class CreateSupplierDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  contactPerson?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  phone!: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value != null)
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  suppliedProductIds?: string[];
}

class UpdateSupplierDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  contactPerson?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value != null)
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  suppliedProductIds?: string[];
}

class UpdatePurchasePaymentDto {
  @IsIn(['unpaid', 'partial', 'paid'])
  paymentStatus!: PurchasePaymentStatus;
}

class UpdatePurchaseDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  supplierId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  purchaseNumber?: string;

  @IsOptional()
  @IsIn(['unpaid', 'partial', 'paid'])
  paymentStatus?: PurchasePaymentStatus;

  @IsOptional()
  @IsString()
  purchaseDate?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  dueDate?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PurchaseLineDto)
  lines?: PurchaseLineDto[];
}

class ReceivePurchaseLineDto {
  @IsString()
  @MinLength(1)
  lineId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString()
  expiresAt?: string;
}

class ReceivePurchaseDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  warehouseId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReceivePurchaseLineDto)
  lines?: ReceivePurchaseLineDto[];
}

class MixerRecipeInputDto {
  @IsString()
  @MinLength(1)
  productId!: string;

  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(32)
  unit!: string;

  @IsOptional()
  @IsString()
  uomId?: string;
}

class CreateMixerRecipeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsString()
  @MinLength(1)
  outputProductId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  outputQty!: number;

  @IsOptional()
  @IsIn(['active', 'draft'])
  status?: 'active' | 'draft';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => MixerRecipeInputDto)
  inputs!: MixerRecipeInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductionOutputLineDto)
  outputs?: ProductionOutputLineDto[];
}

class UpdateMixerRecipeDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  outputProductId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  outputQty?: number;

  @IsOptional()
  @IsIn(['active', 'draft'])
  status?: 'active' | 'draft';

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => MixerRecipeInputDto)
  inputs?: MixerRecipeInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductionOutputLineDto)
  outputs?: ProductionOutputLineDto[];
}

class IssueStoreMaterialLineDto {
  @IsString()
  @MinLength(1)
  productId!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  variantId?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsOptional()
  @IsString()
  uomId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  uomCode?: string;
}

class IssueStoreMaterialsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => IssueStoreMaterialLineDto)
  lines!: IssueStoreMaterialLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

class CreateAdjustmentDto {
  @IsString()
  @MinLength(1)
  productId!: string;

  @Type(() => Number)
  @IsNumber()
  delta!: number;

  @IsIn([
    'damage',
    'expiry',
    'count_correction',
    'gift_sample',
    'theft_loss',
    'return_in',
    'other',
  ])
  reason!: AdjustmentReason;

  @IsOptional()
  @IsString()
  variantId?: string;

  @IsOptional()
  @IsString()
  uomId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  uomCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

class PurchaseReturnLineDto {
  @IsString()
  @MinLength(1)
  productId!: string;

  @IsString()
  @MinLength(1)
  variantId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.000001)
  quantity!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitCost?: number;

  @IsOptional()
  @IsString()
  uomId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  uomCode?: string;
}

class ApprovePurchaseReturnDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  refundAmount!: number;

  @IsOptional()
  @IsIn(['payable', 'cash', 'bank', 'bkash', 'nagad'])
  settlement?: 'payable' | 'cash' | 'bank' | 'bkash' | 'nagad';
}

class CreatePurchaseReturnDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  returnNumber!: string;

  @IsOptional()
  @IsString()
  purchaseId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  purchaseNumber!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  supplierName!: string;

  @IsString()
  returnDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PurchaseReturnLineDto)
  lines!: PurchaseReturnLineDto[];
}

class ProductionRawMaterialDto {
  @IsString()
  @MinLength(1)
  productId!: string;

  @IsOptional()
  @IsString()
  variantId?: string;

  @IsString()
  @MinLength(1)
  name!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(32)
  unit!: string;

  @IsOptional()
  @IsString()
  uomId?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  totalCost!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  costPerKg!: number;
}

class ProductionOutputLineDto {
  @IsString()
  @MinLength(1)
  variantId!: string;

  @IsString()
  @MinLength(1)
  variantLabel!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  gramsPerUnit!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  units!: number;
}

class RunProductionDto {
  @IsString()
  @MinLength(1)
  outputProductId!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  recipeId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  warehouseId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductionRawMaterialDto)
  rawMaterials!: ProductionRawMaterialDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProductionOutputLineDto)
  outputs!: ProductionOutputLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

@Controller('crm/inventory')
export class InventoryOperationsController {
  constructor(
    private readonly operations: InventoryOperationsService,
    private readonly catalog: InventoryCatalogService,
    private readonly storage: ObjectStorageService,
  ) {}

  private actor(user: AuthUserPayload) {
    return actorFromUser(user);
  }

  @Get('suppliers')
  @RequirePermissions('inventory.view', 'inventory.purchase')
  listSuppliers(
    @CurrentUser() user: AuthUserPayload,
    @Query('search') search?: string,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.listSuppliers(user.organizationId!, {
      search,
      page: Math.max(1, Number(pageRaw) || 1),
      pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
    });
  }

  @Post('suppliers')
  @RequirePermissions('inventory.purchase')
  createSupplier(@CurrentUser() user: AuthUserPayload, @Body() body: CreateSupplierDto) {
    this.catalog.requireOrg(user.organizationId);
    const payload: CreateSupplierPayload = {
      name: body.name,
      contactPerson: body.contactPerson,
      phone: body.phone,
      email: body.email,
      address: body.address,
      status: body.status ?? 'active',
      tags: body.tags,
      suppliedProductIds: body.suppliedProductIds,
    };
    return this.operations.createSupplier(user.organizationId!, payload);
  }

  @Patch('suppliers/:id')
  @RequirePermissions('inventory.purchase')
  updateSupplier(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: UpdateSupplierDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const payload: UpdateSupplierPayload = {
      name: body.name,
      contactPerson: body.contactPerson,
      phone: body.phone,
      email: body.email,
      address: body.address,
      status: body.status,
      tags: body.tags,
      suppliedProductIds: body.suppliedProductIds,
    };
    return this.operations.updateSupplier(user.organizationId!, id, payload);
  }

  @Delete('suppliers/:id')
  @RequirePermissions('inventory.purchase')
  async deleteSupplier(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    await this.operations.deleteSupplier(user.organizationId!, id);
    return { ok: true };
  }

  @Get('purchases')
  @RequirePermissions('inventory.view', 'inventory.purchase')
  listPurchases(
    @CurrentUser() user: AuthUserPayload,
    @Query('search') search?: string,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
    @Query('stockStatus') stockStatus?: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.listPurchases(user.organizationId!, {
      search,
      stockStatus,
      page: Math.max(1, Number(pageRaw) || 1),
      pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
    });
  }

  @Get('purchases/:id')
  @RequirePermissions('inventory.view', 'inventory.purchase')
  getPurchase(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.getPurchase(user.organizationId!, id);
  }

  @Post('purchases')
  @RequirePermissions('inventory.purchase')
  createPurchase(@CurrentUser() user: AuthUserPayload, @Body() body: CreatePurchaseDto) {
    this.catalog.requireOrg(user.organizationId);
    const payload: CreatePurchasePayload = {
      supplierId: body.supplierId,
      purchaseNumber: body.purchaseNumber,
      paymentStatus: body.paymentStatus ?? 'unpaid',
      purchaseDate: body.purchaseDate,
      dueDate: body.dueDate,
      notes: body.notes,
      attachments: body.attachments,
      lines: body.lines,
    };
    return this.operations.createPurchase(
      user.organizationId!,
      payload,
      this.actor(user),
    );
  }

  @Post('purchases/attachments')
  @RequirePermissions('inventory.purchase')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async uploadPurchaseAttachmentFile(
    @CurrentUser() user: AuthUserPayload,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 })],
        fileIsRequired: true,
      }),
    )
    file: Express.Multer.File,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.storage.uploadPurchaseAttachment(user.organizationId!, {
      buffer: file.buffer,
      mimetype: file.mimetype,
      size: file.size,
      originalname: file.originalname,
    });
  }

  @Post('purchases/:id/attachments')
  @RequirePermissions('inventory.purchase')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async appendPurchaseAttachment(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 })],
        fileIsRequired: true,
      }),
    )
    file: Express.Multer.File,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const uploaded = await this.storage.uploadPurchaseAttachment(user.organizationId!, {
      buffer: file.buffer,
      mimetype: file.mimetype,
      size: file.size,
      originalname: file.originalname,
    });
    return this.operations.appendPurchaseAttachment(user.organizationId!, id, uploaded);
  }

  @Patch('purchases/:id')
  @RequirePermissions('inventory.purchase')
  updatePurchase(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: UpdatePurchaseDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const payload: UpdatePurchasePayload = {
      supplierId: body.supplierId,
      purchaseNumber: body.purchaseNumber,
      paymentStatus: body.paymentStatus,
      purchaseDate: body.purchaseDate,
      dueDate: body.dueDate,
      notes: body.notes,
      lines: body.lines,
    };
    return this.operations.updatePurchase(user.organizationId!, id, payload);
  }

  @Patch('purchases/:id/payment-status')
  @RequirePermissions('inventory.purchase')
  updatePurchasePayment(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: UpdatePurchasePaymentDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.updatePurchasePayment(
      user.organizationId!,
      id,
      body.paymentStatus,
    );
  }

  @Post('purchases/:id/cancel')
  @RequirePermissions('inventory.purchase')
  cancelPurchase(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.cancelPurchase(user.organizationId!, id);
  }

  @Post('purchases/:id/receive')
  @RequirePermissions('inventory.purchase')
  receivePurchase(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: ReceivePurchaseDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    // Warehouse pickers are hidden — always post into org default warehouse.
    const payload: ReceivePurchasePayload = {
      lines: body.lines,
    };
    return this.operations.receivePurchase(
      user.organizationId!,
      id,
      payload,
      this.actor(user),
    );
  }

  /**
   * Approve purchase: set costs (full bill or per-unit), payment status,
   * optional attachments, then post remaining qty into RM/PM Store.
   */
  @Post('purchases/:id/approve')
  @RequirePermissions('inventory.approve', 'inventory.purchase')
  approvePurchase(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: ApprovePurchaseDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const payload: ApprovePurchasePayload = {
      paymentMode: body.paymentMode,
      paymentStatus: body.paymentStatus ?? 'paid',
      billTotal: body.billTotal,
      lines: body.lines,
      attachments: body.attachments,
      notes: body.notes,
    };
    return this.operations.approvePurchase(
      user.organizationId!,
      id,
      payload,
      this.actor(user),
    );
  }

  @Get('adjustments')
  @RequirePermissions('inventory.view', 'inventory.adjust')
  listAdjustments(
    @CurrentUser() user: AuthUserPayload,
    @Query('search') search?: string,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.listAdjustments(user.organizationId!, {
      search,
      page: Math.max(1, Number(pageRaw) || 1),
      pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
    });
  }

  @Post('adjustments')
  @RequirePermissions('inventory.adjust')
  createAdjustment(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: CreateAdjustmentDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.createAdjustment(user.organizationId!, body, this.actor(user));
  }

  @Get('adjustment-requests')
  @RequirePermissions(
    'inventory.view',
    'inventory.adjust',
    'inventory.purchase',
    'inventory.approve',
  )
  listAdjustmentRequests(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: 'pending' | 'approved' | 'rejected' | 'all',
    @Query('search') search?: string,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.listAdjustmentRequests(user.organizationId!, {
      status,
      search,
      page: Math.max(1, Number(pageRaw) || 1),
      pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
    });
  }

  @Post('adjustment-requests/:id/approve')
  @RequirePermissions('inventory.approve', 'inventory.purchase')
  approveAdjustmentRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.approveAdjustmentRequest(
      user.organizationId!,
      id,
      this.actor(user),
    );
  }

  @Post('adjustment-requests/:id/reject')
  @RequirePermissions('inventory.approve', 'inventory.purchase')
  rejectAdjustmentRequest(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.rejectAdjustmentRequest(
      user.organizationId!,
      id,
      this.actor(user),
    );
  }

  /** Issue RM/PM from Store to production (counts as daily issue out). */
  @Post('store/issue-materials')
  @RequirePermissions('inventory.mixer', 'inventory.adjust')
  issueStoreMaterials(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: IssueStoreMaterialsDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const payload: IssueStoreMaterialsPayload = {
      lines: body.lines,
      note: body.note,
    };
    return this.operations.issueStoreMaterials(
      user.organizationId!,
      payload,
      this.actor(user),
    );
  }

  @Get('purchase-returns')
  @RequirePermissions('inventory.view', 'inventory.purchase')
  listPurchaseReturns(
    @CurrentUser() user: AuthUserPayload,
    @Query('search') search?: string,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.listPurchaseReturns(user.organizationId!, {
      search,
      page: Math.max(1, Number(pageRaw) || 1),
      pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 50)),
    });
  }

  @Get('purchase-returns/:id')
  @RequirePermissions('inventory.view', 'inventory.purchase')
  getPurchaseReturn(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.getPurchaseReturn(user.organizationId!, id);
  }

  @Post('purchase-returns')
  @RequirePermissions('inventory.purchase')
  createPurchaseReturn(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: CreatePurchaseReturnDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const payload: CreatePurchaseReturnPayload = {
      returnNumber: body.returnNumber,
      purchaseId: body.purchaseId,
      purchaseNumber: body.purchaseNumber,
      supplierName: body.supplierName,
      returnDate: body.returnDate,
      reason: body.reason,
      lines: body.lines,
    };
    return this.operations.createPurchaseReturn(
      user.organizationId!,
      payload,
      this.actor(user),
    );
  }

  @Post('purchase-returns/:id/approve')
  @RequirePermissions('inventory.approve', 'inventory.purchase')
  approvePurchaseReturn(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: ApprovePurchaseReturnDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.approvePurchaseReturn(
      user.organizationId!,
      id,
      {
        refundAmount: body.refundAmount,
        settlement: body.settlement ?? 'payable',
      },
      this.actor(user),
    );
  }

  @Post('purchase-returns/:id/reject')
  @RequirePermissions('inventory.approve', 'inventory.purchase')
  rejectPurchaseReturn(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.rejectPurchaseReturn(user.organizationId!, id);
  }

  @Post('purchase-returns/:id/complete')
  @RequirePermissions('inventory.purchase')
  async completePurchaseReturn(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    await this.operations.completePurchaseReturn(
      user.organizationId!,
      id,
      this.actor(user),
    );
    return { ok: true };
  }

  @Get('mixer')
  @RequirePermissions('inventory.view')
  listMixerRecipes(
    @CurrentUser() user: AuthUserPayload,
    @Query('search') search?: string,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.listMixerRecipes(user.organizationId!, {
      search,
      page: Math.max(1, Number(pageRaw) || 1),
      pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 25)),
    });
  }

  @Post('mixer')
  @RequirePermissions('inventory.mixer')
  createMixerRecipe(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: CreateMixerRecipeDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const payload: CreateMixerRecipePayload = {
      name: body.name,
      outputProductId: body.outputProductId,
      outputQty: body.outputQty,
      status: body.status ?? 'draft',
      inputs: body.inputs,
      outputs: body.outputs,
    };
    return this.operations.createMixerRecipe(user.organizationId!, payload);
  }

  @Patch('mixer/:id')
  @RequirePermissions('inventory.mixer')
  updateMixerRecipe(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() body: UpdateMixerRecipeDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    const payload: UpdateMixerRecipePayload = {
      name: body.name,
      outputProductId: body.outputProductId,
      outputQty: body.outputQty,
      status: body.status,
      inputs: body.inputs,
      outputs: body.outputs,
    };
    return this.operations.updateMixerRecipe(user.organizationId!, id, payload);
  }

  @Delete('mixer/:id')
  @RequirePermissions('inventory.mixer')
  async deleteMixerRecipe(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    await this.operations.deleteMixerRecipe(user.organizationId!, id);
    return { ok: true };
  }

  @Get('mixer/runs')
  @RequirePermissions('inventory.view')
  listProductionRuns(
    @CurrentUser() user: AuthUserPayload,
    @Query('page') pageRaw?: string,
    @Query('pageSize') pageSizeRaw?: string,
    @Query('status') status?: string,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.listProductionRuns(user.organizationId!, {
      page: Math.max(1, Number(pageRaw) || 1),
      pageSize: Math.min(1000, Math.max(1, Number(pageSizeRaw) || 25)),
      status,
    });
  }

  @Get('production/floor')
  @RequirePermissions('inventory.view', 'inventory.mixer')
  getProductionFloor(@CurrentUser() user: AuthUserPayload) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.getProductionFloor(user.organizationId!);
  }

  @Post('production/runs')
  @RequirePermissions('inventory.mixer')
  submitProductionRun(@CurrentUser() user: AuthUserPayload, @Body() body: RunProductionDto) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.submitProductionRun(
      user.organizationId!,
      body,
      this.actor(user),
    );
  }

  @Post('production/runs/:id/approve')
  @RequirePermissions('inventory.approve', 'inventory.mixer')
  approveProductionRun(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.approveProductionRun(
      user.organizationId!,
      id,
      this.actor(user),
    );
  }

  @Post('production/runs/:id/reject')
  @RequirePermissions('inventory.approve', 'inventory.mixer')
  rejectProductionRun(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.rejectProductionRun(user.organizationId!, id, this.actor(user));
  }

  @Post('mixer/preview')
  @RequirePermissions('inventory.mixer')
  previewProduction(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: RunProductionDto,
  ) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.previewProduction(user.organizationId!, body);
  }

  @Post('mixer/run')
  @RequirePermissions('inventory.mixer')
  runProduction(@CurrentUser() user: AuthUserPayload, @Body() body: RunProductionDto) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.runProduction(user.organizationId!, body, this.actor(user));
  }

  @Post('mixer/runs/:id/void')
  @RequirePermissions('inventory.mixer')
  voidProduction(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    this.catalog.requireOrg(user.organizationId);
    return this.operations.voidProduction(user.organizationId!, id, this.actor(user));
  }
}
