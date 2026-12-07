import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  LoaderCircle,
  Plus,
  Save,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react'
import { getPrograms } from '../api/dictionary.js'
import { calculateMultiScenario } from '../api/harmonizer.js'
import SoftEmailCaptureCard from '../components/common/SoftEmailCaptureCard.jsx'
import {
  getHarmonizerErrorMessage,
  getProgramFitStatus,
  getProgramLanguageTip,
  getSelectedScenarioId,
  isProfileNotFoundError,
  requiresExternalLanguageStudy,
} from '../api/harmonizerData.js'
import { userProgramApi } from '../api/userPrograms.js'
import { usePlan } from '../context/PlanContext.jsx'
import {
  isPlanningResponseStale,
  normalizePlanningResponse,
} from '../api/planning.js'

function asList(value) {
  return Array.isArray(value) ? value : []
}

function getPlanTitle(plan, t) {
  if (typeof plan?.name === 'string' && plan.name.trim()) return plan.name
  if (plan?.title_key) {
    const translated = t(`harmonizer.plan_titles.${plan.title_key}`, {
      ...plan.title_params,
      defaultValue: '',
    })
    if (translated) return translated
  }
  const role = asList(plan?.roles)[0]
  if (role) {
    const translated = t(`harmonizer.plan_roles.${role}`, {
      defaultValue: '',
    })
    if (translated) return translated
  }
  return t('harmonizer.plan_fallback_title')
}

function getShortPlanTitle(plan, t) {
  const role = asList(plan?.roles)[0]
  if (role) {
    const translated = t(`harmonizer.plan_roles.${role}`, {
      defaultValue: '',
    })
    if (translated) return translated
  }
  return getPlanTitle(plan, t)
}

function getCurriculumDifferences(plan, referencePlan) {
  if (!referencePlan || plan?.plan_id === referencePlan?.plan_id) return []
  const currentSubjects = new Map(
    asList(plan?.subjects).map((subject) => [subject.subject_code, subject]),
  )
  const referenceSubjects = new Map(
    asList(referencePlan?.subjects).map((subject) => [
      subject.subject_code,
      subject,
    ]),
  )
  const differences = []

  for (const [subjectCode, subject] of currentSubjects) {
    const referenceSubject = referenceSubjects.get(subjectCode)
    if (!referenceSubject) {
      differences.push({
        code: 'added_subject',
        subject: subject.subject_name ?? subjectCode,
        level: subject.level,
      })
    } else if (referenceSubject.level !== subject.level) {
      differences.push({
        code: 'level_changed',
        subject: subject.subject_name ?? subjectCode,
        from: referenceSubject.level,
        to: subject.level,
      })
    }
  }
  for (const [subjectCode, subject] of referenceSubjects) {
    if (!currentSubjects.has(subjectCode)) {
      differences.push({
        code: 'removed_subject',
        subject: subject.subject_name ?? subjectCode,
        level: subject.level,
      })
    }
  }
  return differences.slice(0, 4)
}

function getProgramId(program) {
  return program?.program_id ?? program?.programId ?? program?.id
}

function getProgramDisplayName(program, t) {
  const university =
    program?.university_name ??
    program?.universityName ??
    t('programs.university_missing')
  const name =
    program?.program_name ??
    program?.name_en ??
    program?.name_cn ??
    program?.program_name_zh ??
    program?.programName ??
    t('programs.program_name_missing')
  return `${university} · ${name}`
}

function getWorkloadLabel(level, t) {
  return (
    {
      EXTREME: t('harmonizer.workload_extreme'),
      HIGH: t('harmonizer.workload_high'),
      BALANCED: t('harmonizer.workload_balanced'),
    }[level] ?? t('harmonizer.workload_unknown')
  )
}

function getWorkloadClass(level) {
  return (
    {
      EXTREME: 'text-red-300',
      HIGH: 'text-amber-300',
      BALANCED: 'text-emerald-300',
    }[level] ?? 'text-slate-300'
  )
}

function getErrorInfo(error, t) {
  return getHarmonizerErrorMessage(error, t)
}

function ProgramFitCard({ program, covered, onRemove, removing }) {
  const { t, i18n } = useTranslation()
  const fitStatus = getProgramFitStatus(program, covered)
  const subjectStatus =
    program.subject_status ??
    (fitStatus === 'UNFIT' ? 'not_met' : fitStatus ? 'met' : 'unknown')
  const languageStatus =
    program.language_status ??
    (fitStatus === 'SUBJECT_FIT_EXTERNAL_LANG_REQ'
      ? 'action_required'
      : 'unknown')
  const needsExternalLanguageTest =
    languageStatus === 'action_required' ||
    fitStatus === 'SUBJECT_FIT_EXTERNAL_LANG_REQ'
  const isUnfit = subjectStatus === 'not_met'
  const isUnknown = subjectStatus === 'unknown'
  const statusClass = needsExternalLanguageTest
    ? 'border-cyan-800/60'
    : isUnknown
      ? 'border-slate-700'
    : isUnfit
      ? 'border-amber-900/60'
      : 'border-emerald-900/40'
  const badgeClass = needsExternalLanguageTest
    ? 'border-cyan-700 bg-cyan-950 text-cyan-300'
    : isUnknown
      ? 'border-slate-700 bg-slate-900 text-slate-300'
    : isUnfit
      ? 'border-amber-800 bg-amber-950 text-amber-300'
      : 'border-emerald-800 bg-emerald-950 text-emerald-300'
  const badgeLabel = needsExternalLanguageTest
    ? `⚠ ${t('status_badges.language_action_required')}`
    : isUnknown
      ? t('status_badges.requirements_unknown')
      : isUnfit
        ? `❌ ${t('status_badges.unfit')}`
        : t('status_badges.target_score_dependent')

  return (
    <article
      className={`space-y-2.5 rounded-2xl border bg-slate-900/90 p-3.5 shadow-sm ${statusClass}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1 pr-2">
          <div className="flex items-center gap-1.5">
            <span className="shrink-0 text-sm" aria-hidden="true">
              {program.flag_emoji || '🌐'}
            </span>
            <h4 className="min-w-0 text-xs font-bold leading-snug tracking-tight text-white sm:text-sm">
              {program.university_name}
            </h4>
          </div>
          <div className="mt-0.5 text-[11px] font-medium leading-normal text-slate-300 sm:text-xs">
            {program.program_name}
          </div>
        </div>
        <div className="shrink-0 pt-0.5">
          <span
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-medium shadow-sm ${badgeClass}`}
          >
            {badgeLabel}
          </span>
        </div>
      </div>
      {isUnfit && onRemove && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onRemove(program.program_id)}
            disabled={removing}
            className="text-[10px] text-slate-400 underline underline-offset-2 hover:text-white disabled:opacity-50"
          >
            {t('harmonizer.remove')}
          </button>
        </div>
      )}
      {needsExternalLanguageTest && (
        <div className="mt-2.5 w-full space-y-1 rounded-xl border border-slate-800/80 bg-slate-950/80 p-2.5 text-[11px] leading-relaxed text-slate-300">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-cyan-400">
            <span aria-hidden="true">💡</span>
            <span>{t('harmonizer.language_tip')}</span>
          </div>
          <p className="pl-4 text-[11px] leading-relaxed text-slate-300">
            {getProgramLanguageTip(program, t, i18n.language)}
          </p>
        </div>
      )}
      {isUnfit && program.unfit_reason && (
        <p className="mt-2.5 w-full rounded-xl border border-amber-900/40 bg-slate-950/70 p-2.5 text-xs leading-relaxed text-amber-100/90">
          <strong>{t('harmonizer.unfit_reason')}</strong> {program.unfit_reason}
        </p>
      )}
    </article>
  )
}

function ScenarioPrintCard({ scenario, selectedProgramIds, t, language }) {
  if (!scenario) return null

  return (
    <div className="scenario-print-card">
      <h1>AtlasIB · {getPlanTitle(scenario, t)}</h1>
      <p>{scenario.strategy_tag}</p>
      {requiresExternalLanguageStudy(scenario) && (
        <p>{t('harmonizer.ext_lang_required')}</p>
      )}
      <p>
        {t('harmonizer.coverage')} {scenario.coverage_rate_percent}% ·{' '}
        {asList(scenario.covered_programs).length}/
        {selectedProgramIds.length} {t('programs.selected')}
      </p>
      <h2>{t('harmonizer.covered', { count: asList(scenario.covered_programs).length })}</h2>
      <ul>
        {asList(scenario.covered_programs).map((program) => (
          <li key={program.program_id}>
            {program.university_name} · {program.program_name} ·{' '}
            {getProgramFitStatus(program, true) ===
            'SUBJECT_FIT_EXTERNAL_LANG_REQ'
              ? t('status_badges.subject_fit_lang_req')
              : t('status_badges.fully_covered')}
            {getProgramFitStatus(program, true) ===
              'SUBJECT_FIT_EXTERNAL_LANG_REQ' &&
              `: ${getProgramLanguageTip(program, t, language)}`}
          </li>
        ))}
      </ul>
      <h2>{t('harmonizer.uncovered', { count: asList(scenario.uncovered_programs).length })}</h2>
      <ul>
        {asList(scenario.uncovered_programs).map((program) => (
          <li key={program.program_id}>
            {program.university_name} · {program.program_name}：
            {program.unfit_reason}
          </li>
        ))}
      </ul>
      <h2>{t('harmonizer.subjects', { name: getPlanTitle(scenario, t) })}</h2>
      <ol>
        {asList(scenario.subjects).map((subject) => (
          <li key={subject.subject_code}>
            Group {subject.group_number} · {subject.subject_name} ·{' '}
            {subject.level} · {t('harmonizer.target_grade', { grade: subject.target_grade })}
            {subject.advisory_notes ? ` · ${subject.advisory_notes}` : ''}
          </li>
        ))}
      </ol>
      <h2>{t('harmonizer.strategy')}</h2>
      <p>{scenario.strategic_summary}</p>
      <p>{getWorkloadLabel(scenario.workload_level, t)}</p>
    </div>
  )
}

export default function HarmonizerView() {
  const { t, i18n } = useTranslation()
  const {
    selectedProgramIds,
    selectionRevision,
    setActiveTab,
    toggleProgram,
    removeProgramsFromSelection,
    currentProfileId,
    diagnosisResult,
    isLoadingSavedPrograms,
    isSyncingPrograms,
    activeScenario,
    activeScenarioIsStale,
    activeScenarioIsLegacy,
    applyScenarioAsActive,
    clearExpiredProfile,
  } = usePlan()
  const [scenarioSelection, setScenarioSelection] = useState(null)
  const [applyError, setApplyError] = useState('')
  const [showProgramsDrawer, setShowProgramsDrawer] = useState(false)
  const [showMatches, setShowMatches] = useState(false)
  const [showNotes, setShowNotes] = useState(false)
  const [expandedSubjectId, setExpandedSubjectId] = useState(null)
  const [showComparison, setShowComparison] = useState(false)
  const [comparisonPlanId, setComparisonPlanId] = useState(null)
  const matchesRef = useRef(null)

  const harmonizeQuery = useQuery({
    queryKey: [
      'harmonize_multi',
      selectedProgramIds,
      currentProfileId,
      selectionRevision,
    ],
    queryFn: async () => {
      const payload = {
        program_ids: selectedProgramIds,
        selection_revision: selectionRevision,
        ...(currentProfileId ? { profile_id: currentProfileId } : {}),
      }
      try {
        const response = await calculateMultiScenario(payload)
        if (isPlanningResponseStale(response, selectionRevision)) {
          throw new Error('Selection changed while generating the plan.')
        }
        return normalizePlanningResponse(response, {
          selectedProgramIds,
          selectionRevision,
        })
      } catch (error) {
        if (currentProfileId && isProfileNotFoundError(error)) {
          clearExpiredProfile(currentProfileId)
          const response = await calculateMultiScenario({
            program_ids: selectedProgramIds,
            selection_revision: selectionRevision,
          })
          if (isPlanningResponseStale(response, selectionRevision)) {
            throw new Error('Selection changed while generating the plan.')
          }
          return normalizePlanningResponse(response, {
            selectedProgramIds,
            selectionRevision,
          })
        }
        throw error
      }
    },
    enabled:
      !isLoadingSavedPrograms &&
      selectedProgramIds.length > 0 &&
      selectedProgramIds.length <= 50,
    retry: false,
  })

  const selectedProgramsQuery = useQuery({
    queryKey: ['profile-programs', currentProfileId],
    queryFn: () => userProgramApi.getSelectedPrograms(currentProfileId),
    enabled: Boolean(currentProfileId) && !isLoadingSavedPrograms,
  })

  const catalogQuery = useQuery({
    queryKey: ['programs', 'multi-scenario-labels'],
    queryFn: async () => {
      const response = await getPrograms({ limit: 100 })
      return Array.isArray(response)
        ? response
        : response?.items ?? response?.programs ?? []
    },
  })

  const harmonizeData = harmonizeQuery.data
  const scenarios = asList(harmonizeData?.scenarios)
  const activeScenarioId = getSelectedScenarioId(
    scenarioSelection,
    harmonizeData,
  )

  const currentScenario = useMemo(
    () =>
      scenarios.find((scenario) => scenario.scenario_id === activeScenarioId) ??
      scenarios[0] ??
      null,
    [scenarios, activeScenarioId],
  )

  const programDetails = useMemo(() => {
    const details = new Map()
    for (const program of selectedProgramsQuery.data ?? []) {
      details.set(getProgramId(program), program)
    }
    for (const program of diagnosisResult?.recommended_programs ?? []) {
      if (!details.has(getProgramId(program))) {
        details.set(getProgramId(program), program)
      }
    }
    for (const program of catalogQuery.data ?? []) {
      if (!details.has(getProgramId(program))) {
        details.set(getProgramId(program), program)
      }
    }
    return details
  }, [
    selectedProgramsQuery.data,
    diagnosisResult,
    catalogQuery.data,
  ])

  async function removeSelectedProgram(programId) {
    await toggleProgram(programId)
  }

  async function removeInvalidPrograms(programIds) {
    await removeProgramsFromSelection(programIds)
    await selectedProgramsQuery.refetch()
  }

  function saveCurrentScenario() {
    setApplyError('')
    const result = applyScenarioAsActive(currentScenario, harmonizeData)
    if (!result.success) setApplyError(result.error)
  }

  function exportScenario() {
    window.print()
  }

  const errorInfo = harmonizeQuery.isError
    ? getErrorInfo(harmonizeQuery.error, t)
    : null
  const coveredPrograms = asList(currentScenario?.covered_programs)
  const uncoveredPrograms = asList(currentScenario?.uncovered_programs)
  const unknownPrograms = asList(currentScenario?.unknown_programs)
  const subjects = asList(currentScenario?.subjects)
  const invalidProgramIds = errorInfo?.programIds ?? []
  const isCurrentScenarioSaved =
    Boolean(activeScenario) &&
    !activeScenarioIsStale &&
    activeScenario.scenario_id === currentScenario?.scenario_id
  const comparisonPlan =
    scenarios.find(
      (scenario) =>
        scenario.plan_id === comparisonPlanId &&
        scenario.plan_id !== currentScenario?.plan_id,
    ) ??
    scenarios.find((scenario) => scenario.plan_id !== currentScenario?.plan_id) ??
    null

  useEffect(() => {
    if (!showProgramsDrawer && !showComparison) return undefined
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      setShowProgramsDrawer(false)
      setShowComparison(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [showProgramsDrawer, showComparison])

  function openMatches() {
    setShowMatches(true)
    window.requestAnimationFrame(() =>
      matchesRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      }),
    )
  }

  if (selectedProgramIds.length === 0) {
    return (
      <section className="rounded-2xl border border-amber-800 bg-amber-950/30 p-4 text-sm text-amber-200">
        {t('harmonizer.no_programs')}
        <button
          type="button"
          onClick={() => setActiveTab('programs')}
          className="ml-2 font-semibold text-cyan-300 underline underline-offset-2"
        >
          {t('harmonizer.choose_programs')}
        </button>
      </section>
    )
  }

  if (selectedProgramIds.length > 50) {
    return (
      <section className="rounded-2xl border border-amber-800 bg-amber-950/30 p-4 text-sm text-amber-100">
        {t('harmonizer.too_many', { count: selectedProgramIds.length })}
        <button
          type="button"
          onClick={() => setActiveTab('programs')}
          className="ml-2 font-semibold text-cyan-300 underline underline-offset-2"
        >
          {t('harmonizer.manage')}
        </button>
      </section>
    )
  }

  return (
    <section className="space-y-4 pb-28" aria-labelledby="harmonizer-heading">
      <style>{`
        .scenario-print-card { display: none; }
        @media print {
          body * { visibility: hidden !important; }
          .scenario-print-card, .scenario-print-card * { visibility: visible !important; }
          .scenario-print-card {
            display: block !important;
            position: absolute;
            inset: 0;
            padding: 24px;
            color: #111827;
            background: white;
            font: 12pt/1.5 sans-serif;
          }
          .scenario-print-card h1 { font-size: 22pt; margin-bottom: 8px; }
          .scenario-print-card h2 { font-size: 15pt; margin: 18px 0 6px; }
          .scenario-print-card ul, .scenario-print-card ol { padding-left: 24px; }
        }
      `}</style>

      <h2 id="harmonizer-heading" className="text-lg font-bold text-white">
        {t('harmonizer.title')}
      </h2>

      <button
        type="button"
        onClick={() => setShowProgramsDrawer(true)}
        className="flex min-h-11 w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-left"
      >
        <span className="text-xs font-semibold text-slate-200">
          {t('harmonizer.selected_summary', {
            count: selectedProgramIds.length,
          })}
        </span>
        <ChevronRight className="h-4 w-4 text-cyan-300" aria-hidden="true" />
      </button>

      {activeScenarioIsStale && (
        <p
          role="status"
          className="rounded-xl border border-amber-800 bg-amber-950/40 p-3 text-xs text-amber-200"
        >
          {t('harmonizer.stale')}
        </p>
      )}
      {activeScenarioIsLegacy && !activeScenarioIsStale && (
        <p
          role="status"
          className="rounded-xl border border-slate-700 bg-slate-900/70 p-3 text-xs text-slate-300"
        >
          {t('harmonizer.legacy_saved_plan')}
        </p>
      )}

      {harmonizeQuery.isPending && (
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t('harmonizer.loading')}
          </div>
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-12 animate-pulse rounded-xl bg-slate-800/70"
            />
          ))}
        </div>
      )}

      {harmonizeQuery.isError && (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-red-800 bg-red-950/40 p-4 text-sm text-red-200"
        >
          <p className="font-bold">
            {errorInfo.code === 'program_not_found'
              ? t('harmonizer.program_not_found')
              : t('harmonizer.failed')}
          </p>
          <p className="text-xs leading-relaxed">{errorInfo.message}</p>
          {invalidProgramIds.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold">{t('harmonizer.invalid_programs')}</p>
              {invalidProgramIds.map((programId) => (
                <p key={programId} className="text-[11px] text-red-100">
                  · {getProgramDisplayName(programDetails.get(programId) ?? {
                    program_id: programId,
                  }, t)}
                </p>
              ))}
              <button
                type="button"
                disabled={isSyncingPrograms}
                onClick={() => removeInvalidPrograms(invalidProgramIds)}
                className="mt-2 rounded-lg border border-red-700 px-3 py-2 text-xs font-semibold hover:bg-red-900/50 disabled:opacity-50"
              >
                {isSyncingPrograms ? t('harmonizer.removing') : t('harmonizer.remove_invalid')}
              </button>
            </div>
          )}
          {errorInfo.code === 'profile_not_found' && (
            <button
              type="button"
              onClick={() => setActiveTab('wizard')}
              className="rounded-lg border border-red-700 px-3 py-2 text-xs font-semibold hover:bg-red-900/50"
            >
              {t('harmonizer.diagnose_again')}
            </button>
          )}
          <button
            type="button"
            onClick={() => harmonizeQuery.refetch()}
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            {t('common.retry')}
          </button>
        </div>
      )}

      {harmonizeQuery.isSuccess && harmonizeData && (
        <>
          {scenarios.length > 1 && (
            <div className="sticky top-0 z-30 -mx-1 flex items-center gap-2 bg-slate-950/95 px-1 py-2 backdrop-blur">
              <div
              role="tablist"
              aria-label={t('harmonizer.choose_scenario')}
                className="flex min-w-0 flex-1 gap-1 overflow-x-auto"
              >
              {scenarios.map((scenario) => {
                const isActive =
                  scenario.scenario_id === currentScenario?.scenario_id
                return (
                  <button
                    key={scenario.scenario_id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setExpandedSubjectId(null)
                      setComparisonPlanId(
                        scenarios.find(
                          (item) => item.plan_id !== scenario.plan_id,
                        )?.plan_id ?? null,
                      )
                      setScenarioSelection({
                        data: harmonizeData,
                        scenarioId: scenario.scenario_id,
                      })
                    }}
                    className={`min-h-11 shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      isActive
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {getShortPlanTitle(scenario, t)}
                  </button>
                )
              })}
              </div>
              {scenarios.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowComparison(true)}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-slate-700 px-2.5 text-[10px] font-semibold text-slate-200"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('harmonizer.compare')}
                </button>
              )}
            </div>
          )}

          {currentScenario && (
            <>
              <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-cyan-300">
                      {t('harmonizer.target_evaluation')}
                    </p>
                    <h3 className="mt-1 text-sm font-bold text-white">
                      {getPlanTitle(currentScenario, t)}
                    </h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {currentScenario.strategic_summary}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/70 p-3">
                  <p className="text-sm font-bold text-white">
                    {t('harmonizer.subject_requirements_summary', {
                      met:
                        currentScenario.coverage?.subject_met_count ??
                        coveredPrograms.length,
                      total: selectedProgramIds.length,
                    })}
                  </p>
                  {(currentScenario.coverage?.subject_not_met_count > 0 ||
                    currentScenario.coverage?.subject_unknown_count > 0) && (
                    <button
                      type="button"
                      onClick={openMatches}
                      className="mt-1 text-left text-[11px] font-semibold text-amber-300"
                    >
                      {t('harmonizer.coverage_issue_summary', {
                        unmet:
                          currentScenario.coverage?.subject_not_met_count ??
                          uncoveredPrograms.length,
                        unknown:
                          currentScenario.coverage?.subject_unknown_count ??
                          unknownPrograms.length,
                      })}{' '}
                      {t('harmonizer.view_details')} &gt;
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                  <span className="rounded-lg bg-slate-800 px-2 py-1">
                    {t('harmonizer.hl_count', {
                      count: currentScenario.hl_count,
                    })}
                  </span>
                  <span className="rounded-lg bg-slate-800 px-2 py-1">
                    {requiresExternalLanguageStudy(currentScenario)
                      ? t('harmonizer.extra_language_task')
                      : t('harmonizer.no_extra_language_task')}
                  </span>
                  {coveredPrograms.length > 0 &&
                    currentScenario.target_ib_score > 0 && (
                      <span className="rounded-lg border border-indigo-800 bg-indigo-950 px-2 py-1 font-semibold text-indigo-200">
                        {t('harmonizer.predicted_floor', { score: currentScenario.target_ib_score })}
                      </span>
                    )}
                </div>
                <p className="border-t border-slate-800 pt-2 text-[10px] leading-relaxed text-slate-400">
                  {t('harmonizer.target_evaluation_premise')}
                </p>
                {coveredPrograms.length === 0 && (
                  <p className="text-[11px] text-amber-300">
                    {currentScenario.strictest_program}
                  </p>
                )}

                <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                  <h3 className="text-xs font-bold text-white">
                    {t('harmonizer.six_subjects')}
                  </h3>
                  <span className="text-[10px] text-slate-500">
                    {t('harmonizer.expand_subject_hint')}
                  </span>
                </div>
                <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950">
                  {subjects.map((subject) => {
                    const expanded = expandedSubjectId === subject.subject_code
                    return (
                      <article key={subject.subject_code}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() =>
                            setExpandedSubjectId(expanded ? null : subject.subject_code)
                          }
                          className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
                        >
                          <span className="min-w-0 text-xs font-semibold text-white">
                            {subject.subject_name}
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="text-[10px] font-bold text-slate-400">
                              {subject.level}
                            </span>
                            <span className="text-xs font-bold text-amber-300">
                              {t('harmonizer.target_grade', {
                                grade: subject.target_grade,
                              })}
                            </span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-slate-500 transition ${
                                expanded ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </span>
                        </button>
                        {expanded && (
                          <div className="space-y-2 border-t border-slate-800 px-3 py-3 text-[10px] leading-relaxed text-slate-400">
                            <p>
                              Group {subject.group_number}
                              {subject.group_name
                                ? ` · ${subject.group_name}`
                                : ''}
                            </p>
                            {asList(subject.requested_by).length > 0 && (
                              <p>
                                <strong className="text-slate-300">
                                  {t('harmonizer.requirements_source')}
                                </strong>{' '}
                                {subject.requested_by.join(' · ')}
                              </p>
                            )}
                            {subject.advisory_notes && (
                              <p className="rounded-lg border border-indigo-800/50 bg-indigo-950/40 p-2 text-indigo-200">
                                {subject.advisory_notes}
                              </p>
                            )}
                          </div>
                        )}
                      </article>
                    )
                  })}
                  {subjects.length !== 6 && (
                    <p className="text-[11px] text-amber-300">
                      {t('harmonizer.subject_count_warning', { count: subjects.length })}
                    </p>
                  )}
                </div>
              </section>

              <section
                ref={matchesRef}
                className="scroll-mt-16 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"
              >
                <button
                  type="button"
                  aria-expanded={showMatches}
                  onClick={() => setShowMatches((current) => !current)}
                  className="flex min-h-12 w-full items-center justify-between px-3.5 py-3 text-left"
                >
                  <span className="text-xs font-bold text-white">
                    {t('harmonizer.view_program_matches', {
                      count: selectedProgramIds.length,
                    })}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition ${
                      showMatches ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {showMatches && (
                  <div className="space-y-3 border-t border-slate-800 p-3.5">
                    <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('harmonizer.subjects_met', { count: coveredPrograms.length })}
                    </h3>
                    <span className="text-[10px] font-normal text-slate-400">
                      {t('harmonizer.fit_check')}
                    </span>
                  </div>
                  {coveredPrograms.length > 0 ? (
                    coveredPrograms.map((program) => (
                      <ProgramFitCard
                        key={program.program_id}
                        program={program}
                        covered
                      />
                    ))
                  ) : (
                    <p className="rounded-lg bg-slate-950/70 p-2 text-[11px] text-slate-400">
                      {t('harmonizer.no_coverage')}
                    </p>
                  )}
                </div>

                {uncoveredPrograms.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-800 pt-2">
                    <h3 className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('harmonizer.uncovered', { count: uncoveredPrograms.length })}
                    </h3>
                    {uncoveredPrograms.map((program) => (
                      <ProgramFitCard
                        key={program.program_id}
                        program={program}
                        covered={false}
                        onRemove={removeSelectedProgram}
                        removing={isSyncingPrograms}
                      />
                    ))}
                  </div>
                )}
                {unknownPrograms.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-800 pt-2">
                    <h3 className="text-[11px] font-bold text-slate-300">
                      {t('harmonizer.requirements_unknown', {
                        count: unknownPrograms.length,
                      })}
                    </h3>
                    {unknownPrograms.map((program) => (
                      <ProgramFitCard
                        key={program.program_id}
                        program={program}
                        covered={false}
                      />
                    ))}
                  </div>
                )}
                  </div>
                )}
              </section>

              <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                <button
                  type="button"
                  aria-expanded={showNotes}
                  onClick={() => setShowNotes((current) => !current)}
                  className="flex min-h-12 w-full items-center justify-between px-3.5 py-3 text-left"
                >
                  <span className="text-xs font-bold text-white">
                    {t('harmonizer.plan_notes')}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition ${
                      showNotes ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {showNotes && (
                  <div className="space-y-4 border-t border-slate-800 p-3.5">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-xs font-bold text-indigo-300">
                        <Target className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        {t('harmonizer.strategy')}
                      </h3>
                      <p className="mt-2 whitespace-pre-line text-[11px] leading-relaxed text-slate-300">
                        {currentScenario.strategic_summary}
                      </p>
                      <p className="mt-2 flex items-center gap-2 border-t border-slate-800/80 pt-2 text-[10px] text-slate-400">
                        <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                        {t('harmonizer.workload')}
                        <strong className={getWorkloadClass(currentScenario.workload_level)}>
                          {getWorkloadLabel(currentScenario.workload_level, t)}
                        </strong>
                        · {t('harmonizer.hl_count', { count: currentScenario.hl_count })}
                      </p>
                    </div>
                    {asList(harmonizeData.universal_warnings).length > 0 && (
                      <div aria-label={t('harmonizer.universal_warnings')} className="space-y-1.5 rounded-xl border border-amber-800 bg-amber-950/30 p-3">
                        <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('harmonizer.universal_warnings')}
                        </h3>
                        {harmonizeData.universal_warnings.map((warning, index) => (
                          <p key={`${warning}-${index}`} className="text-[11px] leading-relaxed text-amber-100/90">
                            · {warning}
                          </p>
                        ))}
                      </div>
                    )}
                    <SoftEmailCaptureCard
                      scenarios={harmonizeData?.scenarios ?? null}
                      activeScenarioId={currentScenario?.scenario_id ?? null}
                      planningSnapshot={harmonizeData}
                    />
                  </div>
                )}
              </section>

              {applyError && (
                <p role="alert" className="text-xs text-red-300">
                  {applyError}
                </p>
              )}
              <div className="fixed inset-x-0 bottom-[58px] z-30 mx-auto flex max-w-md gap-2 border-t border-slate-800 bg-slate-950/95 p-3 backdrop-blur">
                <button
                  type="button"
                  onClick={saveCurrentScenario}
                  disabled={activeScenarioIsStale || harmonizeQuery.isFetching}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(isCurrentScenarioSaved ? 'harmonizer.saved_plan' : 'harmonizer.save_plan')}
                </button>
                <button
                  type="button"
                  onClick={exportScenario}
                  disabled={activeScenarioIsStale || harmonizeQuery.isFetching}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 active:scale-95"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('harmonizer.export')}
                </button>
              </div>
              <div className="sr-only" aria-live="polite">
                {t('harmonizer.current_scenario', {
                  name: getPlanTitle(currentScenario, t),
                })}
              </div>
              <ScenarioPrintCard
                scenario={currentScenario}
                selectedProgramIds={selectedProgramIds}
                t={t}
                language={i18n.language}
              />
            </>
          )}
        </>
      )}

      {showProgramsDrawer && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowProgramsDrawer(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="selected-programs-title"
            className="max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-700 bg-slate-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="selected-programs-title" className="text-sm font-bold text-white">
                {t('harmonizer.current_programs', {
                  count: selectedProgramIds.length,
                })}
              </h2>
              <button
                type="button"
                onClick={() => setShowProgramsDrawer(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-700"
                aria-label={t('common.close')}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-800 rounded-xl border border-slate-800">
              {selectedProgramIds.map((programId) => (
                <div key={programId} className="flex items-start justify-between gap-3 p-3">
                  <p className="min-w-0 text-xs leading-relaxed text-slate-200">
                    {getProgramDisplayName(
                      programDetails.get(programId) ?? {
                        program_id: programId,
                      },
                      t,
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeSelectedProgram(programId)}
                    disabled={isSyncingPrograms}
                    className="min-h-9 shrink-0 rounded-lg border border-red-900 px-2 text-[10px] font-semibold text-red-200 disabled:opacity-50"
                  >
                    {t('harmonizer.remove')}
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowProgramsDrawer(false)
                setActiveTab('programs')
              }}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-cyan-600 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t('harmonizer.add_program')}
            </button>
          </section>
        </div>
      )}

      {showComparison && comparisonPlan && currentScenario && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-comparison-title"
        >
          <section className="mx-auto flex h-full max-w-md flex-col">
            <div className="flex items-center justify-between">
              <h2 id="plan-comparison-title" className="text-sm font-bold text-white">
                {t('harmonizer.compare_plans')}
              </h2>
              <button
                type="button"
                onClick={() => setShowComparison(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-700"
                aria-label={t('common.close')}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <select
              value={comparisonPlan.plan_id}
              onChange={(event) => setComparisonPlanId(event.target.value)}
              className="mt-3 min-h-11 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs text-white"
              aria-label={t('harmonizer.compare_with')}
            >
              {scenarios
                .filter((scenario) => scenario.plan_id !== currentScenario.plan_id)
                .map((scenario) => (
                  <option key={scenario.plan_id} value={scenario.plan_id}>
                    {getPlanTitle(scenario, t)}
                  </option>
                ))}
            </select>
            <div className="mt-3 grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto pb-4">
              {[currentScenario, comparisonPlan].map((plan) => {
                const met = plan.coverage?.subject_met_count ?? 0
                const notMet = plan.coverage?.subject_not_met_count ?? 0
                const unknown = plan.coverage?.subject_unknown_count ?? 0
                const differences = getCurriculumDifferences(
                  plan,
                  plan.plan_id === currentScenario.plan_id
                    ? comparisonPlan
                    : currentScenario,
                )
                return (
                  <article key={plan.plan_id} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-3">
                    <h3 className="text-xs font-bold text-white">{getPlanTitle(plan, t)}</h3>
                    <p className="text-[11px] text-slate-300">
                      {t('harmonizer.coverage_breakdown', { met, notMet, unknown })}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {t('harmonizer.hl_count', { count: plan.hl_count })}
                    </p>
                    <div className="space-y-1">
                      {differences.length > 0 ? (
                        differences.map((difference) => (
                          <p key={`${difference.code}-${difference.subject}`} className="text-[10px] text-cyan-200">
                            {t(`harmonizer.curriculum_difference.${difference.code}`, difference)}
                          </p>
                        ))
                      ) : (
                        <p className="text-[10px] text-slate-400">
                          {t('harmonizer.curriculum_same')}
                        </p>
                      )}
                    </div>
                    <p className="border-t border-slate-800 pt-2 text-[10px] text-slate-400">
                      {requiresExternalLanguageStudy(plan)
                        ? t('harmonizer.extra_language_task')
                        : t('harmonizer.no_extra_language_task')}
                    </p>
                    {plan.target_ib_score > 0 && (
                      <p className="text-[10px] text-indigo-200">
                        {t('harmonizer.predicted_floor', {
                          score: plan.target_ib_score,
                        })}
                      </p>
                    )}
                  </article>
                )
              })}
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
