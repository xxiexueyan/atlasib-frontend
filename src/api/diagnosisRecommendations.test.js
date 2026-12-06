import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getRankedRecommendations,
  getRecommendationTier,
  groupProgramsByUniversity,
} from './diagnosisRecommendations.js'

test('recommendation views reuse the same backend top ten and only change order', () => {
  const programs = Array.from({ length: 12 }, (_, index) => ({
    program_id: `p${index + 1}`,
    rec_predicted_min: 30 + ((index * 3) % 10),
  }))
  const balanced = getRankedRecommendations(programs, 'balanced')
  const low = getRankedRecommendations(programs, 'low_score')
  const high = getRankedRecommendations(programs, 'high_score')

  assert.equal(balanced.length, 10)
  assert.deepEqual(
    new Set(low.map((program) => program.program_id)),
    new Set(balanced.map((program) => program.program_id)),
  )
  assert.deepEqual(
    new Set(high.map((program) => program.program_id)),
    new Set(balanced.map((program) => program.program_id)),
  )
  assert.equal(low[0].rec_predicted_min, 30)
  assert.equal(high[0].rec_predicted_min, 39)
  assert.equal(low.some((program) => program.program_id === 'p11'), false)
})

test('recommendations without a usable score remain last in either score view', () => {
  const programs = [
    { program_id: 'unknown', min_score_basis: 'NOT_PUBLISHED' },
    { program_id: 'score-35', rec_predicted_min: 35 },
    { program_id: 'score-40', rec_predicted_min: 40 },
  ]

  assert.equal(getRankedRecommendations(programs, 'low_score').at(-1).program_id, 'unknown')
  assert.equal(getRankedRecommendations(programs, 'high_score').at(-1).program_id, 'unknown')
})

test('score views prefer rec_predicted_min over other admission score fields', () => {
  const programs = [
    {
      program_id: 'official-high',
      min_predicted: 42,
      rec_predicted_min: 30,
    },
    {
      program_id: 'official-low',
      min_predicted: 31,
      rec_predicted_min: 38,
    },
  ]

  assert.deepEqual(
    getRankedRecommendations(programs, 'low_score').map(
      (program) => program.program_id,
    ),
    ['official-high', 'official-low'],
  )
})

test('recommendation tier prefers an explicit backend classification', () => {
  assert.equal(
    getRecommendationTier(
      {
        recommendation_tier: 'reach',
        min_predicted: 20,
      },
      30,
      40,
    ),
    'reach',
  )
})

test('recommendation tier falls back to the diagnosed score range', () => {
  assert.equal(getRecommendationTier({ min_predicted: 41 }, 35, 40), 'reach')
  assert.equal(getRecommendationTier({ min_predicted: 38 }, 35, 40), 'target')
  assert.equal(getRecommendationTier({ min_predicted: 34 }, 35, 40), 'safe')
  assert.equal(getRecommendationTier({}, 35, 40), 'target')
})

test('program recommendations are grouped by university while preserving order', () => {
  const first = { university_id: 'u1', program_id: 'p1' }
  const second = { university_id: 'u2', program_id: 'p2' }
  const third = { university_id: 'u1', program_id: 'p3' }

  assert.deepEqual(groupProgramsByUniversity([first, second, third]), [
    { key: 'u1', programs: [first, third] },
    { key: 'u2', programs: [second] },
  ])
})
