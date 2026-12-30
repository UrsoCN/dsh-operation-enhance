import assert from 'node:assert/strict'
import test from 'node:test'
import { CONFIG_DEFAULTS, CONFIG_LIMITS } from '../contract.js'
import { Config } from '../index.js'
import { normalizeConfig } from '../host-logic.js'

const DEFAULTS = {
  btwReasoningEffort: CONFIG_DEFAULTS.btwReasoningEffort,
  btwMaxOutputTokens: undefined,
  btwMaxContinuations: CONFIG_DEFAULTS.btwMaxContinuations,
  btwHistoryMaxTurns: CONFIG_DEFAULTS.btwHistoryMaxTurns,
  btwHistoryMaxChars: CONFIG_DEFAULTS.btwHistoryMaxChars,
}

test('Config schema and runtime normalization share defaults and accepted values', () => {
  assert.deepEqual(Config(), DEFAULTS)
  assert.deepEqual(Config({}), DEFAULTS)
  assert.deepEqual(normalizeConfig(undefined), DEFAULTS)
  assert.deepEqual(normalizeConfig({}), DEFAULTS)

  const accepted = {
    btwReasoningEffort: 'high',
    btwMaxOutputTokens: 4096,
    btwMaxContinuations: 8,
    btwHistoryMaxTurns: 64,
    btwHistoryMaxChars: 200000,
  }
  assert.deepEqual(Config(accepted), accepted)
  assert.deepEqual(normalizeConfig(accepted), accepted)
  assert.deepEqual(Config({ btwReasoningEffort: null }), {
    ...DEFAULTS,
    btwReasoningEffort: null,
  })
  assert.deepEqual(normalizeConfig({ btwReasoningEffort: null }), {
    ...DEFAULTS,
    btwReasoningEffort: null,
  })
  assert.deepEqual(Config({
    btwMaxOutputTokens: CONFIG_LIMITS.btwMaxOutputTokens.min,
    btwMaxContinuations: CONFIG_LIMITS.btwMaxContinuations.min,
    btwHistoryMaxTurns: CONFIG_LIMITS.btwHistoryMaxTurns.min,
    btwHistoryMaxChars: CONFIG_LIMITS.btwHistoryMaxChars.min,
  }), {
    ...DEFAULTS,
    btwMaxOutputTokens: 1,
    btwMaxContinuations: 0,
    btwHistoryMaxTurns: 0,
    btwHistoryMaxChars: 0,
  })
  assert.deepEqual(Config({
    btwMaxOutputTokens: CONFIG_LIMITS.btwMaxOutputTokens.max,
  }), {
    ...DEFAULTS,
    btwMaxOutputTokens: Number.MAX_SAFE_INTEGER,
  })
})

test('Config schema rejects invalid types, ranges, null numerics, and unknown keys', () => {
  const invalid = [
    { btwReasoningEffort: '' },
    { btwReasoningEffort: '   ' },
    { btwReasoningEffort: 1 },
    { btwMaxOutputTokens: 0 },
    { btwMaxOutputTokens: 1.5 },
    { btwMaxOutputTokens: Number.MAX_SAFE_INTEGER + 1 },
    { btwMaxOutputTokens: '4096' },
    { btwMaxContinuations: -1 },
    { btwMaxContinuations: 9 },
    { btwMaxContinuations: null },
    { btwHistoryMaxTurns: 65 },
    { btwHistoryMaxTurns: 1.5 },
    { btwHistoryMaxChars: -1 },
    { btwHistoryMaxChars: 200001 },
    { btwHistoryMaxChars: null },
    { unknownSetting: true },
  ]
  for (const input of invalid) {
    assert.throws(() => Config(input), undefined, JSON.stringify(input))
    assert.throws(() => normalizeConfig(input), undefined, JSON.stringify(input))
  }
})
