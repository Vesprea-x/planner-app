import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Buffer } from 'node:buffer'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AttachmentService } from '../../src/main/services/attachment-service'
import { ModuleService } from '../../src/main/services/module-service'
import {
  MAX_ATTACHMENT_BYTES,
  getAttachmentFileName,
  type AttachmentUpload
} from '../../src/shared/attachments'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

describe('M4a preset record modules and attachments', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined
  let attachments: AttachmentService
  let modules: ModuleService

  function openServices(): void {
    if (!handle) {
      throw new Error('database handle is not open')
    }
    attachments = new AttachmentService(handle.paths.attachments, handle.connection)
    modules = new ModuleService(handle.connection, attachments)
  }

  function reopen(): void {
    handle?.close()
    handle = openPlannerDatabase(temp.dir)
    openServices()
  }

  function upload(name: string, bytes: readonly number[] = [1, 2, 3]): AttachmentUpload {
    return { name, data: Uint8Array.from(bytes) }
  }

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    openServices()
  })

  afterEach(() => {
    handle?.close()
    handle = undefined
    temp.cleanup()
  })

  it('IT-MODULE-01 books page supports required fields, sorting, edit, delete and persistence', () => {
    const created = modules.createItem({
      moduleKey: 'books',
      title: '小王子',
      extra: { book_type: '童话', finish_date: '2026-12-19' },
      reflection: '重读一遍'
    })

    expect(created.module).toMatchObject({ key: 'books', name: '阅读', kind: 'preset' })
    const first = created.items[0]!
    expect(first).toMatchObject({
      title: '小王子',
      recordDate: '2026-12-19',
      reflection: '重读一遍',
      extra: { book_type: '童话', finish_date: '2026-12-19' },
      photoPaths: []
    })

    modules.createItem({
      moduleKey: 'books',
      title: '夜航船',
      extra: { book_type: '历史', finish_date: '2026-12-20' }
    })

    const page = modules.getPage('books')
    expect(page.items.map((item) => item.title)).toEqual(['夜航船', '小王子'])
    expect(page.items.map((item) => item.recordDate)).toEqual(['2026-12-20', '2026-12-19'])

    const updated = modules.updateItem({
      id: first.id,
      moduleKey: 'books',
      title: '小王子（修订）',
      extra: { book_type: '童话', finish_date: '2026-12-21' },
      reflection: '写了新感想',
      photoPaths: []
    })
    expect(updated.items.find((item) => item.id === first.id)).toMatchObject({
      title: '小王子（修订）',
      recordDate: '2026-12-21',
      reflection: '写了新感想'
    })

    reopen()
    expect(modules.getPage('books').items.find((item) => item.id === first.id)).toMatchObject({
      title: '小王子（修订）',
      recordDate: '2026-12-21',
      reflection: '写了新感想'
    })

    expect(() =>
      modules.createItem({
        moduleKey: 'books',
        title: '缺少类型',
        extra: { finish_date: '2026-12-20' }
      })
    ).toThrow('类型不能为空')

    const afterDelete = modules.deleteItem({ moduleKey: 'books', id: first.id, deleteFiles: false })
    expect(afterDelete.items.map((item) => item.title)).toEqual(['夜航船'])
  })

  it('IT-MODULE-02 movies page supports the four watch types and rejects invalid options', () => {
    const types = ['电影', '电视剧', '动画', '综艺']
    types.forEach((watchType, index) => {
      modules.createItem({
        moduleKey: 'movies',
        title: `作品 ${index + 1}`,
        extra: { watch_type: watchType, watch_date: `2026-12-1${index}` },
        reflection: `观后感 ${index + 1}`
      })
    })

    const page = modules.getPage('movies')
    expect(page.module.fields.find((field) => field.key === 'watch_type')?.options).toEqual(types)
    expect(page.items).toHaveLength(4)
    expect(new Set(page.items.map((item) => item.extra.watch_type))).toEqual(new Set(types))
    expect(() =>
      modules.createItem({
        moduleKey: 'movies',
        title: '错误类型',
        extra: { watch_type: '纪录片', watch_date: '2026-12-15' }
      })
    ).toThrow('类型不在可选范围内')
  })

  it('IT-MODULE-03 sports page validates and normalizes duration minutes', () => {
    const created = modules.createItem({
      moduleKey: 'sports',
      title: '晨跑',
      extra: {
        sport_type: '跑步',
        sport_date: '2026-12-18',
        duration_minutes: '45'
      }
    })

    expect(created.items[0]).toMatchObject({
      recordDate: '2026-12-18',
      extra: { sport_type: '跑步', sport_date: '2026-12-18', duration_minutes: 45 }
    })

    expect(() =>
      modules.createItem({
        moduleKey: 'sports',
        title: '晨跑',
        extra: { sport_type: '跑步', sport_date: '2026-12-18', duration_minutes: '45.5' }
      })
    ).toThrow('时长必须是大于等于 0 的整数分钟')

    expect(() =>
      modules.createItem({
        moduleKey: 'sports',
        title: '晨跑',
        extra: { sport_type: '跑步', sport_date: '2026-12-18', duration_minutes: '-1' }
      })
    ).toThrow('时长必须是大于等于 0 的整数分钟')

    expect(() =>
      modules.createItem({
        moduleKey: 'sports',
        title: '晨跑',
        extra: { sport_type: '跑步', sport_date: '2026-12-18', duration_minutes: 'abc' }
      })
    ).toThrow('时长（分钟）必须是数字')
  })

  it('IT-MODULE-04 food page persists content, reflection and deletion', () => {
    const created = modules.createItem({
      moduleKey: 'food',
      title: '阿婆面馆',
      extra: { food_date: '2026-12-17', content: '一碗热汤面' },
      reflection: '暖和'
    })
    const item = created.items[0]!
    expect(item.extra.content).toBe('一碗热汤面')

    const updated = modules.updateItem({
      id: item.id,
      moduleKey: 'food',
      title: '阿婆面馆',
      extra: { food_date: '2026-12-17', content: '一碗热汤面和溏心蛋' },
      reflection: '更暖和',
      photoPaths: []
    })
    expect(updated.items[0]).toMatchObject({
      extra: { food_date: '2026-12-17', content: '一碗热汤面和溏心蛋' },
      reflection: '更暖和'
    })

    expect(() =>
      modules.createItem({
        moduleKey: 'food',
        title: '缺少内容',
        extra: { food_date: '2026-12-17' }
      })
    ).toThrow('内容不能为空')

    const deleted = modules.deleteItem({ moduleKey: 'food', id: item.id, deleteFiles: false })
    expect(deleted.items).toHaveLength(0)
    expect(() =>
      modules.deleteItem({ moduleKey: 'food', id: item.id, deleteFiles: false })
    ).toThrow('记录不存在')
  })

  it('IT-MODULE-05 study page uses the base date and has an optional note file', () => {
    const created = modules.createItem({
      moduleKey: 'study',
      title: '类型系统',
      recordDate: '2026-12-15',
      extra: { study_content: '学习联合类型与收窄', note_file: 'types.md' }
    })
    const item = created.items[0]!
    expect(item).toMatchObject({
      recordDate: '2026-12-15',
      extra: { study_content: '学习联合类型与收窄', note_file: 'types.md' }
    })

    const updated = modules.updateItem({
      id: item.id,
      moduleKey: 'study',
      title: '类型系统',
      recordDate: '2026-12-16',
      extra: { study_content: '复习联合类型与收窄', note_file: 'types-v2.md' },
      reflection: '做了几道题',
      photoPaths: []
    })
    expect(updated.items[0]).toMatchObject({
      recordDate: '2026-12-16',
      extra: { study_content: '复习联合类型与收窄', note_file: 'types-v2.md' }
    })

    const withoutNote = modules.createItem({
      moduleKey: 'study',
      title: '只看书',
      recordDate: '2026-12-14',
      extra: { study_content: '读了一章' }
    })
    expect(withoutNote.items.find((entry) => entry.title === '只看书')?.extra).toEqual({
      study_content: '读了一章'
    })

    expect(() =>
      modules.createItem({
        moduleKey: 'study',
        title: '没有日期',
        extra: { study_content: '无法保存' }
      })
    ).toThrow('记录日期无效')
  })

  it('IT-MODULE-06 travel page supports optional companions and semantic date consistency', () => {
    const created = modules.createItem({
      moduleKey: 'travel',
      title: '苏州',
      extra: {
        travel_date: '2026-12-05',
        location: '苏州平江路',
        companions: '家人'
      }
    })
    expect(created.items[0]).toMatchObject({
      title: '苏州',
      recordDate: '2026-12-05',
      extra: { travel_date: '2026-12-05', location: '苏州平江路', companions: '家人' }
    })

    expect(() =>
      modules.createItem({
        moduleKey: 'travel',
        title: '缺少地点',
        extra: { travel_date: '2026-12-05' }
      })
    ).toThrow('地点不能为空')

    expect(() =>
      modules.createItem({
        moduleKey: 'travel',
        title: '日期不一致',
        recordDate: '2026-12-06',
        extra: { travel_date: '2026-12-05', location: '苏州' }
      })
    ).toThrow('记录日期必须与业务日期一致')

    expect(() => modules.getPage('not-a-module')).toThrow('未找到记录模块')
  })

  it('IT-MODULE-08 six preset modules share the unified definition and item tables', () => {
    const entries = [
      ['books', '书', { book_type: '文学', finish_date: '2026-01-01' }],
      ['movies', '影', { watch_type: '电影', watch_date: '2026-01-02' }],
      ['sports', '动', { sport_type: '跑步', sport_date: '2026-01-03', duration_minutes: 20 }],
      ['food', '食', { food_date: '2026-01-04', content: '面' }],
      ['study', '学', { study_content: '一章' }],
      ['travel', '行', { travel_date: '2026-01-06', location: '苏州' }]
    ] as const

    entries.forEach(([moduleKey, title, extra], index) => {
      modules.createItem({
        moduleKey,
        title,
        recordDate: moduleKey === 'study' ? `2026-01-0${index + 1}` : undefined,
        extra
      })
    })

    const tables = handle!.getStatus().tables
    expect(tables).toHaveLength(18)
    expect(tables).toEqual(
      expect.arrayContaining([
        'module_defs',
        'module_items',
        'schema_version',
        'weekly_plan_items',
        'yearly_goals'
      ])
    )
    expect(tables).not.toEqual(
      expect.arrayContaining(['books', 'movies', 'sports', 'food', 'study', 'travel'])
    )

    const counts = handle!.connection
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM module_defs WHERE kind = 'preset') AS definitions,
           (SELECT COUNT(*) FROM module_items) AS items`
      )
      .get() as { definitions: number; items: number }
    expect(counts).toEqual({ definitions: 6, items: 6 })

    const rows = handle!.connection
      .prepare(
        `SELECT md.module_key AS moduleKey, mi.record_date AS recordDate
           FROM module_items mi
           JOIN module_defs md ON md.id = mi.module_id
          ORDER BY md.module_key`
      )
      .all() as { moduleKey: string; recordDate: string }[]
    expect(rows).toEqual([
      { moduleKey: 'books', recordDate: '2026-01-01' },
      { moduleKey: 'food', recordDate: '2026-01-04' },
      { moduleKey: 'movies', recordDate: '2026-01-02' },
      { moduleKey: 'sports', recordDate: '2026-01-03' },
      { moduleKey: 'study', recordDate: '2026-01-05' },
      { moduleKey: 'travel', recordDate: '2026-01-06' }
    ])
  })

  it('IT-ATTACH-01 imports files with generated relative paths and previews images as data URLs', () => {
    const imageBytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])
    const imported = attachments.importFiles({
      files: [
        { name: '封面.png', data: imageBytes },
        upload('读书笔记.txt')
      ],
      existingCount: 0
    })

    expect(imported.paths).toHaveLength(2)
    const [imagePath, textPath] = imported.paths
    expect(imagePath).toMatch(/^attachments\/[0-9a-f-]{36}_封面\.png$/)
    expect(textPath).toMatch(/^attachments\/[0-9a-f-]{36}_读书笔记\.txt$/)

    const imageAbsolute = join(handle!.paths.attachments, getAttachmentFileName(imagePath!))
    const textAbsolute = join(handle!.paths.attachments, getAttachmentFileName(textPath!))
    expect(existsSync(imageAbsolute)).toBe(true)
    expect(existsSync(textAbsolute)).toBe(true)
    expect([...readFileSync(imageAbsolute)]).toEqual([...imageBytes])

    const imagePreview = attachments.preview(imagePath!)
    expect(imagePreview).toMatchObject({
      path: imagePath,
      name: '封面.png',
      kind: 'image',
      mimeType: 'image/png',
      dataUrl: `data:image/png;base64,${Buffer.from(imageBytes).toString('base64')}`
    })
    expect(attachments.preview(textPath!)).toMatchObject({
      path: textPath,
      name: '读书笔记.txt',
      kind: 'file',
      mimeType: 'text/plain',
      dataUrl: null
    })
    expect(existsSync(attachments.resolveForOpen(imagePath!))).toBe(true)

    const created = modules.createItem({
      moduleKey: 'books',
      title: '带附件的书',
      extra: { book_type: '摄影', finish_date: '2026-12-19' },
      photoPaths: imported.paths
    })
    const item = created.items[0]!
    expect(item.photoPaths).toEqual(imported.paths)

    const updated = modules.updateItem({
      id: item.id,
      moduleKey: 'books',
      title: '带附件的书',
      extra: { book_type: '摄影', finish_date: '2026-12-19' },
      photoPaths: [imagePath!]
    })
    expect(updated.items[0]!.photoPaths).toEqual([imagePath])
    expect(existsSync(imageAbsolute)).toBe(true)
    expect(existsSync(textAbsolute)).toBe(false)
  })

  it('IT-ATTACH-02 rejects bad types, oversize files, excessive counts and unsafe paths', () => {
    expect(() =>
      attachments.importFiles({
        files: [{ name: 'notes.exe', data: Uint8Array.from([1]) }],
        existingCount: 0
      })
    ).toThrow('不支持的附件类型：notes.exe')

    expect(() =>
      attachments.importFiles({
        files: [{ name: '..\\escape.png', data: Uint8Array.from([1]) }],
        existingCount: 0
      })
    ).toThrow('附件文件名不能包含路径')

    expect(() =>
      attachments.importFiles({
        files: [{ name: 'too-big.pdf', data: new Uint8Array(MAX_ATTACHMENT_BYTES + 1) }],
        existingCount: 0
      })
    ).toThrow('超过 20 MB 限制')

    expect(() =>
      attachments.importFiles({
        files: [upload('a.png'), upload('b.png')],
        existingCount: 9
      })
    ).toThrow('每条记录最多保存 10 个附件')

    expect(readdirSync(handle!.paths.attachments)).toEqual([])

    expect(() => attachments.preview('attachments/../secret.png')).toThrow('附件路径无效')
    expect(() => attachments.resolveForOpen('other/file.png')).toThrow('附件路径无效')
    expect(() => attachments.cleanup({ paths: ['attachments/../secret.png'] })).toThrow(
      '附件路径无效'
    )
    expect(() =>
      modules.createItem({
        moduleKey: 'books',
        title: '坏路径',
        extra: { book_type: '文学', finish_date: '2026-12-20' },
        photoPaths: ['attachments/../secret.png']
      })
    ).toThrow('附件路径无效')
    expect(() =>
      modules.createItem({
        moduleKey: 'books',
        title: '坏类型',
        extra: { book_type: '文学', finish_date: '2026-12-20' },
        photoPaths: ['attachments/manual.exe']
      })
    ).toThrow('附件路径无效')
    expect(() =>
      modules.createItem({
        moduleKey: 'books',
        title: '太多附件',
        extra: { book_type: '文学', finish_date: '2026-12-20' },
        photoPaths: Array.from({ length: 11 }, (_, index) => `attachments/manual-${index}.png`)
      })
    ).toThrow('每条记录最多保存 10 个附件')

    expect(() =>
      attachments.preview('attachments/00000000-0000-4000-8000-000000000000_missing.png')
    ).toThrow('附件文件不存在')

    const accepted = attachments.importFiles({
      files: [upload('a.jpg'), upload('b.jpeg')],
      existingCount: 8
    })
    expect(accepted.paths).toHaveLength(2)
  })

  it('IT-ATTACH-03 keeps shared files and removes a file only after the last reference is deleted', () => {
    const firstPath = attachments.importFiles({
      files: [upload('one.png')],
      existingCount: 0
    }).paths[0]!
    const secondPath = attachments.importFiles({
      files: [upload('two.png')],
      existingCount: 0
    }).paths[0]!
    const firstAbsolute = join(handle!.paths.attachments, getAttachmentFileName(firstPath))
    const secondAbsolute = join(handle!.paths.attachments, getAttachmentFileName(secondPath))

    const recordA = modules.createItem({
      moduleKey: 'books',
      title: '记录 A',
      extra: { book_type: '文学', finish_date: '2026-12-19' },
      photoPaths: [firstPath]
    })
    const recordB = modules.createItem({
      moduleKey: 'books',
      title: '记录 B',
      extra: { book_type: '文学', finish_date: '2026-12-20' },
      photoPaths: [firstPath, secondPath]
    })
    const idA = recordA.items.find((item) => item.title === '记录 A')!.id
    const idB = recordB.items.find((item) => item.title === '记录 B')!.id

    const afterA = modules.deleteItem({ moduleKey: 'books', id: idA, deleteFiles: true })
    expect(afterA.items.map((item) => item.id)).not.toContain(idA)
    expect(existsSync(firstAbsolute)).toBe(true)
    expect(existsSync(secondAbsolute)).toBe(true)

    const afterB = modules.deleteItem({ moduleKey: 'books', id: idB, deleteFiles: true })
    expect(afterB.items).toHaveLength(0)
    expect(existsSync(firstAbsolute)).toBe(false)
    expect(existsSync(secondAbsolute)).toBe(false)

    const thirdPath = attachments.importFiles({
      files: [upload('three.txt')],
      existingCount: 0
    }).paths[0]!
    const thirdAbsolute = join(handle!.paths.attachments, getAttachmentFileName(thirdPath))
    const recordC = modules.createItem({
      moduleKey: 'books',
      title: '记录 C',
      extra: { book_type: '文学', finish_date: '2026-12-21' },
      photoPaths: [thirdPath]
    })
    const idC = recordC.items[0]!.id
    modules.deleteItem({ moduleKey: 'books', id: idC, deleteFiles: false })
    expect(existsSync(thirdAbsolute)).toBe(true)
  })

  it('IT-MODULE-12 keeps cover transforms and cleans up cover files', () => {
    const coverPath = attachments.importFiles({
      files: [upload('cover.png')],
      existingCount: 0
    }).paths[0]!
    const coverAbsolute = join(handle!.paths.attachments, getAttachmentFileName(coverPath))

    const withCover = modules.createItem({
      moduleKey: 'books',
      title: '带封面的书',
      extra: { book_type: '文学', finish_date: '2026-12-21' },
      coverPath,
      coverZoom: 1.5,
      coverOffsetX: 20,
      coverOffsetY: -15
    })
    const item = withCover.items[0]!
    expect(item.coverPath).toBe(coverPath)
    expect(item.coverZoom).toBe(1.5)
    expect(item.coverOffsetX).toBe(20)
    expect(item.coverOffsetY).toBe(-15)
    expect(existsSync(coverAbsolute)).toBe(true)

    const preserved = modules.updateItem({
      id: item.id,
      moduleKey: 'books',
      title: '带封面的书（修订）',
      extra: { book_type: '文学', finish_date: '2026-12-21' }
    })
    expect(preserved.items[0]).toMatchObject({
      title: '带封面的书（修订）',
      coverPath,
      coverZoom: 1.5,
      coverOffsetX: 20,
      coverOffsetY: -15
    })

    reopen()
    const persisted = modules.getPage('books').items.find((entry) => entry.id === item.id)
    expect(persisted).toMatchObject({
      coverPath,
      coverZoom: 1.5,
      coverOffsetX: 20,
      coverOffsetY: -15
    })
    expect(existsSync(coverAbsolute)).toBe(true)

    const cleared = modules.updateItem({
      id: item.id,
      moduleKey: 'books',
      title: '带封面的书（修订）',
      extra: { book_type: '文学', finish_date: '2026-12-21' },
      coverPath: null
    })
    expect(cleared.items[0]).toMatchObject({
      coverPath: null,
      coverZoom: 1,
      coverOffsetX: 0,
      coverOffsetY: 0
    })
    expect(existsSync(coverAbsolute)).toBe(false)
  })

  it('IT-MODULE-13 updates preset module name/description without changing its fields', () => {
    const before = modules.listDefinitions().find((entry) => entry.key === 'books')!
    const updated = modules.updateModuleDefinition({
      moduleKey: 'books',
      name: '阅读笔记',
      description: '读过的书，都收在这里。'
    })
    const books = updated.find((entry) => entry.key === 'books')!
    expect(books.name).toBe('阅读笔记')
    expect(books.description).toBe('读过的书，都收在这里。')
    expect(books.kind).toBe('preset')
    expect(books.fields).toEqual(before.fields)
    expect(updated).toHaveLength(6)
  })
})
