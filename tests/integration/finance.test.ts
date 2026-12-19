import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { AttachmentService } from '../../src/main/services/attachment-service'
import { FinanceService } from '../../src/main/services/finance-service'
import { getAttachmentFileName } from '../../src/shared/attachments'
import {
  currentMonthKey,
  parseMonthKey,
  shiftMonth,
  toMonthKey
} from '../../src/shared/date'
import type { CreateFinanceInput, FinanceType } from '../../src/shared/finance'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

function month(dateKey: string): string {
  return dateKey.slice(0, 7)
}

describe('M4b finance module', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle | undefined
  let attachments: AttachmentService
  let finance: FinanceService

  function openServices(): void {
    if (!handle) {
      throw new Error('database handle is not open')
    }
    attachments = new AttachmentService(handle.paths.attachments, handle.connection)
    finance = new FinanceService(handle.connection, attachments)
  }

  function reopen(): void {
    handle?.close()
    handle = openPlannerDatabase(temp.dir)
    openServices()
  }

  function photoExists(relativePath: string): boolean {
    return existsSync(join(handle!.paths.attachments, getAttachmentFileName(relativePath)))
  }

  function importFile(name: string, bytes: readonly number[]): string {
    const result = attachments.importFiles({
      files: [{ name, data: Uint8Array.from(bytes) }],
      existingCount: 0
    })
    return result.paths[0]!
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

  it('IT-FINANCE-01 validates input, persists CRUD records, and reuses attachment cleanup', () => {
    const date = '2026-12-05'
    const empty = finance.getPage('2026-12')
    expect(empty).toEqual({
      month: '2026-12',
      records: [],
      summary: { income: 0, expense: 0 }
    })

    const first = finance.createRecord({
      type: '支出',
      category: '餐饮',
      amount: 530,
      place: '楼下小馆',
      recordDate: date,
      note: '午饭',
      photoPaths: []
    })
    const record = first.records[0]!
    expect(record).toMatchObject({
      type: '支出',
      category: '餐饮',
      amount: 530,
      place: '楼下小馆',
      recordDate: date,
      note: '午饭',
      photoPaths: []
    })
    expect(first.summary).toEqual({ income: 0, expense: 530 })

    const second = finance.createRecord({
      type: '收入',
      category: '工资',
      amount: 500000,
      place: '公司',
      recordDate: '2026-12-01',
      note: '十二月工资'
    })
    expect(second.records.map((item) => item.recordDate)).toEqual(['2026-12-05', '2026-12-01'])
    expect(second.summary).toEqual({ income: 500000, expense: 530 })

    const attachmentPath = importFile('receipt.png', [137, 80, 78, 71])
    const updated = finance.updateRecord({
      id: record.id,
      type: '支出',
      category: '交通',
      amount: 1299,
      place: '地铁站',
      recordDate: '2026-12-06',
      note: '充值交通卡',
      photoPaths: [attachmentPath]
    })
    expect(updated.records.find((item) => item.id === record.id)).toMatchObject({
      type: '支出',
      category: '交通',
      amount: 1299,
      place: '地铁站',
      recordDate: '2026-12-06',
      photoPaths: [attachmentPath]
    })
    expect(updated.summary).toEqual({ income: 500000, expense: 1299 })
    expect(photoExists(attachmentPath)).toBe(true)
    expect(attachments.preview(attachmentPath).kind).toBe('image')

    const removed = finance.updateRecord({
      id: record.id,
      type: '支出',
      category: '交通',
      amount: 1299,
      place: '地铁站',
      recordDate: '2026-12-06',
      note: '充值交通卡',
      photoPaths: []
    })
    expect(removed.records.find((item) => item.id === record.id)?.photoPaths).toEqual([])
    expect(photoExists(attachmentPath)).toBe(false)

    const keptFile = importFile('keep.txt', [11, 22])
    const keptRecord = finance.createRecord({
      type: '支出',
      category: '购物',
      amount: 200,
      recordDate: '2026-12-07',
      photoPaths: [keptFile]
    })
    const keptId = keptRecord.records[0]!.id
    const afterKeepDelete = finance.deleteRecord({ id: keptId, deleteFiles: false })
    expect(afterKeepDelete.records.some((item) => item.id === keptId)).toBe(false)
    expect(afterKeepDelete.summary).toEqual({ income: 500000, expense: 1299 })
    expect(photoExists(keptFile)).toBe(true)

    const deletedFile = importFile('delete.txt', [33, 44])
    const deleteRecord = finance.createRecord({
      type: '支出',
      category: '娱乐',
      amount: 300,
      recordDate: '2026-12-08',
      photoPaths: [deletedFile]
    })
    const deletedId = deleteRecord.records[0]!.id
    finance.deleteRecord({ id: deletedId, deleteFiles: true })
    expect(photoExists(deletedFile)).toBe(false)

    const invalidBase: CreateFinanceInput = {
      type: '支出',
      category: '餐饮',
      amount: 100,
      recordDate: '2026-12-09'
    }
    expect(() => finance.createRecord({ ...invalidBase, category: '旅行' })).toThrow('分类无效')
    expect(() =>
      finance.createRecord({ ...invalidBase, type: '收入', category: '餐饮' })
    ).toThrow('分类无效')
    expect(() =>
      finance.createRecord({ ...invalidBase, type: '转账' as FinanceType })
    ).toThrow('收支类型无效')
    expect(() => finance.createRecord({ ...invalidBase, amount: -1 })).toThrow(
      '金额必须是大于等于 0 的整数分'
    )
    expect(() => finance.createRecord({ ...invalidBase, amount: 1.5 })).toThrow(
      '金额必须是大于等于 0 的整数分'
    )
    expect(() =>
      finance.createRecord({ ...invalidBase, recordDate: '2026-02-30' })
    ).toThrow('记录日期无效')
    expect(() =>
      finance.createRecord({ ...invalidBase, photoPaths: ['/etc/passwd'] })
    ).toThrow('附件路径无效')
    expect(() =>
      finance.createRecord({
        ...invalidBase,
        photoPaths: Array.from({ length: 11 }, (_, index) => `attachments/${index}.png`)
      })
    ).toThrow('每条记录最多保存 10 个附件')
    expect(() => finance.getPage('2026-13')).toThrow('月份无效')
    expect(() => finance.deleteRecord({ id: 999999, deleteFiles: false })).toThrow('记录不存在')

    reopen()
    const persisted = finance.getPage('2026-12')
    expect(persisted.records.map((item) => item.category)).toEqual(['交通', '工资'])
    expect(persisted.summary).toEqual({ income: 500000, expense: 1299 })
    expect(finance.getPage(month(date)).records.some((item) => item.amount === 1299)).toBe(true)
  })

  it('IT-FINANCE-02 computes integer-cent summaries by month and reacts immediately to writes', () => {
    const thisMonth = currentMonthKey()
    const parts = parseMonthKey(thisMonth)!
    const previousParts = shiftMonth(parts.year, parts.month, -1)
    const nextParts = shiftMonth(parts.year, parts.month, 1)
    const previousMonth = toMonthKey(previousParts.year, previousParts.month)
    const nextMonth = toMonthKey(nextParts.year, nextParts.month)

    const income = finance.createRecord({
      type: '收入',
      category: '工资',
      amount: 500000,
      recordDate: `${thisMonth}-01`
    })
    const small = finance.createRecord({
      type: '支出',
      category: '餐饮',
      amount: 10,
      recordDate: `${thisMonth}-02`
    })
    const smallId = small.records[0]!.id
    finance.createRecord({
      type: '支出',
      category: '交通',
      amount: 20,
      recordDate: `${thisMonth}-03`
    })
    finance.createRecord({
      type: '支出',
      category: '购物',
      amount: 999,
      recordDate: `${previousMonth}-01`
    })

    const current = finance.getPage()
    expect(current.month).toBe(thisMonth)
    expect(current.summary).toEqual({ income: 500000, expense: 30 })
    expect(current.records).toHaveLength(3)
    expect(finance.getPage(thisMonth).summary).toEqual({ income: 500000, expense: 30 })

    const previous = finance.getPage(previousMonth)
    expect(previous.summary).toEqual({ income: 0, expense: 999 })
    expect(previous.records).toHaveLength(1)
    expect(finance.getPage(nextMonth)).toEqual({
      month: nextMonth,
      records: [],
      summary: { income: 0, expense: 0 }
    })

    finance.updateRecord({
      id: smallId,
      type: '支出',
      category: '餐饮',
      amount: 1000,
      recordDate: `${thisMonth}-02`
    })
    expect(finance.getPage(thisMonth).summary).toEqual({ income: 500000, expense: 1020 })

    finance.deleteRecord({ id: smallId, deleteFiles: false })
    expect(finance.getPage(thisMonth).summary).toEqual({ income: 500000, expense: 20 })

    const stored = handle!.connection
      .prepare('SELECT amount, typeof(amount) AS storage FROM finance WHERE id = ?')
      .get(income.records[0]!.id) as { amount: number; storage: string }
    expect(stored.storage).toBe('integer')
    expect(stored.amount).toBe(500000)

    const previousRecord = previous.records[0]!
    finance.updateRecord({
      id: previousRecord.id,
      type: '支出',
      category: '购物',
      amount: 999,
      recordDate: `${thisMonth}-04`
    })
    expect(finance.getPage(previousMonth).summary).toEqual({ income: 0, expense: 0 })
    expect(finance.getPage(thisMonth).summary).toEqual({ income: 500000, expense: 1019 })
  })
})
