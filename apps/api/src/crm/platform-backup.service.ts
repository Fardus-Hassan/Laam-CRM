import { spawn } from 'node:child_process';
import { createCipheriv, randomBytes } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { unlink } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';

const CHECK_MS = 10 * 60_000;
const KEEP_DAYS = 14;
const STATUS_DIR = '/var/lib/laam-backup';
const STATUS_FILE = `${STATUS_DIR}/status.json`;
const KEY_FILE = '/etc/laam-backup.key';
const PREFIX = 'db-backups/';

@Injectable()
export class PlatformBackupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PlatformBackupService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, CHECK_MS);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick() {
    if (this.running) return;
    if (!(await databaseIsWritable(this.prisma))) return;
    if (!this.backupDue()) return;
    this.running = true;
    try {
      await this.runBackup();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.writeStatus(false, message);
      this.logger.error(`Database backup failed: ${message}`);
    } finally {
      this.running = false;
    }
  }

  private backupDue(): boolean {
    const hour = Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Dhaka',
        hour: '2-digit',
        hourCycle: 'h23',
      }).format(new Date()),
    );
    if (!existsSync(STATUS_FILE)) return true;
    if (hour < 2) return false;
    try {
      const status = JSON.parse(readFileSync(STATUS_FILE, 'utf8')) as { ok?: boolean; day?: string };
      return !(status.ok && status.day === this.dhakaDay());
    } catch {
      return true;
    }
  }

  private dhakaDay(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  private async runBackup() {
    const endpoint = process.env['S3_ENDPOINT']?.trim();
    const bucket = process.env['S3_BUCKET']?.trim();
    if (!endpoint || !bucket) throw new Error('Backup storage is not configured');
    if (!existsSync(KEY_FILE)) throw new Error('Backup key is missing');

    mkdirSync(STATUS_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dumpPath = `${STATUS_DIR}/laam-${stamp}.dump`;
    const encPath = `${dumpPath}.enc`;
    try {
      await this.dumpDatabase(dumpPath);
      await this.encryptFile(dumpPath, encPath);
      const key = `${PREFIX}laam-${this.dhakaDay()}-${randomBytes(16).toString('hex')}.dump.enc`;
      await this.upload(bucket, key, encPath);
      try {
        await this.prune(bucket);
      } catch (error) {
        this.logger.warn(
          `Old backup cleanup failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      this.writeStatus(true, key);
      this.logger.log(`Database backup stored as ${key}`);
    } finally {
      await unlink(dumpPath).catch(() => undefined);
      await unlink(encPath).catch(() => undefined);
    }
  }

  private dumpDatabase(target: string): Promise<void> {
    const bin = [
      '/usr/pgsql-18/bin/pg_dump',
      '/usr/lib/postgresql/18/bin/pg_dump',
      '/usr/bin/pg_dump',
    ].find((path) => existsSync(path));
    if (!bin) return Promise.reject(new Error('pg_dump is missing'));
    return new Promise((resolve, reject) => {
      const child = spawn(
        'sudo',
        ['-u', 'postgres', bin, '-d', 'laam', '-Fc', '-f', target],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
      let stderr = '';
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });
      child.on('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(stderr.trim().slice(-300) || 'pg_dump failed'));
      });
    });
  }

  private async encryptFile(source: string, target: string) {
    const key = Buffer.from(readFileSync(KEY_FILE, 'utf8').trim(), 'hex');
    if (key.length !== 32) throw new Error('Backup key is invalid');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const output = createWriteStream(target);
    output.write(iv);
    await pipeline(createReadStream(source), cipher, output);
    const tag = cipher.getAuthTag();
    await new Promise<void>((resolve, reject) => {
      const tail = createWriteStream(target, { flags: 'a' });
      tail.on('error', reject);
      tail.end(tag, () => resolve());
    });
  }

  private client(): S3Client {
    return new S3Client({
      endpoint: process.env['S3_ENDPOINT'],
      region: process.env['S3_REGION']?.trim() || 'us-east-1',
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env['S3_ACCESS_KEY_ID'] ?? '',
        secretAccessKey: process.env['S3_SECRET_ACCESS_KEY'] ?? '',
      },
    });
  }

  private async upload(bucket: string, key: string, filePath: string) {
    await this.client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: createReadStream(filePath),
        ContentLength: statSync(filePath).size,
        ContentType: 'application/octet-stream',
      }),
    );
  }

  private async prune(bucket: string) {
    const client = this.client();
    const cutoff = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
    let token: string | undefined;
    do {
      const page = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: PREFIX,
          ContinuationToken: token,
        }),
      );
      for (const item of page.Contents ?? []) {
        if (!item.Key || !item.LastModified) continue;
        if (item.LastModified.getTime() >= cutoff) continue;
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: item.Key }));
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
  }

  private writeStatus(ok: boolean, message: string) {
    mkdirSync(STATUS_DIR, { recursive: true });
    writeFileSync(
      STATUS_FILE,
      JSON.stringify({
        ok,
        day: this.dhakaDay(),
        at: new Date().toISOString(),
        message,
      }),
    );
  }
}
