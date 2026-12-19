import { describe, expect, it } from 'vitest'
import { csvEscape } from '../../src/main/services/export-service'

describe('M7 note text regression', () => {
  it('UT-NOTE-01 keeps multiline note text intact while escaping CSV fields', () => {
    expect(csvEscape('第一行\n第二行')).toBe('"第一行\n第二行"')
    expect(csvEscape('他说"好"')).toBe('"他说""好"""')
    expect(csvEscape('第一行\r\n第二行, 含逗号')).toBe('"第一行\r\n第二行, 含逗号"')
    expect(csvEscape('普通备注')).toBe('普通备注')
  })
})
