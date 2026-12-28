import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { link, mkdir, open, readFile, realpath, stat, unlink } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Request, Response } from 'express';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';

export const RESUME_MAX_BYTES = 5 * 1024 * 1024; // 5 MB (matches DB CHECK 5242880)
export const RESUME_MAX_VERSIONS = 20;

export const SUPPORTED_RESUME_MEDIA_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;
export type SupportedResumeMediaType = (typeof SUPPORTED_RESUME_MEDIA_TYPES)[number];

export type ResumeParseStatus = 'pending' | 'processing' | 'succeeded' | 'failed' | 'skipped';

export class ResumeVaultError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ResumeVaultError';
    this.status = status;
    this.code = code;
  }
}

export interface ResumeFileRecord {
  id: string;
  userId: string;
  institutionId: string | null;
  versionNumber: number;
  originalFilename: string;
  detectedMediaType: SupportedResumeMediaType;
  fileSizeBytes: number;
  contentSha256: string;
  isActive: boolean;
  parseStatus: ResumeParseStatus;
  extractedJson: Record<string, unknown> | null;
  parseError: string | null;
  parsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ResumeFileRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  version_number: number;
  storage_key: string;
  original_filename: string;
  detected_media_type: SupportedResumeMediaType;
  file_size_bytes: number;
  content_sha256: string;
  is_active: boolean;
  parse_status: ResumeParseStatus;
  extracted_json: unknown;
  parse_error: string | null;
  parsed_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const publicDirectory = resolve(fileURLToPath(new URL('../../dist', import.meta.url)));

function toIso(value: Date | string | null): string | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function inside(parent: string, candidate: string): boolean {
  const pathFromParent = relative(parent, candidate);
  return pathFromParent === ''
    || (pathFromParent !== '..'
      && !pathFromParent.startsWith(`..${sep}`)
      && !isAbsolute(pathFromParent));
}

function validStorageKey(value: string): boolean {
  return /^[0-9a-f-]{36}$/i.test(value);
}

export function resolveResumeStorageRoot(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.BALATALENT_RESUME_STORAGE_DIR?.trim();
  if (explicit) {
    if (!isAbsolute(explicit)) {
      throw new ResumeVaultError(503, 'resume_storage_invalid', 'BALATALENT_RESUME_STORAGE_DIR must be an absolute private path.');
    }
    return explicit;
  }
  const shared = env.INSTITUTION_DOCUMENT_STORAGE_DIR?.trim();
  if (shared && isAbsolute(shared)) {
    return resolve(shared, 'balatalent_resumes');
  }
  throw new ResumeVaultError(
    503,
    'resume_storage_unconfigured',
    'Private resume storage is not configured on this server.',
  );
}

async function ensurePrivateResumeDirectories(env: NodeJS.ProcessEnv = process.env): Promise<{
  root: string;
  quarantine: string;
  objects: string;
}> {
  const configuredRoot = resolve(resolveResumeStorageRoot(env));
  const resolvedPublicDirectory = existsSync(publicDirectory)
    ? await realpath(publicDirectory)
    : publicDirectory;
  if (inside(resolvedPublicDirectory, configuredRoot)) {
    throw new ResumeVaultError(503, 'resume_storage_invalid', 'Private resume storage must be outside the public web directory.');
  }

  await mkdir(configuredRoot, { recursive: true, mode: 0o700 });
  const root = await realpath(configuredRoot);
  if (inside(resolvedPublicDirectory, root)) {
    throw new ResumeVaultError(503, 'resume_storage_invalid', 'Private resume storage resolves inside the public web directory.');
  }

  const quarantine = resolve(root, 'quarantine');
  const objects = resolve(root, 'objects');
  await mkdir(quarantine, { recursive: true, mode: 0o700 });
  await mkdir(objects, { recursive: true, mode: 0o700 });
  const [realQuarantine, realObjects] = await Promise.all([realpath(quarantine), realpath(objects)]);
  if (!inside(root, realQuarantine) || !inside(root, realObjects)) {
    throw new ResumeVaultError(503, 'resume_storage_invalid', 'Resume storage directories must remain inside the private root.');
  }
  return { root, quarantine: realQuarantine, objects: realObjects };
}

async function removeFileQuietly(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return;
    }
    throw error;
  }
}

async function writeChunk(file: Awaited<ReturnType<typeof open>>, chunk: Buffer): Promise<void> {
  let offset = 0;
  while (offset < chunk.length) {
    const { bytesWritten } = await file.write(chunk, offset, chunk.length - offset);
    offset += bytesWritten;
  }
}

/**
 * Pure helper: validates PDF magic bytes (`%PDF-` + `%%EOF`) or DOCX ZIP structure
 * (`PK\x03\x04` containing `word/document.xml` entry marker).
 */
export function detectResumeMediaType(buffer: Buffer): SupportedResumeMediaType | null {
  if (buffer.length < 16) return null;

  // PDF check: %PDF- header + %%EOF trailer
  if (
    buffer.subarray(0, 5).toString('ascii') === '%PDF-'
    && buffer.subarray(Math.max(0, buffer.length - 2048)).includes(Buffer.from('%%EOF', 'ascii'))
  ) {
    return 'application/pdf';
  }

  // DOCX check: ZIP magic bytes + OOXML word/document.xml member present
  if (
    buffer[0] === 0x50
    && buffer[1] === 0x4b
    && buffer[2] === 0x03
    && buffer[3] === 0x04
    && buffer.includes(Buffer.from('word/document.xml', 'ascii'))
  ) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }

  return null;
}

export function sanitizeResumeFilename(raw: unknown, mediaType: SupportedResumeMediaType): string {
  const ext = mediaType === 'application/pdf' ? '.pdf' : '.docx';
  const text = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = text
    .replace(/[/\\]/g, '_')
    .replace(/[^A-Za-z0-9._ -]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  if (!cleaned) return `resume${ext}`;
  return cleaned.toLowerCase().endsWith(ext) ? cleaned : `${cleaned}${ext}`.slice(0, 200);
}

function mapRow(row: ResumeFileRow): ResumeFileRecord {
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    versionNumber: Number(row.version_number),
    originalFilename: row.original_filename,
    detectedMediaType: row.detected_media_type,
    fileSizeBytes: Number(row.file_size_bytes),
    contentSha256: row.content_sha256,
    isActive: row.is_active === true,
    parseStatus: row.parse_status,
    extractedJson: row.extracted_json && typeof row.extracted_json === 'object'
      ? (row.extracted_json as Record<string, unknown>)
      : null,
    parseError: row.parse_error,
    parsedAt: toIso(row.parsed_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

const SELECT_COLUMNS = `id, user_id, institution_id, version_number, storage_key, original_filename,
  detected_media_type, file_size_bytes, content_sha256, is_active, parse_status, extracted_json,
  parse_error, parsed_at, created_at, updated_at`;

export async function listResumeFiles(userId: string): Promise<ResumeFileRecord[]> {
  const { rows } = await pool.query<ResumeFileRow>(
    `SELECT ${SELECT_COLUMNS}
       FROM balatalent_resume_files
      WHERE user_id = $1 AND removed_at IS NULL
      ORDER BY version_number DESC
      LIMIT 30`,
    [userId],
  );
  return rows.map(mapRow);
}

export async function uploadResumeFile(
  request: Request,
  userId: string,
  actor: AuditActor,
): Promise<ResumeFileRecord> {
  const contentType = String(request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/octet-stream') {
    throw new ResumeVaultError(415, 'invalid_content_type', 'Upload resumes with Content-Type: application/octet-stream.');
  }

  const directories = await ensurePrivateResumeDirectories();
  const quarantinePath = resolve(directories.quarantine, `${randomUUID()}.part`);
  const file = await open(quarantinePath, 'wx', 0o600);

  let totalBytes = 0;
  let tooLarge = false;
  const hash = createHash('sha256');
  const chunks: Buffer[] = [];

  try {
    for await (const incoming of request) {
      const chunk = Buffer.isBuffer(incoming) ? incoming : Buffer.from(incoming as Uint8Array);
      totalBytes += chunk.byteLength;
      if (totalBytes > RESUME_MAX_BYTES) {
        tooLarge = true;
        continue;
      }
      hash.update(chunk);
      chunks.push(chunk);
      await writeChunk(file, chunk);
    }
    await file.sync();
  } catch (error) {
    await file.close().catch(() => undefined);
    await removeFileQuietly(quarantinePath);
    throw error;
  }
  await file.close();

  if (tooLarge) {
    await removeFileQuietly(quarantinePath);
    throw new ResumeVaultError(413, 'resume_too_large', 'Resume exceeds the 5 MB file size limit.');
  }
  if (totalBytes === 0) {
    await removeFileQuietly(quarantinePath);
    throw new ResumeVaultError(400, 'empty_resume_file', 'Choose a non-empty PDF or DOCX resume to upload.');
  }

  const fullBuffer = Buffer.concat(chunks);
  const detectedMediaType = detectResumeMediaType(fullBuffer);
  if (!detectedMediaType) {
    await removeFileQuietly(quarantinePath);
    throw new ResumeVaultError(415, 'unsupported_resume_format', 'Only valid PDF (.pdf) and Word (.docx) resumes are supported.');
  }

  const contentSha256 = hash.digest('hex');
  const originalFilename = sanitizeResumeFilename(request.query.filename, detectedMediaType);
  const profile = await getOrCreateBalaTalentProfile(userId);
  const storageKey = randomUUID();
  const finalPath = resolve(directories.objects, storageKey);
  if (!inside(directories.objects, finalPath)) {
    await removeFileQuietly(quarantinePath);
    throw new ResumeVaultError(500, 'invalid_storage_path', 'Resolved storage key is outside the private directory.');
  }

  let linkedFinal = false;
  try {
    await link(quarantinePath, finalPath);
    linkedFinal = true;
    await removeFileQuietly(quarantinePath);

    return await runAuditedTransaction(pool, async (client) => {
      const { rows: maxRows } = await client.query<{ latest_version: string | number }>(
        `SELECT COALESCE(MAX(version_number), 0) AS latest_version
           FROM balatalent_resume_files
          WHERE user_id = $1`,
        [userId],
      );
      const nextVersion = Number(maxRows[0]?.latest_version ?? 0) + 1;
      if (nextVersion > RESUME_MAX_VERSIONS) {
        throw new ResumeVaultError(409, 'resume_version_limit', 'Maximum resume version limit (20) reached.');
      }

      await client.query(
        `UPDATE balatalent_resume_files
            SET is_active = false,
                updated_at = now()
          WHERE user_id = $1 AND is_active = true AND removed_at IS NULL`,
        [userId],
      );

      const id = `btrf_${randomUUID()}`;
      const { rows } = await client.query<ResumeFileRow>(
        `INSERT INTO balatalent_resume_files
           (id, user_id, institution_id, version_number, storage_key, original_filename,
            detected_media_type, file_size_bytes, content_sha256, is_active, parse_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, 'pending')
         RETURNING ${SELECT_COLUMNS}`,
        [
          id,
          userId,
          profile.institutionId,
          nextVersion,
          storageKey,
          originalFilename,
          detectedMediaType,
          totalBytes,
          contentSha256,
        ],
      );

      const record = mapRow(rows[0]);
      await recordAuditEvent(client, {
        action: 'balatalent.resume_file_uploaded',
        actor,
        organizationId: profile.institutionId,
        resourceId: record.id,
        metadata: {
          media_type: detectedMediaType,
          file_size_bytes: totalBytes,
          version_number: nextVersion,
        },
      });
      return record;
    });
  } catch (error) {
    await removeFileQuietly(quarantinePath);
    if (linkedFinal) {
      await removeFileQuietly(finalPath);
    }
    throw error;
  }
}

export async function setActiveResumeFile(
  userId: string,
  fileId: string,
  actor: AuditActor,
): Promise<ResumeFileRecord> {
  return runAuditedTransaction(pool, async (client) => {
    const existing = await client.query<ResumeFileRow>(
      `SELECT ${SELECT_COLUMNS}
         FROM balatalent_resume_files
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [fileId, userId],
    );
    if (!existing.rows[0]) {
      throw new ResumeVaultError(404, 'resume_file_not_found', 'Resume file not found.');
    }

    await client.query(
      `UPDATE balatalent_resume_files
          SET is_active = false,
              updated_at = now()
        WHERE user_id = $1 AND is_active = true AND removed_at IS NULL`,
      [userId],
    );

    const { rows } = await client.query<ResumeFileRow>(
      `UPDATE balatalent_resume_files
          SET is_active = true,
              updated_at = now()
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
      RETURNING ${SELECT_COLUMNS}`,
      [fileId, userId],
    );
    const updated = mapRow(rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.resume_file_uploaded',
      actor,
      organizationId: updated.institutionId,
      resourceId: updated.id,
      metadata: {
        media_type: updated.detectedMediaType,
        file_size_bytes: updated.fileSizeBytes,
        version_number: updated.versionNumber,
      },
    });
    return updated;
  });
}

export async function streamResumeFileContent(
  response: Response,
  userId: string,
  fileId: string,
  download: boolean,
): Promise<void> {
  const { rows } = await pool.query<Pick<ResumeFileRow, 'storage_key' | 'detected_media_type' | 'original_filename'>>(
    `SELECT storage_key, detected_media_type, original_filename
       FROM balatalent_resume_files
      WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
      LIMIT 1`,
    [fileId, userId],
  );
  const row = rows[0];
  if (!row || !validStorageKey(row.storage_key)) {
    throw new ResumeVaultError(404, 'resume_file_not_found', 'Resume file not found.');
  }

  const directories = await ensurePrivateResumeDirectories();
  const filePath = resolve(directories.objects, row.storage_key);
  if (!inside(directories.objects, filePath)) {
    throw new ResumeVaultError(500, 'invalid_storage_path', 'Stored resume path is invalid.');
  }

  try {
    await stat(filePath);
  } catch {
    throw new ResumeVaultError(404, 'resume_file_missing', 'Stored resume file is no longer available on disk.');
  }

  const safeFilename = row.original_filename.replace(/"/g, '_');
  response.set({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'",
    'X-Frame-Options': 'SAMEORIGIN',
    'Content-Type': row.detected_media_type,
    'Content-Disposition': download ? `attachment; filename="${safeFilename}"` : 'inline',
  });

  const stream = createReadStream(filePath);
  stream.on('error', (error) => {
    if (!response.headersSent) {
      response.status(500).json({ error: 'Unable to read resume file.' });
    } else {
      response.destroy(error);
    }
  });
  stream.pipe(response);
}

export async function archiveResumeFile(
  userId: string,
  fileId: string,
  actor: AuditActor,
): Promise<ResumeFileRecord> {
  let storageKeyToUnlink: string | null = null;

  const archived = await runAuditedTransaction(pool, async (client) => {
    const { rows } = await client.query<ResumeFileRow>(
      `UPDATE balatalent_resume_files
          SET is_active = false,
              removed_at = now(),
              updated_at = now()
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
      RETURNING ${SELECT_COLUMNS}`,
      [fileId, userId],
    );
    if (!rows[0]) {
      throw new ResumeVaultError(404, 'resume_file_not_found', 'Resume file not found.');
    }
    storageKeyToUnlink = rows[0].storage_key;
    const record = mapRow(rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.resume_file_archived',
      actor,
      organizationId: record.institutionId,
      resourceId: record.id,
      metadata: {
        version_number: record.versionNumber,
      },
    });
    return record;
  });

  // Delete physical private resume bytes after DB soft-archive commits.
  if (storageKeyToUnlink && validStorageKey(storageKeyToUnlink)) {
    try {
      const directories = await ensurePrivateResumeDirectories();
      const filePath = resolve(directories.objects, storageKeyToUnlink);
      if (inside(directories.objects, filePath)) {
        await removeFileQuietly(filePath);
      }
    } catch {
      // Physical cleanup failure does not undo the soft-archive; log without PII.
      console.error(JSON.stringify({ event: 'balatalent.resume_unlink_failed', fileId }));
    }
  }

  return archived;
}

/**
 * Internal owner-verified reader for server-side text extraction (`resumeParserService.ts`).
 */
export async function readResumeFileForParsing(
  userId: string,
  fileId: string,
): Promise<{ record: ResumeFileRecord; buffer: Buffer }> {
  const { rows } = await pool.query<ResumeFileRow>(
    `SELECT ${SELECT_COLUMNS}
       FROM balatalent_resume_files
      WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
      LIMIT 1`,
    [fileId, userId],
  );
  const row = rows[0];
  if (!row || !validStorageKey(row.storage_key)) {
    throw new ResumeVaultError(404, 'resume_file_not_found', 'Resume file not found.');
  }
  const directories = await ensurePrivateResumeDirectories();
  const filePath = resolve(directories.objects, row.storage_key);
  if (!inside(directories.objects, filePath)) {
    throw new ResumeVaultError(500, 'invalid_storage_path', 'Stored resume path is invalid.');
  }
  const buffer = await readFile(filePath);
  return { record: mapRow(row), buffer };
}
