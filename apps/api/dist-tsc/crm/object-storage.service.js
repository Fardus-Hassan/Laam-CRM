"use strict";
var ObjectStorageService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ObjectStorageService = void 0;
const tslib_1 = require("tslib");
const node_crypto_1 = require("node:crypto");
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const client_s3_1 = require("@aws-sdk/client-s3");
const common_1 = require("@nestjs/common");
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const LOGO_EXTENSIONS = [...ALLOWED_EXTENSIONS, '.svg'];
const FAVICON_EXTENSIONS = [...LOGO_EXTENSIONS, '.ico'];
const LOGO_MIME = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
};
const ATTACHMENT_EXTENSIONS = [
    ...ALLOWED_EXTENSIONS,
    '.pdf',
    '.doc',
    '.docx',
    '.xls',
    '.xlsx',
    '.txt',
    '.csv',
];
const MIME_TO_EXTENSION = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'application/pdf': '.pdf',
    'text/plain': '.txt',
    'text/csv': '.csv',
};
/**
 * Stores product images in an S3-compatible bucket (MinIO locally, any S3
 * provider in production). When S3_ENDPOINT is not configured, falls back to
 * the local `uploads/` directory served by the API. Branding logos use the
 * same bucket when S3 is configured, so both servers can serve them.
 */
let ObjectStorageService = ObjectStorageService_1 = class ObjectStorageService {
    constructor() {
        this.logger = new common_1.Logger(ObjectStorageService_1.name);
        const endpoint = process.env['S3_ENDPOINT']?.trim();
        this.bucket = process.env['S3_BUCKET']?.trim() || 'laam-uploads';
        this.publicBaseUrl = (process.env['S3_PUBLIC_BASE_URL']?.trim() ||
            (endpoint ? `${endpoint.replace(/\/+$/, '')}/${this.bucket}` : '')).replace(/\/+$/, '');
        if (endpoint) {
            this.client = new client_s3_1.S3Client({
                endpoint,
                region: process.env['S3_REGION']?.trim() || 'us-east-1',
                // MinIO and most self-hosted S3 providers require path-style URLs.
                forcePathStyle: true,
                credentials: {
                    accessKeyId: process.env['S3_ACCESS_KEY_ID'] ?? '',
                    secretAccessKey: process.env['S3_SECRET_ACCESS_KEY'] ?? '',
                },
            });
        }
        else {
            this.client = null;
        }
    }
    get isS3Enabled() {
        return this.client !== null;
    }
    async onModuleInit() {
        if (!this.client) {
            this.logger.log('S3_ENDPOINT not set — using local disk storage for uploads');
            return;
        }
        try {
            await this.client.send(new client_s3_1.HeadBucketCommand({ Bucket: this.bucket }));
        }
        catch {
            try {
                await this.client.send(new client_s3_1.CreateBucketCommand({ Bucket: this.bucket }));
                this.logger.log(`Created bucket "${this.bucket}"`);
            }
            catch (error) {
                const name = error.name ?? '';
                if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists') {
                    this.logger.error(`Failed to ensure bucket "${this.bucket}" exists`, error);
                }
            }
        }
    }
    async uploadProductImage(organizationId, productId, file) {
        if (!file?.buffer?.length) {
            throw new common_1.BadRequestException('Image file is required');
        }
        if (!file.mimetype?.startsWith('image/')) {
            throw new common_1.BadRequestException('Only image uploads are allowed');
        }
        if (file.size > MAX_IMAGE_BYTES) {
            throw new common_1.BadRequestException('Image must be 2MB or smaller');
        }
        const rawExt = (0, node_path_1.extname)(file.originalname ?? '').toLowerCase();
        const ext = ALLOWED_EXTENSIONS.includes(rawExt)
            ? rawExt
            : MIME_TO_EXTENSION[file.mimetype.toLowerCase()];
        if (!ext) {
            throw new common_1.BadRequestException('Only png, jpg, jpeg, webp or gif images are allowed');
        }
        const filename = `${(0, node_crypto_1.randomUUID)()}${ext}`;
        if (this.client) {
            const key = `orgs/${organizationId}/products/${productId}/${filename}`;
            await this.client.send(new client_s3_1.PutObjectCommand({
                Bucket: this.bucket,
                Key: key,
                Body: file.buffer,
                ContentType: file.mimetype,
                CacheControl: 'public, max-age=31536000, immutable',
            }));
            return { key, url: `${this.publicBaseUrl}/${key}` };
        }
        // Local disk fallback, served by main.ts via /api/uploads (like branding).
        const dir = (0, node_path_1.join)(process.cwd(), 'uploads', organizationId, 'products');
        await (0, promises_1.mkdir)(dir, { recursive: true });
        await (0, promises_1.writeFile)((0, node_path_1.join)(dir, filename), file.buffer);
        const key = `${organizationId}/products/${filename}`;
        return { key, url: `/api/uploads/${key}` };
    }
    async uploadBrandingLogo(organizationId, variant, file) {
        if (!file?.buffer?.length) {
            throw new common_1.BadRequestException('Logo file is required');
        }
        if (!file.mimetype?.startsWith('image/')) {
            throw new common_1.BadRequestException('Only image uploads are allowed');
        }
        if (file.size > MAX_IMAGE_BYTES) {
            throw new common_1.BadRequestException('Logo must be 2MB or smaller');
        }
        const allowed = variant === 'favicon' ? FAVICON_EXTENSIONS : LOGO_EXTENSIONS;
        const rawExt = (0, node_path_1.extname)(file.originalname ?? '').toLowerCase();
        const ext = allowed.includes(rawExt) ? rawExt : '.png';
        const filename = `${variant}-${(0, node_crypto_1.randomUUID)()}${ext}`;
        const contentType = LOGO_MIME[ext] ?? file.mimetype;
        if (this.client) {
            const key = `orgs/${organizationId}/branding/${filename}`;
            await this.client.send(new client_s3_1.PutObjectCommand({
                Bucket: this.bucket,
                Key: key,
                Body: file.buffer,
                ContentType: contentType,
                CacheControl: 'public, max-age=31536000, immutable',
            }));
            return { key, url: `${this.publicBaseUrl}/${key}` };
        }
        const dir = (0, node_path_1.join)(process.cwd(), 'uploads', organizationId);
        await (0, promises_1.mkdir)(dir, { recursive: true });
        await (0, promises_1.writeFile)((0, node_path_1.join)(dir, filename), file.buffer);
        const key = `${organizationId}/${filename}`;
        return { key, url: `/api/uploads/${key}` };
    }
    async uploadEmployeePhoto(organizationId, employeeId, file) {
        if (!file?.buffer?.length) {
            throw new common_1.BadRequestException('Image file is required');
        }
        if (!file.mimetype?.startsWith('image/')) {
            throw new common_1.BadRequestException('Only image uploads are allowed');
        }
        if (file.size > MAX_IMAGE_BYTES) {
            throw new common_1.BadRequestException('Image must be 2MB or smaller');
        }
        const rawExt = (0, node_path_1.extname)(file.originalname ?? '').toLowerCase();
        const ext = ALLOWED_EXTENSIONS.includes(rawExt)
            ? rawExt
            : MIME_TO_EXTENSION[file.mimetype.toLowerCase()];
        if (!ext) {
            throw new common_1.BadRequestException('Only png, jpg, jpeg, webp or gif images are allowed');
        }
        const filename = `${(0, node_crypto_1.randomUUID)()}${ext}`;
        if (this.client) {
            const key = `orgs/${organizationId}/employees/${employeeId}/${filename}`;
            await this.client.send(new client_s3_1.PutObjectCommand({
                Bucket: this.bucket,
                Key: key,
                Body: file.buffer,
                ContentType: file.mimetype,
                CacheControl: 'public, max-age=31536000, immutable',
            }));
            return { key, url: `${this.publicBaseUrl}/${key}` };
        }
        const dir = (0, node_path_1.join)(process.cwd(), 'uploads', organizationId, 'employees');
        await (0, promises_1.mkdir)(dir, { recursive: true });
        await (0, promises_1.writeFile)((0, node_path_1.join)(dir, filename), file.buffer);
        const key = `${organizationId}/employees/${filename}`;
        return { key, url: `/api/uploads/${key}` };
    }
    async uploadOrderAttachment(organizationId, file) {
        return this.uploadNamedAttachment(organizationId, file, 'orders');
    }
    async uploadLeaveAttachment(organizationId, file) {
        return this.uploadNamedAttachment(organizationId, file, 'leave');
    }
    async uploadAlertAttachment(organizationId, file) {
        return this.uploadNamedAttachment(organizationId, file, 'alerts');
    }
    async uploadAttendanceAttachment(organizationId, file) {
        return this.uploadNamedAttachment(organizationId, file, 'attendance');
    }
    async uploadPurchaseAttachment(organizationId, file) {
        return this.uploadNamedAttachment(organizationId, file, 'purchases');
    }
    async uploadNamedAttachment(organizationId, file, folder) {
        if (!file?.buffer?.length) {
            throw new common_1.BadRequestException('Attachment file is required');
        }
        if (file.size > MAX_ATTACHMENT_BYTES) {
            throw new common_1.BadRequestException('Attachment must be 10MB or smaller');
        }
        const rawExt = (0, node_path_1.extname)(file.originalname ?? '').toLowerCase();
        const ext = ATTACHMENT_EXTENSIONS.includes(rawExt)
            ? rawExt
            : MIME_TO_EXTENSION[file.mimetype?.toLowerCase() ?? ''];
        if (!ext) {
            throw new common_1.BadRequestException('Allowed: images, PDF, Word, Excel, TXT, CSV');
        }
        const safeName = (file.originalname || `attachment${ext}`).replace(/[^\w.\-()+ ]+/g, '_');
        const filename = `${(0, node_crypto_1.randomUUID)()}${ext}`;
        if (this.client) {
            const key = `orgs/${organizationId}/${folder}/attachments/${filename}`;
            await this.client.send(new client_s3_1.PutObjectCommand({
                Bucket: this.bucket,
                Key: key,
                Body: file.buffer,
                ContentType: file.mimetype || 'application/octet-stream',
                CacheControl: 'private, max-age=31536000',
            }));
            return {
                key,
                url: `${this.publicBaseUrl}/${key}`,
                name: safeName,
            };
        }
        const dir = (0, node_path_1.join)(process.cwd(), 'uploads', organizationId, folder);
        await (0, promises_1.mkdir)(dir, { recursive: true });
        await (0, promises_1.writeFile)((0, node_path_1.join)(dir, filename), file.buffer);
        const key = `${organizationId}/${folder}/${filename}`;
        return { key, url: `/api/uploads/${key}`, name: safeName };
    }
    async deleteObject(key) {
        if (!key) {
            return;
        }
        if (this.client) {
            try {
                await this.client.send(new client_s3_1.DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
            }
            catch (error) {
                this.logger.warn(`Failed to delete object "${key}": ${error.message}`);
            }
            return;
        }
        const uploadsRoot = (0, node_path_1.join)(process.cwd(), 'uploads');
        const target = (0, node_path_1.normalize)((0, node_path_1.join)(uploadsRoot, key));
        if (!target.startsWith(uploadsRoot + node_path_1.sep)) {
            throw new common_1.BadRequestException('Invalid storage key');
        }
        try {
            await (0, promises_1.unlink)(target);
        }
        catch (error) {
            if (error.code !== 'ENOENT') {
                this.logger.warn(`Failed to delete local file "${key}": ${error.message}`);
            }
        }
    }
};
exports.ObjectStorageService = ObjectStorageService;
exports.ObjectStorageService = ObjectStorageService = ObjectStorageService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [])
], ObjectStorageService);
