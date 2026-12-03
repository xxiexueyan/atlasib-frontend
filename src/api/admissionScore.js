const minScoreBases = new Set([
  'OFFICIAL_MINIMUM',
  'OFFICIAL_INDICATIVE',
  'ESTIMATED',
  'NOT_PUBLISHED',
  'UNVERIFIED',
])

function firstValue(...values) {
  return values.find((value) => value !== null && value !== undefined)
}

function normalizeScore(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function normalizeSourceUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null

  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : null
  } catch {
    return null
  }
}

function normalizeVerifiedAt(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

export function getAdmissionScore(program = {}) {
  const admissions =
    program.admission_requirements ?? program.admissionReqs ?? {}
  const rawBasis = firstValue(
    program.min_score_basis,
    admissions.min_score_basis,
  )
  const rawScore = firstValue(
    program.min_predicted,
    program.min_predicted_total,
    admissions.min_predicted,
    admissions.min_predicted_total,
  )
  const basis =
    typeof rawBasis === 'string' && minScoreBases.has(rawBasis)
      ? rawBasis
      : null
  const score =
    normalizeScore(rawScore) ??
    (basis === null
      ? normalizeScore(
          firstValue(
            program.rec_predicted_min,
            admissions.rec_predicted_min,
          ),
        )
      : null)

  return {
    score: basis === 'NOT_PUBLISHED' ? null : score,
    basis,
    sourceUrl: normalizeSourceUrl(
      firstValue(program.score_source_url, admissions.score_source_url),
    ),
    entryYear: normalizeScore(
      firstValue(program.entry_year, admissions.entry_year),
    ),
    scale: [42, 45].includes(
      firstValue(program.score_scale, admissions.score_scale),
    )
      ? firstValue(program.score_scale, admissions.score_scale)
      : null,
    verifiedAt: normalizeVerifiedAt(
      firstValue(program.verified_at, admissions.verified_at),
    ),
  }
}
