import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { openPlannerDatabase, type PlannerDatabaseHandle } from '../../src/main/db/database'
import { EXPORT_TABLES, ExportService } from '../../src/main/services/export-service'
import { createTempUserData, type TempUserData } from '../helpers/temp-user-data'

describe('M7 JSON and finance CSV export', () => {
  let temp: TempUserData
  let handle: PlannerDatabaseHandle
  let service: ExportService

  beforeEach(() => {
    temp = createTempUserData()
    handle = openPlannerDatabase(temp.dir)
    service = new ExportService(handle.connection, () => new Date('2026-12-19T02:03:04.000Z'))
  })

  afterEach(() => {
    handle.close()
    temp.cleanup()
  })

  function insertFinance(data: {
    type: string
    category: string
    amount: number
    place: string
    recordDate: string
    note: string
  }): void {
    handle.connection
      .prepare(
        `INSERT INTO finance (type, category, amount, place, record_date, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.type,
        data.category,
        data.amount,
        data.place,
        data.recordDate,
        data.note,
        `${data.recordDate}T10:00:00.000Z`
      )
  }

  it('IT-EXPORT-01 builds a complete JSON snapshot and writes it to disk', () => {
    insertFinance({
      type: '支出',
      category: '购物',
      amount: 500,
      place: '书店',
      recordDate: '2026-12-01',
      note: '买书'
    })

    const snapshot = service.buildJsonSnapshot()
    expect(Object.keys(snapshot)).toEqual(['exported_at', 'schema_version', ...EXPORT_TABLES])
    expect(snapshot.exported_at).toBe('2026-12-19T02:03:04.000Z')
    expect(snapshot.schema_version).toBe(4)
    expect((snapshot.habits as unknown[]).length).toBe(3)
    expect((snapshot.module_defs as unknown[]).length).toBe(6)
    expect((snapshot.finance as unknown[]).length).toBe(1)

    for (const table of EXPORT_TABLES) {
      expect(Array.isArray(snapshot[table])).toBe(true)
    }

    const target = join(temp.dir, 'planner-export.json')
    expect(service.writeJson(target)).toBe(target)
    const text = readFileSync(target, 'utf8')
    expect(text.endsWith('\n')).toBe(true)
    expect(JSON.parse(text)).toMatchObject({
      exported_at: '2026-12-19T02:03:04.000Z',
      schema_version: 4
    })
  })

  it('IT-EXPORT-01 writes finance CSV with BOM, fixed headers, exact cents and RFC4180 escaping', () => {
    insertFinance({
      type: '支出',
      category: '购物',
      amount: 500,
      place: '书店',
      recordDate: '2026-12-01',
      note: '买书'
    })
    insertFinance({
      type: '支出',
      category: '餐饮',
      amount: 1234,
      place: '街角, 咖啡店',
      recordDate: '2026-12-02',
      note: '第一行\n第二行'
    })
    insertFinance({
      type: '收入',
      category: '工资',
      amount: 500000,
      place: '公司',
      recordDate: '2026-12-03',
      note: '含"奖金"'
    })

    const csv = service.buildFinanceCsv()
    expect(
      csv
    ).toBe(
      '\uFEFF日期,类型,分类,金额(元),地点,备注\r\n' +
        '2026-12-01,支出,购物,5.00,书店,买书\r\n' +
        '2026-12-02,支出,餐饮,12.34,"街角, 咖啡店","第一行\n第二行"\r\n' +
        '2026-12-03,收入,工资,5000.00,公司,"含""奖金"""\r\n'
    )

    const target = join(temp.dir, 'finance.csv')
    expect(service.writeCsv(target)).toBe(target)
    expect(readFileSync(target, 'utf8')).toBe(csv)
  })
})
