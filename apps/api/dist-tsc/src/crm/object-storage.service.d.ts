import { OnModuleInit } from '@nestjs/common';
type UploadedImage = {
    buffer: Buffer;
    mimetype: string;
    size: number;
    originalname: string;
};
/**
 * Stores product images in an S3-compatible bucket (MinIO locally, any S3
 * provider in production). When S3_ENDPOINT is not configured, falls back to
 * the local `uploads/` directory served by the API. Branding logos use the
 * same bucket when S3 is configured, so both servers can serve them.
 */
export declare class ObjectStorageService implements OnModuleInit {
    private readonly logger;
    private readonly client;
    private readonly bucket;
    private readonly publicBaseUrl;
    constructor();
    get isS3Enabled(): boolean;
    onModuleInit(): Promise<void>;
    uploadProductImage(organizationId: string, productId: string, file: UploadedImage): Promise<{
        key: string;
        url: string;
    }>;
    uploadBrandingLogo(organizationId: string, variant: 'light' | 'dark' | 'favicon', file: UploadedImage): Promise<{
        key: string;
        url: string;
    }>;
    uploadEmployeePhoto(organizationId: string, employeeId: string, file: UploadedImage): Promise<{
        key: string;
        url: string;
    }>;
    uploadOrderAttachment(organizationId: string, file: UploadedImage): Promise<{
        key: string;
        url: string;
        name: string;
    }>;
    uploadLeaveAttachment(organizationId: string, file: UploadedImage): Promise<{
        key: string;
        url: string;
        name: string;
    }>;
    uploadAlertAttachment(organizationId: string, file: UploadedImage): Promise<{
        key: string;
        url: string;
        name: string;
    }>;
    uploadAttendanceAttachment(organizationId: string, file: UploadedImage): Promise<{
        key: string;
        url: string;
        name: string;
    }>;
    uploadPurchaseAttachment(organizationId: string, file: UploadedImage): Promise<{
        key: string;
        url: string;
        name: string;
    }>;
    private uploadNamedAttachment;
    deleteObject(key: string): Promise<void>;
}
export {};
//# sourceMappingURL=object-storage.service.d.ts.map