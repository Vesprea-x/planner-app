export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024
export const MAX_ATTACHMENTS_PER_RECORD = 10

export const ATTACHMENT_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'pdf',
  'doc',
  'docx',
  'txt',
  'md'
] as const

export const ATTACHMENT_ACCEPT = ATTACHMENT_EXTENSIONS.map((extension) => `.${extension}`).join(',')

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif'])

const MIME_TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  md: 'text/markdown'
}

const ATTACHMENT_PREFIX = 'attachments/'
const GENERATED_PREFIX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_/i

export type AttachmentKind = 'image' | 'file'

export interface AttachmentUpload {
  name: string
  data: Uint8Array
}

export interface ImportAttachmentsInput {
  files: AttachmentUpload[]
  existingCount: number
}

export interface ImportAttachmentsResult {
  paths: string[]
}

export interface AttachmentPreview {
  path: string
  name: string
  kind: AttachmentKind
  mimeType: string
  dataUrl: string | null
}

export interface OpenAttachmentResult {
  path: string
}

export interface CleanupAttachmentsInput {
  paths: string[]
}

export interface CleanupAttachmentsResult {
  deleted: string[]
  kept: string[]
}

export function getAttachmentExtension(nameOrPath: string): string {
  const baseName = nameOrPath.split(/[\\/]/).pop() ?? ''
  const dotIndex = baseName.lastIndexOf('.')
  return dotIndex >= 0 ? baseName.slice(dotIndex + 1).toLowerCase() : ''
}

export function isAllowedAttachmentName(nameOrPath: string): boolean {
  return ATTACHMENT_EXTENSIONS.includes(
    getAttachmentExtension(nameOrPath) as (typeof ATTACHMENT_EXTENSIONS)[number]
  )
}

export function isImageAttachment(nameOrPath: string): boolean {
  return IMAGE_EXTENSIONS.has(getAttachmentExtension(nameOrPath))
}

export function attachmentKind(nameOrPath: string): AttachmentKind {
  return isImageAttachment(nameOrPath) ? 'image' : 'file'
}

export function attachmentMimeType(nameOrPath: string): string {
  return MIME_TYPES[getAttachmentExtension(nameOrPath)] ?? 'application/octet-stream'
}

function truncateFileName(name: string, maxLength = 100): string {
  if (name.length <= maxLength) {
    return name
  }

  const extension = getAttachmentExtension(name)
  const extensionSuffix = extension ? `.${extension}` : ''
  return `${name.slice(0, Math.max(1, maxLength - extensionSuffix.length))}${extensionSuffix}`
}

export function sanitizeAttachmentFileName(name: string): string {
  const baseName = name.split(/[\\/]/).pop() ?? ''
  const withoutForbidden = baseName
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_')
    .replace(/[. ]+$/u, '')
    .trim()

  return truncateFileName(withoutForbidden || 'file')
}

export function isValidAttachmentRelativePath(relativePath: string): boolean {
  if (typeof relativePath !== 'string' || !relativePath.startsWith(ATTACHMENT_PREFIX)) {
    return false
  }

  const fileName = relativePath.slice(ATTACHMENT_PREFIX.length)
  if (
    !fileName ||
    fileName === '.' ||
    fileName === '..' ||
    fileName.includes('/') ||
    fileName.includes('\\') ||
    fileName.includes('\u0000') ||
    fileName.length > 200
  ) {
    return false
  }

  return isAllowedAttachmentName(fileName)
}

export function getAttachmentFileName(relativePath: string): string {
  if (!relativePath.startsWith(ATTACHMENT_PREFIX)) {
    throw new Error('附件路径无效')
  }
  return relativePath.slice(ATTACHMENT_PREFIX.length)
}

export function displayAttachmentName(relativePath: string): string {
  const baseName = relativePath.split(/[\\/]/).pop() ?? relativePath
  return baseName.replace(GENERATED_PREFIX, '') || baseName
}
