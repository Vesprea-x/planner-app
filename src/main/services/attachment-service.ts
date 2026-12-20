import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { Buffer } from 'node:buffer'
import type Database from 'better-sqlite3'
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_RECORD,
  attachmentKind,
  attachmentMimeType,
  displayAttachmentName,
  getAttachmentFileName,
  isAllowedAttachmentName,
  isValidAttachmentRelativePath,
  sanitizeAttachmentFileName,
  type AttachmentPreview,
  type CleanupAttachmentsInput,
  type CleanupAttachmentsResult,
  type ImportAttachmentsInput,
  type ImportAttachmentsResult
} from '../../shared/attachments'

function toBuffer(value: unknown): Buffer {
  if (value instanceof Uint8Array) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength)
  }
  if (value instanceof ArrayBuffer) {
    return Buffer.from(new Uint8Array(value))
  }
  if (Array.isArray(value) && value.every((item) => typeof item === 'number')) {
    return Buffer.from(value as number[])
  }
  throw new Error('附件数据无效')
}

function validateUploadName(rawName: unknown): string {
  if (typeof rawName !== 'string' || rawName.trim() === '') {
    throw new Error('附件文件名无效')
  }
  if (rawName.includes('/') || rawName.includes('\\') || rawName.includes('\u0000')) {
    throw new Error('附件文件名不能包含路径')
  }

  const safeName = sanitizeAttachmentFileName(rawName)
  if (!isAllowedAttachmentName(safeName)) {
    throw new Error(`不支持的附件类型：${safeName}`)
  }
  return safeName
}

export class AttachmentService {
  constructor(
    private readonly attachmentsDir: string,
    private readonly db: Database.Database
  ) {
    mkdirSync(this.attachmentsDir, { recursive: true })
  }

  importFiles(input: ImportAttachmentsInput): ImportAttachmentsResult {
    if (!input || !Array.isArray(input.files)) {
      throw new Error('附件数据无效')
    }
    if (!Number.isInteger(input.existingCount) || input.existingCount < 0) {
      throw new Error('已有附件数量无效')
    }
    if (input.existingCount + input.files.length > MAX_ATTACHMENTS_PER_RECORD) {
      throw new Error(`每条记录最多保存 ${MAX_ATTACHMENTS_PER_RECORD} 个附件`)
    }

    const prepared = input.files.map((file) => {
      if (!file || typeof file !== 'object') {
        throw new Error('附件数据无效')
      }
      const safeName = validateUploadName(file.name)
      const buffer = toBuffer(file.data)
      if (buffer.byteLength > MAX_ATTACHMENT_BYTES) {
        throw new Error(`附件“${safeName}”超过 20 MB 限制`)
      }
      return { safeName, buffer }
    })

    const written: { absolutePath: string; relativePath: string }[] = []

    try {
      mkdirSync(this.attachmentsDir, { recursive: true })
      for (const file of prepared) {
        const storedName = `${randomUUID()}_${file.safeName}`
        const absolutePath = join(this.attachmentsDir, storedName)
        writeFileSync(absolutePath, file.buffer, { flag: 'wx' })
        written.push({
          absolutePath,
          relativePath: `attachments/${storedName}`
        })
      }
    } catch (error) {
      for (const file of written) {
        try {
          unlinkSync(file.absolutePath)
        } catch {
          // Best effort rollback: keep the original error.
        }
      }
      if (error instanceof Error) {
        throw new Error(`附件写入失败：${error.message}`)
      }
      throw new Error('附件写入失败')
    }

    return { paths: written.map((file) => file.relativePath) }
  }

  preview(relativePath: string): AttachmentPreview {
    const absolutePath = this.resolveStoredPath(relativePath)
    const fileName = getAttachmentFileName(relativePath)
    const kind = attachmentKind(fileName)
    const mimeType = attachmentMimeType(fileName)

    if (kind === 'image') {
      const data = readFileSync(absolutePath)
      return {
        path: relativePath,
        name: displayAttachmentName(relativePath),
        kind,
        mimeType,
        dataUrl: `data:${mimeType};base64,${data.toString('base64')}`
      }
    }

    return {
      path: relativePath,
      name: displayAttachmentName(relativePath),
      kind,
      mimeType,
      dataUrl: null
    }
  }

  resolveForOpen(relativePath: string): string {
    return this.resolveStoredPath(relativePath)
  }

  cleanup(input: CleanupAttachmentsInput): CleanupAttachmentsResult {
    if (!input || !Array.isArray(input.paths)) {
      throw new Error('附件路径数据无效')
    }

    const referencedPaths = this.readReferencedPaths()
    const deleted: string[] = []
    const kept: string[] = []
    const uniquePaths = new Set<string>()

    for (const path of input.paths) {
      if (!isValidAttachmentRelativePath(path)) {
        throw new Error('附件路径无效')
      }
      uniquePaths.add(path)
    }

    for (const relativePath of uniquePaths) {
      if (referencedPaths.has(relativePath)) {
        kept.push(relativePath)
        continue
      }

      const absolutePath = this.resolveStoredPathIfExists(relativePath)
      if (!absolutePath) {
        continue
      }

      try {
        unlinkSync(absolutePath)
        deleted.push(relativePath)
      } catch (error) {
        throw new Error(
          `无法删除附件文件：${error instanceof Error ? error.message : '未知错误'}`
        )
      }
    }

    return { deleted, kept }
  }

  private resolveStoredPath(relativePath: string): string {
    const absolutePath = this.resolveStoredPathIfExists(relativePath)
    if (!absolutePath) {
      throw new Error('附件文件不存在')
    }
    return absolutePath
  }

  private resolveStoredPathIfExists(relativePath: string): string | null {
    if (!isValidAttachmentRelativePath(relativePath)) {
      throw new Error('附件路径无效')
    }

    const fileName = getAttachmentFileName(relativePath)
    const root = resolve(this.attachmentsDir)
    const absolutePath = resolve(root, fileName)
    if (!absolutePath.startsWith(`${root}${sep}`)) {
      throw new Error('附件路径无效')
    }
    if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) {
      return null
    }
    return absolutePath
  }

  private readReferencedPaths(): Set<string> {
    const rows = this.db
      .prepare('SELECT photo_paths FROM module_items UNION ALL SELECT photo_paths FROM finance')
      .all() as { photo_paths: string }[]
    const paths = new Set<string>()

    for (const row of rows) {
      try {
        const parsed: unknown = JSON.parse(row.photo_paths)
        if (!Array.isArray(parsed)) {
          continue
        }
        for (const value of parsed) {
          if (typeof value === 'string' && isValidAttachmentRelativePath(value)) {
            paths.add(value)
          }
        }
      } catch {
        // Ignore malformed legacy rows instead of trusting arbitrary paths.
      }
    }

    const coverRows = this.db
      .prepare('SELECT cover_path FROM module_items WHERE cover_path IS NOT NULL')
      .all() as { cover_path: string }[]
    for (const row of coverRows) {
      if (isValidAttachmentRelativePath(row.cover_path)) {
        paths.add(row.cover_path)
      }
    }

    return paths
  }
}
