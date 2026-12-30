import assert from 'node:assert/strict'
import test from 'node:test'
import { CONFIG_DEFAULTS, CONFIG_LIMITS } from '../contract.js'
import { Config } from '../index.js'
import { normalizeConfig } from '../host-logic.js'

const DEFAULTS = {
  ...CONFIG_DEFAULTS,
  replyEnhancementRules: [...CONFIG_DEFAULTS.replyEnhancementRules],
}

test('Config schema and runtime normalization share defaults and accepted values', () => {
  assert.deepEqual(Config(), DEFAULTS)
  assert.deepEqual(Config({}), DEFAULTS)
  assert.deepEqual(normalizeConfig(undefined), DEFAULTS)
  assert.deepEqual(normalizeConfig({}), DEFAULTS)

  const accepted = {
    ...DEFAULTS,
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
  const replyAccepted = {
    ...DEFAULTS,
    replyGenerationProvider: 'generation-provider',
    replyGenerationModel: 'generation-model',
    replyEnhancementProvider: 'enhancement-provider',
    replyEnhancementModel: 'enhancement-model',
    replyReasoningEffort: null,
    replyMaxOutputTokens: 2048,
    replyContextMaxChars: 1000,
    replyContextMaxItems: 4,
    replyContextMaxItemChars: 300,
    replyContextMaxAssistantChars: 200,
    replyEnhancementRules: ['Keep the intent.', 'Use markdown when useful.'],
  }
  assert.deepEqual(Config(replyAccepted), replyAccepted)
  assert.deepEqual(normalizeConfig(replyAccepted), replyAccepted)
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
    { replyGenerationProvider: 'provider' },
    { replyGenerationModel: 'model' },
    { replyEnhancementProvider: 'provider' },
    { replyEnhancementModel: 'model' },
    { replyGenerationProvider: '' },
    { replyGenerationProvider: '   ' },
    { replyGenerationProvider: null, replyGenerationModel: null },
    { replyReasoningEffort: '' },
    { replyReasoningEffort: '   ' },
    { replyReasoningEffort: 1 },
    { replyMaxOutputTokens: 0 },
    { replyMaxOutputTokens: 1.5 },
    { replyMaxOutputTokens: null },
    { replyContextMaxChars: -1 },
    { replyContextMaxChars: 200001 },
    { replyContextMaxChars: null },
    { replyContextMaxItems: -1 },
    { replyContextMaxItems: 101 },
    { replyContextMaxItems: null },
    { replyContextMaxItemChars: 0 },
    { replyContextMaxItemChars: 20001 },
    { replyContextMaxItemChars: null },
    { replyContextMaxAssistantChars: -1 },
    { replyContextMaxAssistantChars: 20001 },
    { replyContextMaxAssistantChars: null },
    { replyEnhancementRules: [] },
    { replyEnhancementRules: null },
    { replyEnhancementRules: [''] },
    { replyEnhancementRules: ['   '] },
    { replyEnhancementRules: Array.from({ length: 21 }, () => 'rule') },
    { replyEnhancementRules: ['x'.repeat(501)] },
    { unknownSetting: true },
  ]
  for (const input of invalid) {
    assert.throws(() => Config(input), undefined, JSON.stringify(input))
    assert.throws(() => normalizeConfig(input), undefined, JSON.stringify(input))
  }
})
