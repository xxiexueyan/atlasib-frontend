import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getCurriculumSignature,
  isPlanningResponseCurrent,
  isPlanningResponseStale,
  normalizePlanningResponse,
} from './planning.js'
import { createSerialTaskQueue } from './selectionSync.js'

function subject(subjectCode, level = 'HL', groupNumber = 4) {
  return {
    subject_code: subjectCode,
    subject_name: subjectCode,
    level,
    group_number: groupNumber,
    target_grade: 6,
  }
}

const stemSubjects = [
  subject('ENGLISH_B', 'HL', 2),
  subject('CHINESE_A', 'SL', 1),
  subject('MATH_AA', 'HL', 5),
  subject('PHYSICS', 'HL', 4),
  subject('CHEMISTRY', 'SL', 4),
  subject('ECONOMICS', 'SL', 3),
]
const fourHlStemSubjects = stemSubjects.map((item) =>
  item.subject_code === 'CHEMISTRY' ? { ...item, level: 'HL' } : item,
)

function coveredProgram(programId, extras = {}) {
  return {
    program_id: programId,
    university_name: `University ${programId}`,
    program_name: `Program ${programId}`,
    fit_status: 'FULLY_COVERED',
    ...extras,
  }
}

function legacyScenario({
  id,
  name,
  selectedProgramIds,
  subjects: scenarioSubjects,
  externalLanguage = false,
}) {
  return {
    scenario_id: id,
    name,
    strategy_tag: name,
    subjects: scenarioSubjects,
    hl_count: scenarioSubjects.filter((item) => item.level === 'HL').length,
    workload_level:
      scenarioSubjects.filter((item) => item.level === 'HL').length >= 4
        ? 'EXTREME'
        : 'HIGH',
    external_language_study_required: externalLanguage,
    covered_programs: selectedProgramIds.map(coveredProgram),
    uncovered_programs: [],
    coverage_rate_percent: 100,
    target_ib_score: 40,
    strategic_summary: name,
  }
}

function normalizeLegacy(name, ids, scenarios, recommendedScenarioId) {
  return {
    name,
    oldPlanCount: scenarios.length,
    normalized: normalizePlanningResponse(
      {
        scenarios,
        recommended_scenario_id:
          recommendedScenarioId ?? scenarios[0]?.scenario_id,
      },
      { selectedProgramIds: ids, selectionRevision: 7 },
    ),
  }
}

test('curriculum signatures use stable subject identity, language and level', () => {
  const first = [
    subject('MATH_AA', 'HL'),
    { ...subject('ENGLISH_B', 'HL'), language: 'en', variant: 'B' },
  ]
  const second = [
    { ...first[1] },
    { ...first[0] },
  ]
  assert.equal(getCurriculumSignature(first), getCurriculumSignature(second))
  assert.notEqual(
    getCurriculumSignature(first),
    getCurriculumSignature([
      subject('MATH_AA', 'SL'),
      { ...subject('ENGLISH_B', 'HL'), language: 'en', variant: 'B' },
    ]),
  )
})

test('R1 merges duplicate curricula and preserves the external language task', () => {
  const ids = ['kit_cs', 'bristol_me', 'bristol_cs', 'uwe_electrical']
  const result = normalizeLegacy(
    'R1',
    ids,
    [
      legacyScenario({
        id: 'stem',
        name: 'STEM',
        selectedProgramIds: ids,
        subjects: stemSubjects,
        externalLanguage: false,
      }),
      legacyScenario({
        id: 'german',
        name: '课外 German',
        selectedProgramIds: ids,
        subjects: [...stemSubjects].reverse(),
        externalLanguage: true,
      }),
    ],
    'german',
  )

  assert.equal(result.oldPlanCount, 2)
  assert.equal(result.normalized.plans.length, 1)
  assert.equal(result.normalized.recommended_plan_id, 'stem')
  assert.equal(
    result.normalized.plans[0].external_language_study_required,
    true,
  )
  assert.equal(result.normalized.plans[0].coverage.subject_met_count, 4)
  assert.ok(
    result.normalized.plans[0].evaluations.every(
      (evaluation) => evaluation.language_status === 'action_required',
    ),
  )
})

test('R2 keeps genuinely different Chemistry and CS curricula', () => {
  const ids = ['waterloo_ece', 'bristol_me', 'bristol_cs', 'uwe_electrical']
  const csSubjects = [
    ...stemSubjects.filter((item) => item.subject_code !== 'CHEMISTRY'),
    subject('COMPUTER_SCIENCE', 'HL', 4),
  ]
  const result = normalizeLegacy('R2', ids, [
    legacyScenario({
      id: 'stem',
      name: 'STEM',
      selectedProgramIds: ids,
      subjects: fourHlStemSubjects,
    }),
    legacyScenario({
      id: 'cs',
      name: 'CS 替代',
      selectedProgramIds: ids.slice(1),
      subjects: csSubjects,
    }),
  ])

  assert.equal(result.oldPlanCount, 2)
  assert.equal(result.normalized.plans.length, 2)
  assert.deepEqual(
    result.normalized.plans.map(
      (plan) => plan.workload.hl_count,
    ),
    [4, 4],
  )
})

test('R3 keeps coverage, focused and humanities-direction differences', () => {
  const ids = [
    'waterloo_ece',
    'bristol_me',
    'bristol_cs',
    'uwe_electrical',
    'bristol_business',
  ]
  const scenarios = [
    legacyScenario({
      id: 'coverage',
      name: 'STEM',
      selectedProgramIds: ids,
      subjects: fourHlStemSubjects,
    }),
    legacyScenario({
      id: 'humanities',
      name: '跨赛道人文',
      selectedProgramIds: ['bristol_business', 'waterloo_ece'],
      subjects: [
        ...stemSubjects.filter((item) =>
          ['ENGLISH_B', 'CHINESE_A', 'MATH_AA', 'ECONOMICS'].includes(
            item.subject_code,
          ),
        ),
        subject('HISTORY', 'HL', 3),
        subject('GEOGRAPHY', 'SL', 3),
      ],
    }),
    legacyScenario({
      id: 'cs',
      name: 'CS 替代',
      selectedProgramIds: ids.slice(1),
      subjects: [
        ...stemSubjects.filter((item) => item.subject_code !== 'CHEMISTRY'),
        subject('COMPUTER_SCIENCE', 'HL', 4),
      ],
    }),
  ]
  const result = normalizeLegacy('R3', ids, scenarios)

  assert.equal(result.oldPlanCount, 3)
  assert.equal(result.normalized.plans.length, 3)
  assert.ok(
    result.normalized.plans.every(
      (plan) => plan.coverage.total_selected_count === 5,
    ),
  )
})

test('R4 keeps History and Geography as distinct curricula', () => {
  const ids = [
    'bristol_business',
    'bristol_economics',
    'uwe_business',
    'waterloo_accounting',
  ]
  const commonSubjects = [
    subject('ENGLISH_B', 'HL', 2),
    subject('CHINESE_A', 'SL', 1),
    subject('MATH_AA', 'HL', 5),
    subject('ECONOMICS', 'HL', 3),
    subject('BUSINESS_MANAGEMENT', 'HL', 3),
  ]
  const result = normalizeLegacy('R4', ids, [
    legacyScenario({
      id: 'history',
      name: 'History',
      selectedProgramIds: ids,
      subjects: [...commonSubjects, subject('HISTORY', 'SL', 3)],
    }),
    legacyScenario({
      id: 'geography',
      name: 'Geography',
      selectedProgramIds: ids,
      subjects: [...commonSubjects, subject('GEOGRAPHY', 'SL', 3)],
    }),
  ])

  assert.equal(result.oldPlanCount, 2)
  assert.equal(result.normalized.plans.length, 2)
  assert.deepEqual(
    result.normalized.plans.map((plan) => plan.workload.hl_count),
    [4, 4],
  )
})

test('new contract preserves unknown coverage and does not claim a score result', () => {
  const result = normalizePlanningResponse(
    {
      schema_version: '2.0',
      selection_revision: 3,
      plans: [
        {
          plan_id: 'balanced',
          curriculum_signature: 'v2:math|hl',
          subjects: [subject('MATH_AA', 'HL')],
          evaluations: [
            {
              program_id: 'known',
              subject_status: 'met',
              score_status: 'not_assessed',
              language_status: 'unknown',
            },
            {
              program_id: 'unknown',
              subject_status: 'unknown',
              score_status: 'unknown',
              language_status: 'unknown',
            },
          ],
          coverage: {
            subject_met_count: 1,
            subject_not_met_count: 0,
            subject_unknown_count: 1,
            total_selected_count: 2,
          },
        },
      ],
    },
    { selectedProgramIds: ['known', 'unknown'], selectionRevision: 3 },
  )

  assert.deepEqual(result.plans[0].coverage, {
    subject_met_count: 1,
    subject_not_met_count: 0,
    subject_unknown_count: 1,
    total_selected_count: 2,
  })
  assert.equal(result.plans[0].evaluations[0].score_status, 'not_assessed')
  assert.equal(isPlanningResponseCurrent(result, 3), true)
  assert.equal(isPlanningResponseCurrent(result, 4), false)
  assert.equal(isPlanningResponseStale(result, 4), true)
  assert.equal(isPlanningResponseStale({ schema_version: 'legacy' }, 4), false)
})

test('selection synchronization serializes rapid snapshots without losing order', async () => {
  const enqueue = createSerialTaskQueue()
  const started = []
  const completed = []
  let releaseFirst
  let markFirstStarted
  const firstBlocked = new Promise((resolve) => {
    releaseFirst = resolve
  })
  const firstStarted = new Promise((resolve) => {
    markFirstStarted = resolve
  })

  const first = enqueue(async () => {
    started.push(['one'])
    markFirstStarted()
    await firstBlocked
    completed.push('one')
    return 'one'
  })
  const second = enqueue(async () => {
    started.push(['one', 'two'])
    completed.push('two')
    return 'two'
  })
  const third = enqueue(async () => {
    started.push(['two'])
    completed.push('three')
    return 'three'
  })

  await firstStarted
  assert.deepEqual(started, [['one']])
  releaseFirst()
  await Promise.all([first, second, third])
  assert.deepEqual(completed, ['one', 'two', 'three'])
  assert.deepEqual(started, [['one'], ['one', 'two'], ['two']])
})

