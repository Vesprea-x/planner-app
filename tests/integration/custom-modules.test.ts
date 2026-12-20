import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AttachmentService } from '../../src/main/services/attachment-service'
import { ModuleService } from '../../src/main/services/module-service'
import { getAttachmentFileName, type AttachmentUpload } from '../../src/shared/attachments'
import type { CreateCustomModuleInput } from '../../src/shared/modules'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

describe('M4c custom modules and module deletion', () => {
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

  function attachmentExists(relativePath: string): boolean {
    return existsSync(join(handle!.paths.attachments, getAttachmentFileName(relativePath)))
  }

  const coffeeFields = [
    { label: '产地', type: 'text', required: true },
    { label: '评分', type: 'number', required: false },
    { label: '烘焙日期', type: 'date', required: false },
    { label: '风味', type: 'textarea', required: false }
  ] satisfies CreateCustomModuleInput['fields']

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

  it('IT-MODULE-07 creates custom module definitions with validated custom fields', () => {
    const initial = modules.listDefinitions()
    expect(initial).toHaveLength(6)
    expect(initial.every((module) => module.kind === 'preset')).toBe(true)

    const definitions = modules.createCustomModule({
      name: '  咖啡手记  ',
      fields: coffeeFields.map((field) => ({ ...field }))
    })
    const coffee = definitions.find((module) => module.name === '咖啡手记')
    expect(definitions).toHaveLength(7)
    expect(coffee).toBeDefined()
    expect(coffee!.kind).toBe('custom')
    expect(coffee!.key).toMatch(
      /^custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    )
    expect(coffee!.fields).toEqual([
      { key: 'field_1', label: '产地', type: 'text', required: true },
      { key: 'field_2', label: '评分', type: 'number', required: false },
      { key: 'field_3', label: '烘焙日期', type: 'date', required: false },
      { key: 'field_4', label: '风味', type: 'textarea', required: false }
    ])
    expect(modules.getPage(coffee!.key)).toEqual({
      module: expect.objectContaining({ key: coffee!.key, name: '咖啡手记', kind: 'custom' }),
      items: []
    })

    const baseOnly = modules.createCustomModule({ name: '只写感悟', fields: [] })
    expect(baseOnly.find((module) => module.name === '只写感悟')?.fields).toEqual([])

    reopen()
    expect(modules.listDefinitions().map((module) => module.name)).toContain('咖啡手记')
    expect(modules.listDefinitions().map((module) => module.name)).toContain('只写感悟')

    expect(() => modules.createCustomModule({ name: '   ', fields: [] })).toThrow('模块名称不能为空')
    expect(() => modules.createCustomModule({ name: '咖啡手记', fields: [] })).toThrow('模块名称已存在')
    expect(() =>
      modules.createCustomModule({
        name: '名称冲突',
        fields: [{ label: '名称', type: 'text', required: false }]
      })
    ).toThrow('字段名称“名称”是固定字段，不能重复使用')
    expect(() =>
      modules.createCustomModule({
        name: '重复字段',
        fields: [
          { label: '产地', type: 'text', required: false },
          { label: '产地', type: 'text', required: false }
        ]
      })
    ).toThrow('字段名称不能重复')
    expect(() =>
      modules.createCustomModule({
        name: '坏字段类型',
        fields: [
          { label: '选项', type: 'select', required: false } as unknown as {
            label: string
            type: 'text'
            required: boolean
          }
        ]
      })
    ).toThrow('字段类型无效')
    expect(() =>
      modules.createCustomModule({
        name: '字段太多',
        fields: Array.from({ length: 21 }, (_, index) => ({
          label: `字段${index + 1}`,
          type: 'text' as const,
          required: false
        }))
      })
    ).toThrow('自定义字段最多 20 个')
  })

  it('IT-MODULE-09 supports custom fields, record CRUD, attachments and persistence', () => {
    const definition = modules
      .createCustomModule({
        name: '咖啡手记',
        fields: coffeeFields.map((field) => ({ ...field }))
      })
      .find((module) => module.name === '咖啡手记')!
    const imported = attachments.importFiles({
      files: [upload('咖啡.png', [1, 2, 3])],
      existingCount: 0
    })
    const photoPath = imported.paths[0]!

    const first = modules.createItem({
      moduleKey: definition.key,
      title: '耶加雪菲',
      recordDate: '2026-12-19',
      extra: {
        field_1: '埃塞俄比亚',
        field_2: 4.5,
        field_3: '2026-12-18',
        field_4: '柑橘花香'
      },
      reflection: '第一杯手冲',
      photoPaths: [photoPath]
    })
    const firstItem = first.items.find((item) => item.title === '耶加雪菲')!
    expect(firstItem).toMatchObject({
      moduleKey: definition.key,
      recordDate: '2026-12-19',
      extra: {
        field_1: '埃塞俄比亚',
        field_2: 4.5,
        field_3: '2026-12-18',
        field_4: '柑橘花香'
      },
      photoPaths: [photoPath]
    })
    expect(attachmentExists(photoPath)).toBe(true)

    const second = modules.createItem({
      moduleKey: definition.key,
      title: '曼特宁',
      recordDate: '2026-12-20',
      extra: { field_1: '印尼' }
    })
    expect(second.items.map((item) => item.title)).toEqual(['曼特宁', '耶加雪菲'])

    const updated = modules.updateItem({
      id: firstItem.id,
      moduleKey: definition.key,
      title: '耶加雪菲（日晒）',
      recordDate: '2026-12-21',
      extra: { field_1: '埃塞俄比亚', field_2: '4.8', field_4: '莓果' },
      reflection: '改成日晒后更甜',
      photoPaths: [photoPath]
    })
    expect(updated.items.map((item) => item.title)).toEqual(['耶加雪菲（日晒）', '曼特宁'])
    expect(updated.items[0]).toMatchObject({
      recordDate: '2026-12-21',
      extra: { field_1: '埃塞俄比亚', field_2: 4.8, field_4: '莓果' }
    })

    reopen()
    const reopened = modules.getPage(definition.key)
    expect(reopened.module).toMatchObject({ name: '咖啡手记', kind: 'custom' })
    expect(reopened.items.find((item) => item.id === firstItem.id)).toMatchObject({
      title: '耶加雪菲（日晒）',
      recordDate: '2026-12-21',
      photoPaths: [photoPath]
    })

    expect(() =>
      modules.createItem({
        moduleKey: definition.key,
        title: '缺少日期',
        recordDate: '',
        extra: { field_1: '产地' }
      })
    ).toThrow('记录日期无效')
    expect(() =>
      modules.createItem({
        moduleKey: definition.key,
        title: '缺少产地',
        recordDate: '2026-12-22',
        extra: {}
      })
    ).toThrow('产地不能为空')
    expect(() =>
      modules.createItem({
        moduleKey: definition.key,
        title: '评分非法',
        recordDate: '2026-12-22',
        extra: { field_1: '产地', field_2: '不是数字' }
      })
    ).toThrow('评分必须是数字')

    expect(
      modules.deleteItem({ moduleKey: definition.key, id: firstItem.id, deleteFiles: true }).items
    ).toHaveLength(1)
    expect(attachmentExists(photoPath)).toBe(false)
  })

  it('IT-MODULE-10 deletes only custom modules, cascading items and honoring attachment choice', () => {
    const definitionsBefore = modules.listDefinitions()
    const coffee = modules
      .createCustomModule({ name: '咖啡', fields: [] })
      .find((module) => module.name === '咖啡')!
    const plants = modules
      .createCustomModule({ name: '植物', fields: [] })
      .find((module) => module.name === '植物')!

    function addModulePhoto(moduleKey: string, title: string, name: string) {
      const photoPath = attachments.importFiles({
        files: [upload(name, [7, 8, 9])],
        existingCount: 0
      }).paths[0]!
      modules.createItem({
        moduleKey,
        title,
        recordDate: '2026-12-19',
        extra: {},
        photoPaths: [photoPath]
      })
      return photoPath
    }

    const keptPhoto = addModulePhoto(coffee.key, '一杯拿铁', '拿铁.png')
    const removedPhoto = addModulePhoto(plants.key, '一盆薄荷', '薄荷.png')

    const presetDefinitions = modules.deleteCustomModule({ moduleKey: 'books', deleteFiles: false })
    expect(presetDefinitions.some((module) => module.key === 'books')).toBe(false)
    expect(presetDefinitions.filter((module) => module.kind === 'preset')).toHaveLength(5)
    expect(() =>
      modules.deleteCustomModule({ moduleKey: coffee.key, deleteFiles: 'yes' as unknown as boolean })
    ).toThrow('删除附件选项无效')

    const definitions = modules.deleteCustomModule({ moduleKey: coffee.key, deleteFiles: false })
    expect(definitions).toHaveLength(definitionsBefore.length)
    expect(definitions.some((module) => module.key === coffee.key)).toBe(false)
    expect(attachmentExists(keptPhoto)).toBe(true)

    const keptItemCount = handle!
      .connection.prepare('SELECT COUNT(*) AS count FROM module_items WHERE module_id = ?')
      .get(coffee.id) as { count: number }
    expect(keptItemCount.count).toBe(0)
    expect(() => modules.getPage(coffee.key)).toThrow('未找到记录模块')

    modules.deleteCustomModule({ moduleKey: plants.key, deleteFiles: true })
    expect(attachmentExists(removedPhoto)).toBe(false)
    expect(modules.listDefinitions().some((module) => module.key === plants.key)).toBe(false)
    expect(modules.listDefinitions().filter((module) => module.kind === 'preset')).toHaveLength(5)
  })
})
