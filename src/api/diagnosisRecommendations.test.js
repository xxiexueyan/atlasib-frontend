import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getRecommendationTier,
  groupProgramsByUniversity,
} from './diagnosisRecommendations.js'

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
