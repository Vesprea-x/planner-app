import { describe, expect, it } from 'vitest'
import {
  effectivePlannerScopes,
  habitIncludesScope,
  normalizePlannerScopes,
  parseStoredScopes
} from '../../src/shared/habits'

describe('M3 habit scope inclusion', () => {
  it('UT-HABIT-01 includes every lower period and excludes higher periods', () => {
    expect(effectivePlannerScopes(['yearly'])).toEqual(['daily', 'weekly', 'monthly', 'yearly'])
    expect(effectivePlannerScopes(['monthly'])).toEqual(['daily', 'weekly', 'monthly'])
    expect(effectivePlannerScopes(['weekly'])).toEqual(['daily', 'weekly'])
    expect(effectivePlannerScopes(['daily'])).toEqual(['daily'])

    expect(habitIncludesScope(['monthly'], 'weekly')).toBe(true)
    expect(habitIncludesScope(['monthly'], 'yearly')).toBe(false)
    expect(habitIncludesScope(['weekly', 'yearly'], 'yearly')).toBe(true)
    expect(habitIncludesScope(['weekly', 'yearly'], 'monthly')).toBe(true)
  })

  it('normalizes duplicates and ignores unknown scopes from stored JSON', () => {
    expect(normalizePlannerScopes(['weekly', 'bad', 'weekly'])).toEqual(['weekly'])
    expect(parseStoredScopes('not-json')).toEqual([])
    expect(parseStoredScopes('{"scope":"daily"}')).toEqual([])
    expect(parseStoredScopes('["monthly","invalid","monthly"]')).toEqual(['monthly'])
    expect(habitIncludesScope([], 'daily')).toBe(false)
  })
})
