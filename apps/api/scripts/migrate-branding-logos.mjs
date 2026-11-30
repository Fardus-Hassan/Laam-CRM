/**
 * Copy company logos that still live on this server's disk into the shared
 * file store, then point the company record at that link.
 *
 * Safe to run more than once. Logos that are already on the file store are skipped.
 * Without --apply it only prints what it would change.
 *
 * On the writer:
 *   cd /opt/laam-crm/apps/api
 *   UPLOADS_DIR=/opt/laam-crm/uploads node --env-file=/opt/laam-crm/.env scripts/migrate-branding-logos.mjs --apply
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(process.cwd(), 'package.json'));
const { PutObjectCommand, S3Client } = require('@aws-sdk/client-s3');
const { PrismaClient } = require('@prisma/client');

const APPLY = process.argv.includes('--apply');
const UPLOADS_DIR = process.env.UPLOADS_DIR || join(process.cwd(), 'uploads');
const VARIANTS = ['light', 'dark', 'favicon'];
const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function storageClient() {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const bucket = process.env.S3_BUCKET?.trim() || 'laam-uploads';
  const publicBase = (
    process.env.S3_PUBLIC_BASE_URL?.trim() ||
    (endpoint ? `${endpoint.replace(/\/+$/, '')}/${bucket}` : '')
  ).replace(/\/+$/, '');
  if (!endpoint || !publicBase) {
    throw new Error('S3_ENDPOINT and S3_PUBLIC_BASE_URL are required');
  }
  const client = new S3Client({
    endpoint,
    region: process.env.S3_REGION?.trim() || 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
    },
  });
  return { client, bucket, publicBase };
}

function localUploadPath(url) {
  const match = String(url).match(/\/api\/uploads\/([^/?#]+)\/([^/?#]+)/);
  if (!match) return null;
  const organizationId = decodeURIComponent(match[1]);
  const filename = decodeURIComponent(match[2]);
  if (
    !/^[a-zA-Z0-9_-]+$/.test(organizationId) ||
    !/^[a-zA-Z0-9._-]+$/.test(filename) ||
    filename.includes('..')
  ) {
    return null;
  }
  return { organizationId, filename, filePath: join(UPLOADS_DIR, organizationId, filename) };
}

async function main() {
  const { client, bucket, publicBase } = storageClient();
  const prisma = new PrismaClient();
  const summary = { moved: 0, skipped: 0, missing: 0 };

  try {
    const orgs = await prisma.organization.findMany({
      select: { id: true, slug: true, name: true, branding: true },
    });

    for (const org of orgs) {
      const branding =
        org.branding && typeof org.branding === 'object' && !Array.isArray(org.branding)
          ? { ...org.branding }
          : null;
      const logos =
        branding?.logos && typeof branding.logos === 'object' ? { ...branding.logos } : null;
      if (!logos) {
        continue;
      }

      let changed = false;
      for (const variant of VARIANTS) {
        const url = typeof logos[variant] === 'string' ? logos[variant].trim() : '';
        if (!url || url.startsWith(publicBase) || !url.includes('/api/uploads/')) {
          if (url) summary.skipped += 1;
          continue;
        }

        const local = localUploadPath(url);
        if (!local || local.organizationId !== org.id) {
          console.log(`skip ${org.slug} ${variant}: path is not this company's upload`);
          summary.missing += 1;
          continue;
        }

        let body;
        try {
          body = await readFile(local.filePath);
        } catch {
          console.log(`missing ${org.slug} ${variant}: ${local.organizationId}/${local.filename}`);
          summary.missing += 1;
          continue;
        }

        const dot = local.filename.lastIndexOf('.');
        const ext = dot >= 0 ? local.filename.slice(dot).toLowerCase() : '.png';
        const key = `orgs/${org.id}/branding/${variant}-${randomUUID()}${ext}`;
        const nextUrl = `${publicBase}/${key}`;
        console.log(`${APPLY ? 'move' : 'would move'} ${org.slug} ${variant} -> ${nextUrl}`);

        if (APPLY) {
          await client.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key: key,
              Body: body,
              ContentType: MIME[ext] || 'application/octet-stream',
              CacheControl: 'public, max-age=31536000, immutable',
            }),
          );
          logos[variant] = nextUrl;
          changed = true;
        }
        summary.moved += 1;
      }

      if (APPLY && changed) {
        await prisma.organization.update({
          where: { id: org.id },
          data: { branding: { ...branding, logos } },
        });
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(
    `${APPLY ? 'applied' : 'dry-run'} moved=${summary.moved} skipped=${summary.skipped} missing=${summary.missing}`,
  );
  if (summary.missing > 0) {
    process.exitCode = 2;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'migration failed');
  process.exit(1);
});
