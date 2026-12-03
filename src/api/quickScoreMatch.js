import { getAdmissionScore } from './admissionScore.js'

export const usableScoreBasesForTargetCalculation = new Set([
  'OFFICIAL_MINIMUM',
  'OFFICIAL_INDICATIVE',
  'ESTIMATED',
  'UNVERIFIED',
])

export function cleanDisplayText(value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/^\s*#{1,6}\s*/, '')
    .replace(/\s+#{1,6}\s*$/, '')
    .replace(/\*\*|__/g, '')
    .trim()
}

export function normalizeSearchText(value) {
  return cleanDisplayText(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function canUseScoreForTargetCalculation(program) {
  const admissionScore = getAdmissionScore(program)
  return (
    admissionScore.score !== null &&
    (admissionScore.basis === null ||
      usableScoreBasesForTargetCalculation.has(admissionScore.basis))
  )
}

export function getScoreMatches(programs, total) {
  const candidates = programs
    .map((program, index) => {
      const score = getAdmissionScore(program).score
      return {
        program,
        score,
        gap: score === null ? null : total - score,
        index,
      }
    })
    .filter(
      ({ score, gap }) =>
        score !== null &&
        gap !== null &&
        gap >= -2 &&
        score <= 45,
    )
    .sort((left, right) => {
      if (left.gap >= 0 !== right.gap >= 0) return left.gap >= 0 ? -1 : 1
      if (Math.abs(left.gap) !== Math.abs(right.gap)) {
        return Math.abs(left.gap) - Math.abs(right.gap)
      }
      return right.score - left.score || left.index - right.index
    })

  const universityCounts = new Map()
  const matches = []
  for (const candidate of candidates) {
    const program = candidate.program
    const universityName = cleanDisplayText(
      program.university_name_en ?? program.university_name,
    )
    const university = String(
      program.university_id ??
        program.universityId ??
        (universityName || null) ??
        candidate.index,
    )
    const count = universityCounts.get(university) ?? 0
    if (count >= 2) continue
    universityCounts.set(university, count + 1)
    matches.push(candidate)
  }
  return matches
}
