import test from 'node:test'
import assert from 'node:assert/strict'
import { getQuickProgramPlan } from './quickProgramPlan.js'

test('quick plan uses the six-subject matrix and resolves same-group alternatives', () => {
  const result = {
    harmonized_subjects: [
      {
        subject_code: 'MATH_AA',
        group_number: 5,
        is_mandatory: true,
        target_grade: 7,
      },
      {
        subject_code: 'MATH_AI',
        group_number: 5,
        is_mandatory: true,
        target_grade: 7,
      },
    ],
    recommended_subject_matrix: [
      {
        subject_code: 'MATH_AA',
        group_number: 5,
        is_mandatory: true,
        target_grade: 7,
      },
      {
        subject_code: 'PHYSICS',
        group_number: 4,
        is_mandatory: true,
        target_grade: 6,
      },
    ],
  }

  const plan = getQuickProgramPlan(result)

  assert.deepEqual(
    plan.matrix.map((subject) => subject.subject_code),
    ['MATH_AA', 'PHYSICS'],
  )
  assert.deepEqual(
    plan.requirements.map((subject) => subject.subject_code),
    ['MATH_AA'],
  )
  assert.deepEqual(
    plan.alternativeRequirements.map((subject) => subject.subject_code),
    ['MATH_AI'],
  )
})
