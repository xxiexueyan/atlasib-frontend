const knownSubjectStatuses = new Set(['met', 'not_met', 'unknown'])
const knownScoreStatuses = new Set([
  'met',
  'not_met',
  'not_assessed',
  'unknown',
])
const knownLanguageStatuses = new Set([
  'satisfied',
  'action_required',
  'unknown',
  'not_applicable',
])

function uniqueStrings(values) {
  return [
    ...new Set(
      (Array.isArray(values) ? values : [])
        .filter((value) => typeof value === 'string')
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ]
}

function normalizeSubject(subject, index) {
  return {
    subject_code:
      subject?.subject_code ?? subject?.code ?? `UNKNOWN_SUBJECT_${index + 1}`,
    language: subject?.language,
    variant: subject?.variant ?? subject?.course_variant,
    level: subject?.level ?? subject?.subject_level ?? 'SL',
    subject_name: subject?.subject_name ?? subject?.name ?? subject?.subject_code,
    group_number: subject?.group_number,
    group_name: subject?.group_name,
    target_grade: subject?.target_grade,
    recommended_score: subject?.recommended_score,
    reason_codes: uniqueStrings(
      subject?.reason_codes ?? subject?.requirement_types,
    ),
    requirement_refs: uniqueStrings(
      subject?.requirement_refs ?? subject?.requested_by,
    ),
    requested_by: uniqueStrings(subject?.requested_by),
    level_locked: subject?.level_locked === true,
    advisory_notes: subject?.advisory_notes,
  }
}

export function getCurriculumSignature(subjects, ruleVersion = 'legacy') {
  const subjectSignature = (Array.isArray(subjects) ? subjects : [])
    .map(normalizeSubject)
    .map((subject) =>
      [
        subject.subject_code,
        subject.language ?? '',
        subject.variant ?? '',
        subject.level,
      ].join('|'),
    )
    .sort()
    .join(';')
  return `${ruleVersion}:${subjectSignature}`
}

function normalizeGap(gap) {
  if (!gap) return null
  if (typeof gap === 'string') {
    return { code: 'unknown_requirement', message: gap }
  }
  return {
    code: gap.code ?? 'unknown_requirement',
    message: gap.message,
    program_ids: uniqueStrings(gap.program_ids),
    subject_code: gap.subject_code,
    expected: gap.expected,
    actual: gap.actual,
    source_refs: uniqueStrings(gap.source_refs ?? gap.evidence_refs),
  }
}

function normalizeEvaluation(evaluation, fallbackStatus) {
  const subjectStatus = knownSubjectStatuses.has(evaluation?.subject_status)
    ? evaluation.subject_status
    : fallbackStatus
  const scoreStatus = knownScoreStatuses.has(evaluation?.score_status)
    ? evaluation.score_status
    : 'not_assessed'
  const languageStatus = knownLanguageStatuses.has(
    evaluation?.language_status,
  )
    ? evaluation.language_status
    : fallbackStatus === 'met'
      ? evaluation?.fit_status === 'SUBJECT_FIT_EXTERNAL_LANG_REQ'
        ? 'action_required'
        : 'unknown'
      : 'unknown'

  return {
    ...evaluation,
    program_id: evaluation?.program_id,
    university_name:
      evaluation?.university_name ?? evaluation?.universityName,
    program_name:
      evaluation?.program_name ??
      evaluation?.programName ??
      evaluation?.name_en ??
      evaluation?.name_cn,
    requirement_status:
      evaluation?.requirement_status ?? 'legacy_requirements',
    subject_status: subjectStatus,
    score_status: scoreStatus,
    language_status: languageStatus,
    extra_assessment_status:
      evaluation?.extra_assessment_status ??
      (languageStatus === 'action_required' ? 'action_required' : 'unknown'),
    unmet_requirements: (evaluation?.unmet_requirements ?? [])
      .map(normalizeGap)
      .filter(Boolean),
    evidence_refs: uniqueStrings(evaluation?.evidence_refs),
  }
}

function legacyEvaluations(scenario, selectedProgramIds) {
  const byId = new Map()
  for (const program of scenario?.covered_programs ?? []) {
    if (!program?.program_id) continue
    const evaluation = normalizeEvaluation(
      program,
      program.fit_status === 'UNFIT' ? 'not_met' : 'met',
    )
    if (
      scenario?.external_language_study_required === true &&
      evaluation.subject_status === 'met'
    ) {
      evaluation.language_status = 'action_required'
      evaluation.extra_assessment_status = 'action_required'
    }
    byId.set(program.program_id, evaluation)
  }
  for (const program of scenario?.uncovered_programs ?? []) {
    if (!program?.program_id) continue
    const evaluation = normalizeEvaluation(program, 'not_met')
    if (program.unfit_reason) {
      evaluation.unmet_requirements.push({
        code: 'legacy_unmet_requirement',
        message: program.unfit_reason,
      })
    }
    byId.set(program.program_id, evaluation)
  }
  for (const programId of selectedProgramIds) {
    if (byId.has(programId)) continue
    byId.set(
      programId,
      normalizeEvaluation({ program_id: programId }, 'unknown'),
    )
  }
  return [...byId.values()]
}

function getCoverage(evaluations, totalSelectedCount) {
  const counts = { met: 0, not_met: 0, unknown: 0 }
  for (const evaluation of evaluations) {
    const status = evaluation.subject_status
    if (Object.hasOwn(counts, status)) counts[status] += 1
  }
  const evaluatedCount = counts.met + counts.not_met + counts.unknown
  counts.unknown += Math.max(0, totalSelectedCount - evaluatedCount)
  return {
    subject_met_count: counts.met,
    subject_not_met_count: counts.not_met,
    subject_unknown_count: counts.unknown,
    total_selected_count: totalSelectedCount,
  }
}

function normalizePlan(rawPlan, index, selectedProgramIds, ruleVersion) {
  const isNewPlan = Array.isArray(rawPlan?.evaluations)
  const subjects = (rawPlan?.subjects ?? []).map(normalizeSubject)
  const evaluations = isNewPlan
    ? rawPlan.evaluations.map((evaluation) =>
        normalizeEvaluation(evaluation, 'unknown'),
      )
    : legacyEvaluations(rawPlan, selectedProgramIds)
  const curriculumSignature =
    rawPlan?.curriculum_signature ??
    getCurriculumSignature(subjects, ruleVersion)
  const planId = rawPlan?.plan_id ?? rawPlan?.scenario_id ?? `legacy-plan-${index + 1}`
  const coverage =
    rawPlan?.coverage ??
    getCoverage(evaluations, selectedProgramIds.length)
  const languageTasks = Array.isArray(rawPlan?.language_tasks)
    ? rawPlan.language_tasks
    : []
  const externalLanguageRequired =
    rawPlan?.external_language_study_required === true ||
    languageTasks.some((task) => task?.status === 'action_required') ||
    evaluations.some(
      (evaluation) => evaluation.language_status === 'action_required',
    )

  return {
    ...rawPlan,
    plan_id: planId,
    scenario_id: rawPlan?.scenario_id ?? planId,
    source_plan_ids: uniqueStrings(
      [...(rawPlan?.source_plan_ids ?? []), planId, rawPlan?.scenario_id],
    ),
    curriculum_signature: curriculumSignature,
    roles: uniqueStrings(rawPlan?.roles),
    optimized_for_program_ids: uniqueStrings(
      rawPlan?.optimized_for_program_ids,
    ),
    origins: Array.isArray(rawPlan?.origins) ? rawPlan.origins : [],
    title_key: rawPlan?.title_key,
    title_params: rawPlan?.title_params,
    name: rawPlan?.name,
    strategy_tag: rawPlan?.strategy_tag,
    strategic_summary: rawPlan?.strategic_summary,
    subjects,
    feasibility: rawPlan?.feasibility ?? {
      curriculum: subjects.length > 0 ? 'valid' : 'invalid',
      school: 'unknown',
      issues: [],
    },
    evaluations,
    coverage,
    workload: rawPlan?.workload ?? {
      hl_count:
        rawPlan?.hl_count ??
        subjects.filter((subject) => subject.level === 'HL').length,
      additional_tasks: rawPlan?.additional_tasks ?? [],
      four_hl_reason_codes: uniqueStrings(rawPlan?.four_hl_reason_codes),
    },
    score_assessment: rawPlan?.score_assessment ?? {
      required: rawPlan?.target_ib_score ?? null,
      status: 'not_assessed',
    },
    language_tasks: languageTasks,
    external_language_study_required: externalLanguageRequired,
    differences: Array.isArray(rawPlan?.differences) ? rawPlan.differences : [],
    explanation_codes: uniqueStrings(rawPlan?.explanation_codes),
    // Legacy aliases keep the current screen operational during migration.
    target_ib_score:
      rawPlan?.score_assessment?.required?.score ??
      rawPlan?.score_assessment?.required ??
      rawPlan?.target_ib_score ??
      0,
    hl_count:
      rawPlan?.workload?.hl_count ??
      rawPlan?.hl_count ??
      subjects.filter((subject) => subject.level === 'HL').length,
    workload_level:
      rawPlan?.workload_level ??
      rawPlan?.workload?.level ??
      (subjects.filter((subject) => subject.level === 'HL').length >= 4
        ? 'EXTREME'
        : 'HIGH'),
    coverage_rate_percent:
      rawPlan?.coverage_rate_percent ??
      (coverage.total_selected_count > 0
        ? Math.round(
            (coverage.subject_met_count / coverage.total_selected_count) * 100,
          )
        : 0),
    covered_programs:
      rawPlan?.covered_programs ??
      evaluations.filter((evaluation) => evaluation.subject_status === 'met'),
    uncovered_programs:
      rawPlan?.uncovered_programs ??
      evaluations.filter(
        (evaluation) => evaluation.subject_status === 'not_met',
      ),
    unknown_programs:
      rawPlan?.unknown_programs ??
      evaluations.filter(
        (evaluation) => evaluation.subject_status === 'unknown',
      ),
  }
}

function mergePlans(first, second) {
  const byProgram = new Map(
    first.evaluations.map((evaluation) => [evaluation.program_id, evaluation]),
  )
  for (const evaluation of second.evaluations) {
    const previous = byProgram.get(evaluation.program_id)
    if (
      !previous ||
      (previous.subject_status === 'unknown' &&
        evaluation.subject_status !== 'unknown') ||
      (previous.language_status === 'unknown' &&
        evaluation.language_status !== 'unknown')
    ) {
      byProgram.set(evaluation.program_id, evaluation)
    }
  }
  const evaluations = [...byProgram.values()]
  return normalizePlan(
    {
      ...first,
      source_plan_ids: uniqueStrings([
        ...first.source_plan_ids,
        ...second.source_plan_ids,
      ]),
      roles: uniqueStrings([...first.roles, ...second.roles]),
      optimized_for_program_ids: uniqueStrings([
        ...first.optimized_for_program_ids,
        ...second.optimized_for_program_ids,
      ]),
      origins: [...first.origins, ...second.origins],
      evaluations,
      language_tasks: [...first.language_tasks, ...second.language_tasks],
      external_language_study_required:
        first.external_language_study_required ||
        second.external_language_study_required,
      coverage: getCoverage(evaluations, first.coverage.total_selected_count),
    },
    0,
    evaluations.map((evaluation) => evaluation.program_id),
    first.ruleVersion,
  )
}

export function normalizePlanningResponse(
  response,
  {
    selectedProgramIds = [],
    selectionRevision = 0,
    curriculumRuleVersion = 'legacy',
  } = {},
) {
  const selectedIds = uniqueStrings(selectedProgramIds)
  const rawPlans = Array.isArray(response?.plans)
    ? response.plans
    : Array.isArray(response?.scenarios)
      ? response.scenarios
      : []
  const plans = rawPlans.map((plan, index) =>
    normalizePlan(plan, index, selectedIds, curriculumRuleVersion),
  )
  const deduplicatedPlans = []
  const plansBySignature = new Map()

  for (const plan of plans) {
    const existingIndex = plansBySignature.get(plan.curriculum_signature)
    if (existingIndex === undefined) {
      plansBySignature.set(plan.curriculum_signature, deduplicatedPlans.length)
      deduplicatedPlans.push(plan)
      continue
    }
    deduplicatedPlans[existingIndex] = mergePlans(
      deduplicatedPlans[existingIndex],
      plan,
    )
  }

  const requestedRecommendedPlanId =
    response?.recommended_plan_id ??
    response?.recommended_scenario_id ??
    deduplicatedPlans[0]?.plan_id
  const recommendedPlanId =
    deduplicatedPlans.find(
      (plan) =>
        plan.plan_id === requestedRecommendedPlanId ||
        plan.source_plan_ids.includes(requestedRecommendedPlanId),
    )?.plan_id ?? deduplicatedPlans[0]?.plan_id

  return {
    schema_version: response?.schema_version ?? 'legacy',
    engine_version: response?.engine_version ?? 'unknown',
    requirement_snapshot_version:
      response?.requirement_snapshot_version ?? 'unknown',
    selection_revision:
      response?.selection_revision ?? selectionRevision,
    input_hash: response?.input_hash,
    generation_mode:
      response?.generation_mode ??
      (selectedIds.length <= 3 ? 'per_program' : 'multi_program'),
    selected_program_ids:
      uniqueStrings(response?.selected_program_ids).length > 0
        ? uniqueStrings(response?.selected_program_ids)
        : selectedIds,
    plans: deduplicatedPlans,
    warnings: response?.warnings ?? response?.universal_warnings ?? [],
    empty_reason: response?.empty_reason,
    original_plan_count: plans.length,
    // Compatibility aliases for current consumers.
    scenarios: deduplicatedPlans,
    recommended_scenario_id: recommendedPlanId,
    recommended_plan_id: recommendedPlanId,
    universal_warnings: response?.warnings ?? response?.universal_warnings ?? [],
    total_selected_programs:
      response?.selected_program_ids?.length ?? selectedIds.length,
  }
}

export function isPlanningResponseCurrent(response, selectionRevision) {
  return response?.selection_revision === selectionRevision
}

export function isPlanningResponseStale(response, selectionRevision) {
  return (
    Number.isInteger(response?.selection_revision) &&
    response.selection_revision !== selectionRevision
  )
}

