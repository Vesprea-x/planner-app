import { describe, expect, it } from 'vitest'
import {
  effectivePlannerScopes,
  habitIncludesScope,
  normalizePlannerScopes,
  parseStoredScopes
} from '../../src/shared/habits'

describe('M3 habit scope inclusion', () => {
  it('UT-HABIT-01 includes every higher period and excludes lower periods', () => {
    expect(effectivePlannerScopes(['yearly'])).toEqual(['yearly'])
    expect(effectivePlannerScopes(['monthly'])).toEqual(['monthly', 'yearly'])
    expect(effectivePlannerScopes(['weekly'])).toEqual(['weekly', 'monthly', 'yearly'])
    expect(effectivePlannerScopes(['daily'])).toEqual(['daily', 'weekly', 'monthly', 'yearly'])

    expect(habitIncludesScope(['monthly'], 'weekly')).toBe(false)
    expect(habitIncludesScope(['monthly'], 'yearly')).toBe(true)
    expect(habitIncludesScope(['weekly', 'yearly'], 'yearly')).toBe(true)
    expect(habitIncludesScope(['weekly', 'yearly'], 'monthly')).toBe(true)
    expect(habitIncludesScope(['daily'], 'weekly')).toBe(true)
  })

  it('normalizes duplicates and ignores unknown scopes from stored JSON', () => {
    expect(normalizePlannerScopes(['weekly', 'bad', 'weekly'])).toEqual(['weekly'])
    expect(parseStoredScopes('not-json')).toEqual([])
    expect(parseStoredScopes('{"scope":"daily"}')).toEqual([])
    expect(parseStoredScopes('["monthly","invalid","monthly"]')).toEqual(['monthly'])
    expect(habitIncludesScope([], 'daily')).toBe(false)
  })
})
