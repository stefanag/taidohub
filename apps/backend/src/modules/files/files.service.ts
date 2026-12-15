import { randomUUID } from 'node:crypto';
import { createReadStream, type ReadStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FILE_EXTENSIONS, publicFilePath, type FilePurpose } from '@repo/contracts/files';
import { FilesRoutes } from '@repo/contracts/routes';

import { type Env } from '../../config/env.schema.js';
import { type AppAbility } from '../../infrastructure/ability/ability.types.js';

import { checkFileContent, mediaType } from './file-content.js';
import { FILE_PURPOSE_RULES } from './file-purposes.js';
import { FilesRepository } from './files.repository.js';

import type { DrizzleExecutor } from '../../infrastructure/database/client.js';
import type { DbStoredFile } from '../../infrastructure/database/schema/index.js';

/** An upload as it arrived: the raw request body and its headers. */
export interface Upload {
  contentType: string | undefined;
  /** The request body; a Buffer when the raw body parser read it. */
  body: unknown;
  /** The name it had on the uploader's device, if the client sent one. */
  originalName?: string | null;
}

/**
 * Stores uploaded files on the file area (`UPLOAD_DIR`) and their metadata
 * in `stored_files`. Other modules inject this service; nothing else touches
 * the file area.
 *
 * Layout: `<UPLOAD_DIR>/public/<id>.<ext>` (served at `/files/<id>.<ext>`)
 * and `<UPLOAD_DIR>/private/<id>.<ext>` (read only through
 * `GET /api/files/:id`). A file never changes: a new upload is a new file
 * with a new id, so public URLs can be cached for good.
 */
@Injectable()
export class FilesService implements OnModuleInit {
  private readonly logger = new Logger(FilesService.name);
  private readonly root: string;

  constructor(
    private readonly repo: FilesRepository,
    config: ConfigService<Env, true>,
  ) {
    this.root = resolve(config.get('UPLOAD_DIR', { infer: true }));
  }

  async onModuleInit(): Promise<void> {
    await mkdir(join(this.root, 'public'), { recursive: true });
    await mkdir(join(this.root, 'private'), { recursive: true });
  }

  /** The directory the web server serves at `/files/`. */
  get publicDir(): string {
    return join(this.root, 'public');
  }

  /**
   * Checks an upload against its purpose and writes it to the file area,
   * then calls `link` with the new file (inside `tx` when given) so the
   * owner can point at it. If `link` fails, the new file is removed again.
   * Returns the new file. The caller removes the file it replaced with
   * {@link remove}, after its transaction.
   */
  async store<T>(
    purpose: FilePurpose,
    upload: Upload,
    userId: string | null,
    link: (file: DbStoredFile) => Promise<T>,
  ): Promise<{ file: DbStoredFile; linked: T }> {
    const rules = FILE_PURPOSE_RULES[purpose];
    const type = mediaType(upload.contentType);
    if (!Buffer.isBuffer(upload.body)) {
      throw invalid(`Send the file itself as the body, with one of: ${rules.types.join(', ')}.`);
    }
    const data = upload.body;
    if (data.length > rules.maxBytes) {
      throw new PayloadTooLargeException({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: `The file is larger than ${rules.maxBytes} bytes.`,
          params: { maxBytes: rules.maxBytes },
        },
      });
    }
    const reason = checkFileContent(type, data, rules.types);
    if (reason) throw invalid(reason);

    const id = randomUUID();
    const path = this.pathOf({ id, visibility: rules.visibility, contentType: type });
    // Written outside the served folders and renamed, so no one reads half a file.
    const partial = join(this.root, `.partial-${id}`);
    await writeFile(partial, data, { flag: 'wx' });
    await rename(partial, path);
    try {
      const file = await this.repo.insert({
        id,
        purpose,
        visibility: rules.visibility,
        contentType: type,
        sizeBytes: data.length,
        originalName: cleanName(upload.originalName),
        createdByUserId: userId,
      });
      const linked = await link(file);
      return { file, linked };
    } catch (err) {
      await rm(path, { force: true });
      await this.repo.delete(id).catch(() => undefined);
      throw err;
    }
  }

  /**
   * Removes a file: its row, then its bytes. Nothing happens for null or a
   * file that is already gone. Call it after the owner stopped pointing at
   * the file.
   */
  async remove(id: string | null, tx?: DrizzleExecutor): Promise<void> {
    if (!id) return;
    const row = await this.repo.delete(id, tx);
    if (!row) return;
    await rm(this.pathOf(row), { force: true }).catch((err: unknown) => {
      // The row is gone, so the file is unreachable; log it and carry on.
      this.logger.warn(`Could not delete ${this.pathOf(row)}: ${String(err)}`);
    });
  }

  /** The URL each file is read at, by id: `/files/<id>.<ext>` or `/api/files/<id>`. */
  async urls(ids: (string | null)[]): Promise<Map<string, string>> {
    const rows = await this.repo.findByIds([...new Set(ids.filter((id) => id !== null))]);
    return new Map(rows.map((row) => [row.id, urlOf(row)]));
  }

  /**
   * Opens a file for `GET /api/files/:id`. Anyone signed in reaches this;
   * the file's purpose decides with the user's ability whether they may
   * read it.
   */
  async open(
    id: string,
    ability: AppAbility,
  ): Promise<{ file: DbStoredFile; size: number; stream: ReadStream }> {
    const file = await this.repo.findById(id);
    const rules = file ? FILE_PURPOSE_RULES[file.purpose as FilePurpose] : undefined;
    if (!file || !rules) throw notFound(id);
    if (!rules.canRead(ability, file)) {
      throw new ForbiddenException({
        error: { code: 'FORBIDDEN', message: 'You may not read this file.' },
      });
    }
    const path = this.pathOf(file);
    const size = await stat(path).then(
      (s) => s.size,
      () => null,
    );
    // A row without its bytes: a pseudonymised copy does not carry private files.
    if (size === null) throw notFound(id);
    return { file, size, stream: createReadStream(path) };
  }

  private pathOf(file: Pick<DbStoredFile, 'id' | 'visibility' | 'contentType'>): string {
    const ext = FILE_EXTENSIONS[file.contentType];
    return join(this.root, file.visibility, ext ? `${file.id}.${ext}` : file.id);
  }
}

function urlOf(file: DbStoredFile): string {
  return file.visibility === 'public'
    ? publicFilePath(file.id, file.contentType)
    : FilesRoutes.byId(file.id);
}

/** Keeps the name readable but harmless: no folders, no control characters, at most 200 characters. */
function cleanName(name: string | null | undefined): string | null {
  if (!name) return null;
  const base = name.split(/[\\/]/).pop() ?? '';
  const clean = [...base]
    .filter((c) => c >= ' ' && c !== '\u007f')
    .join('')
    .trim()
    .slice(0, 200);
  return clean.length > 0 ? clean : null;
}

function invalid(message: string): BadRequestException {
  return new BadRequestException({ error: { code: 'FILE_INVALID', message } });
}

function notFound(id: string): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: `File ${id} not found.` },
  });
}
