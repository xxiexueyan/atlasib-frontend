export function getQuickProgramPlan(result) {
  const matrix = Array.isArray(result?.recommended_subject_matrix)
    ? result.recommended_subject_matrix
    : []
  const matrixCodes = new Set(matrix.map((subject) => subject.subject_code))
  const harmonized = Array.isArray(result?.harmonized_subjects)
    ? result.harmonized_subjects
    : []
  const representedGroups = new Set()
  const requirements = []

  for (const subject of harmonized) {
    if (subject?.is_mandatory !== true) continue
    const group = subject.group_number
    const matrixSubject = matrix.find(
      (item) =>
        item.group_number === group && item.subject_code === subject.subject_code,
    )
    if (representedGroups.has(group)) continue
    if (!matrixSubject && matrix.some((item) => item.group_number === group)) {
      continue
    }
    representedGroups.add(group)
    requirements.push(subject)
  }

  const alternativeRequirements = harmonized.filter(
    (subject) =>
      subject?.is_mandatory === true &&
      !matrixCodes.has(subject.subject_code) &&
      !requirements.includes(subject),
  )

  return {
    matrix,
    requirements,
    alternativeRequirements,
    conflicts: Array.isArray(result?.conflicts) ? result.conflicts : [],
    courseValidation: result?.course_validation ?? null,
  }
}
