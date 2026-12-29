"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const express_1 = require("express");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const classTransformer = tslib_1.__importStar(require("class-transformer"));
const classValidator = tslib_1.__importStar(require("class-validator"));
const app_module_1 = require("./app/app.module");
const tenant_util_1 = require("./common/tenant.util");
const zod_exception_filter_1 = require("./common/zod-exception.filter");
function isAllowedOrigin(origin) {
    if (!origin) {
        return true;
    }
    try {
        const url = new URL(origin);
        return (0, tenant_util_1.isPlatformCorsHost)(url.hostname);
    }
    catch {
        return false;
    }
}
async function bootstrap() {
    // rawBody: required for WooCommerce X-WC-Webhook-Signature HMAC verify
    const app = await core_1.NestFactory.create(app_module_1.AppModule, {
        rawBody: true,
    });
    const globalPrefix = 'api';
    // ZKTeco ADMS devices call /iclock/* (not /api/iclock/*)
    app.setGlobalPrefix(globalPrefix, {
        exclude: [
            { path: 'iclock', method: common_1.RequestMethod.ALL },
            { path: 'iclock/(.*)', method: common_1.RequestMethod.ALL },
        ],
    });
    // ADMS posts text/plain ATTLOG bodies
    app.use('/iclock', (0, express_1.text)({ type: () => true, limit: '2mb' }));
    // SSE must not be buffered by Nginx / proxies, or live order events arrive late in batches.
    app.use(`/${globalPrefix}/crm/orders/meta/realtime`, (_req, res, next) => {
        res.setHeader('X-Accel-Buffering', 'no');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        next();
    });
    // Honor X-Forwarded-For from reverse proxy / CDN (set hop count via TRUST_PROXY)
    const trustProxy = process.env['TRUST_PROXY'];
    if (trustProxy === '1' || trustProxy === 'true') {
        app.set('trust proxy', 1);
    }
    else if (trustProxy && /^\d+$/.test(trustProxy)) {
        app.set('trust proxy', Number(trustProxy));
    }
    // Cap JSON / form body size (website webhooks stay small; uploads use multipart elsewhere).
    // NestFactory rawBody:true keeps Buffer for Woo HMAC; these parsers apply size limits.
    const bodyLimit = process.env['JSON_BODY_LIMIT'] ?? '512kb';
    app.useBodyParser('json', { limit: bodyLimit });
    app.useBodyParser('urlencoded', { limit: bodyLimit, extended: true });
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        transform: true,
        // Force the pipe to use the exact same class-transformer/class-validator
        // instances the DTO decorators registered metadata in. Without this, the
        // webpack bundle and node_modules copies diverge and nested DTOs (e.g.
        // product variants) get stripped to empty objects by whitelist.
        transformerPackage: classTransformer,
        validatorPackage: classValidator,
    }));
    app.useGlobalFilters(new zod_exception_filter_1.ZodExceptionFilter());
    app.enableCors({
        origin: (origin, callback) => {
            if (isAllowedOrigin(origin)) {
                callback(null, true);
                return;
            }
            callback(null, false);
        },
        credentials: true,
        methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
        allowedHeaders: [
            'Content-Type',
            'Authorization',
            'X-Tenant-Slug',
            'X-Laam-Ingest-Token',
            'X-Website-Token',
            'X-WC-Webhook-Signature',
        ],
    });
    const uploadsDir = (0, node_path_1.join)(process.cwd(), 'uploads');
    if (!(0, node_fs_1.existsSync)(uploadsDir)) {
        (0, node_fs_1.mkdirSync)(uploadsDir, { recursive: true });
    }
    app.useStaticAssets(uploadsDir, { prefix: '/api/uploads' });
    const swaggerConfig = new swagger_1.DocumentBuilder()
        .setTitle('Laam CRM API')
        .setDescription('Laam enterprise CRM REST API')
        .setVersion('0.0.1')
        .addBearerAuth()
        .build();
    const document = swagger_1.SwaggerModule.createDocument(app, swaggerConfig);
    swagger_1.SwaggerModule.setup('docs', app, document, {
        useGlobalPrefix: true,
        customSiteTitle: 'Laam CRM API Docs',
        customCssUrl: [
            'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css',
        ],
        customJs: [
            'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js',
            'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-standalone-preset.js',
        ],
        swaggerOptions: {
            persistAuthorization: true,
        },
    });
    const port = process.env['PORT'] ?? 3333;
    await app.listen(port);
    common_1.Logger.log(`Laam API running at http://localhost:${port}/${globalPrefix}`);
    common_1.Logger.log(`Swagger docs at http://localhost:${port}/${globalPrefix}/docs`);
}
bootstrap();
