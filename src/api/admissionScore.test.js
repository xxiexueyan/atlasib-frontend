import test from 'node:test'
import assert from 'node:assert/strict'
import enTranslation from '../locales/en/translation.json' with { type: 'json' }
import zhTranslation from '../locales/zh/translation.json' with { type: 'json' }
import { getAdmissionScore } from './admissionScore.js'

test('admission score reads score fields and metadata from nested requirements', () => {
  assert.deepEqual(
    getAdmissionScore({
      admission_requirements: {
        min_predicted_total: 40,
        min_score_basis: 'OFFICIAL_INDICATIVE',
        score_source_url: 'https://example.edu/admissions',
        entry_year: 2027,
        score_scale: 45,
        verified_at: '2026-11-20T09:00:00+00:00',
      },
    }),
    {
      score: 40,
      basis: 'OFFICIAL_INDICATIVE',
      sourceUrl: 'https://example.edu/admissions',
      entryYear: 2027,
      scale: 45,
      verifiedAt: '2026-11-20',
    },
  )
})

test('not-published status suppresses even an accidentally returned score', () => {
  assert.equal(
    getAdmissionScore({
      min_predicted: 36,
      min_score_basis: 'NOT_PUBLISHED',
    }).score,
    null,
  )
})

test('scores without a basis remain unverified and never gain a default scale', () => {
  assert.deepEqual(getAdmissionScore({ min_predicted: 38 }), {
    score: 38,
    basis: null,
    sourceUrl: null,
    entryYear: null,
    scale: null,
    verifiedAt: null,
  })
})

test('a recommended score cannot stand in for a missing score with a known basis', () => {
  assert.equal(
    getAdmissionScore({
      rec_predicted_min: 38,
      min_score_basis: 'OFFICIAL_MINIMUM',
    }).score,
    null,
  )
})

test('invalid optional metadata is omitted', () => {
  assert.deepEqual(
    getAdmissionScore({
      min_predicted: '40',
      min_score_basis: 'UNKNOWN',
      score_source_url: 'javascript:alert(1)',
      entry_year: '2027',
      score_scale: 45,
      verified_at: 'not-a-date',
    }),
    {
      score: null,
      basis: null,
      sourceUrl: null,
      entryYear: null,
      scale: 45,
      verifiedAt: null,
    },
  )
})

test('English and Chinese admission score copy cover all supported score bases', () => {
  const bases = [
    'OFFICIAL_MINIMUM',
    'OFFICIAL_INDICATIVE',
    'ESTIMATED',
    'NOT_PUBLISHED',
    'UNVERIFIED',
  ]

  for (const language of [enTranslation, zhTranslation]) {
    for (const basis of bases) {
      assert.ok(language.admission_score.basis[basis])
      assert.ok(language.admission_score.name[basis])
      assert.ok(language.admission_score.explanation[basis])
    }
  }
  assert.match(
    zhTranslation.admission_score.name.UNVERIFIED,
    /参考录取分/,
  )
  assert.match(
    zhTranslation.admission_score.unverified_name,
    /参考录取分/,
  )
})
