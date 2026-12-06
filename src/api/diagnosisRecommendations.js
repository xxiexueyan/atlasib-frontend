import { getAdmissionScore } from './admissionScore.js'

export const recommendationTiers = ['reach', 'target', 'safe']
export const recommendationViews = ['balanced', 'low_score', 'high_score']

function getRecommendationScore(program) {
  const candidates = [
    program?.rec_predicted_min,
    program?.admission_requirements?.rec_predicted_min,
    program?.admissionReqs?.rec_predicted_min,
  ]
  const recommendedScore = candidates.find(
    (value) => typeof value === 'number' && Number.isFinite(value),
  )
  return recommendedScore ?? getAdmissionScore(program).score
}

export function getRankedRecommendations(
  programs,
  view = 'balanced',
  limit = 10,
) {
  const source = Array.isArray(programs) ? programs : []
  const sameBatch = source.slice(0, limit).map((program, index) => ({
    program,
    index,
  }))

  if (view === 'balanced') return sameBatch.map(({ program }) => program)

  const direction = view === 'high_score' ? -1 : 1
  return sameBatch
    .sort((left, right) => {
      const leftScore = getRecommendationScore(left.program)
      const rightScore = getRecommendationScore(right.program)
      if (leftScore === null && rightScore === null) return left.index - right.index
      if (leftScore === null) return 1
      if (rightScore === null) return -1
      return direction * (leftScore - rightScore) || left.index - right.index
    })
    .map(({ program }) => program)
}

function normalizeTier(value) {
  if (typeof value !== 'string') return null

  const normalized = value.trim().toLocaleLowerCase()
  if (['reach', 'aspirational', 'challenging', '冲刺'].includes(normalized)) {
    return 'reach'
  }
  if (['target', 'match', 'matched', '匹配'].includes(normalized)) {
    return 'target'
  }
  if (['safe', 'safety', 'likely', '稳妥', '保底'].includes(normalized)) {
    return 'safe'
  }
  return null
}

export function getRecommendationTier(program, minScore, maxScore) {
  const explicitTier = [
    program.recommendation_tier,
    program.recommendationTier,
    program.match_level,
    program.matchLevel,
    program.application_tier,
    program.applicationTier,
    program.recommendation_type,
    program.recommendationType,
    program.application_category,
    program.applicationCategory,
  ]
    .map(normalizeTier)
    .find(Boolean)

  if (explicitTier) return explicitTier

  const score = getAdmissionScore(program).score
  if (score === null) return 'target'
  if (typeof maxScore === 'number' && score > maxScore) return 'reach'
  if (typeof minScore === 'number' && score < minScore) return 'safe'
  return 'target'
}

export function getUniversityKey(program, index) {
  return (
    program.university_id ??
    program.universityId ??
    program.university_name_en ??
    program.university_name_zh ??
    program.university_name ??
    program.universityName ??
    program.university ??
    `unknown-${index}`
  )
}

export function groupProgramsByUniversity(programs) {
  const groups = new Map()

  programs.forEach((program, index) => {
    const key = String(getUniversityKey(program, index))
    const group = groups.get(key)
    if (group) {
      group.programs.push(program)
    } else {
      groups.set(key, { key, programs: [program] })
    }
  })

  return [...groups.values()]
}
