import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanDisplayText,
  canUseScoreForTargetCalculation,
  getScoreMatches,
  normalizeSearchText,
} from './quickScoreMatch.js'

test('score matches prioritize the closest eligible admission score', () => {
  const programs = [
    { program_id: 'low', min_predicted: 24, min_score_basis: 'OFFICIAL_INDICATIVE' },
    { program_id: 'close', min_predicted: 41, min_score_basis: 'OFFICIAL_INDICATIVE' },
    { program_id: 'reach', min_predicted: 43, min_score_basis: 'OFFICIAL_INDICATIVE' },
  ]

  assert.deepEqual(
    getScoreMatches(programs, 42).map((item) => item.program.program_id),
    ['close', 'low', 'reach'],
  )
})

test('score matches diversify results from the same university', () => {
  const programs = [
    { program_id: 'a1', university_id: 'a', min_predicted: 42 },
    { program_id: 'a2', university_id: 'a', min_predicted: 42 },
    { program_id: 'a3', university_id: 'a', min_predicted: 42 },
    { program_id: 'b1', university_id: 'b', min_predicted: 41 },
  ]

  assert.deepEqual(
    getScoreMatches(programs, 42).map((item) => item.program.program_id),
    ['a1', 'a2', 'b1'],
  )
})

test('display text removes accidental markdown heading characters', () => {
  assert.equal(cleanDisplayText('#### Aalborg University'), 'Aalborg University')
})

test('search text ignores markdown headings and punctuation', () => {
  assert.equal(
    normalizeSearchText('## Trinity College Dublin'),
    'trinity college dublin',
  )
  assert.equal(
    normalizeSearchText('Trinity—College, Dublin'),
    'trinity college dublin',
  )
})

test('reference scores remain usable with an explicit basis', () => {
  assert.equal(
    canUseScoreForTargetCalculation({
      min_predicted: 33,
      min_score_basis: 'OFFICIAL_INDICATIVE',
    }),
    true,
  )
  assert.equal(
    canUseScoreForTargetCalculation({
      min_predicted: 33,
      min_score_basis: 'NOT_PUBLISHED',
    }),
    false,
  )
})
