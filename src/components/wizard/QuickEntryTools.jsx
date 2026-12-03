import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  GraduationCap,
  LoaderCircle,
  Search,
  Target,
} from 'lucide-react'
import { getPrograms } from '../../api/dictionary.js'
import { getAdmissionScore } from '../../api/admissionScore.js'
import { calculateHarmonizedPlan } from '../../api/harmonizer.js'
import { isProfileNotFoundError } from '../../api/harmonizerData.js'
import { getQuickProgramPlan } from '../../api/quickProgramPlan.js'
import { usePlan } from '../../context/PlanContext.jsx'
import {
  canUseScoreForTargetCalculation,
  cleanDisplayText,
  getScoreMatches,
  normalizeSearchText,
} from '../../api/quickScoreMatch.js'
import AdmissionScore from '../common/AdmissionScore.jsx'

const ibSubjects = [
  { code: 'LANGUAGE_A', levels: ['HL', 'SL'] },
  { code: 'LANGUAGE_B', levels: ['HL', 'SL'] },
  { code: 'LANGUAGE_AB_INITIO', levels: ['SL'] },
  { code: 'MATHEMATICS_AA', levels: ['HL', 'SL'] },
  { code: 'MATHEMATICS_AI', levels: ['HL', 'SL'] },
  { code: 'PHYSICS', levels: ['HL', 'SL'] },
  { code: 'CHEMISTRY', levels: ['HL', 'SL'] },
  { code: 'BIOLOGY', levels: ['HL', 'SL'] },
  { code: 'COMPUTER_SCIENCE', levels: ['HL', 'SL'] },
  { code: 'ESS', levels: ['SL'] },
  { code: 'ECONOMICS', levels: ['HL', 'SL'] },
  { code: 'BUSINESS_MANAGEMENT', levels: ['HL', 'SL'] },
  { code: 'PSYCHOLOGY', levels: ['HL', 'SL'] },
  { code: 'HISTORY', levels: ['HL', 'SL'] },
  { code: 'GEOGRAPHY', levels: ['HL', 'SL'] },
  { code: 'GLOBAL_POLITICS', levels: ['HL', 'SL'] },
  { code: 'DESIGN_TECHNOLOGY', levels: ['HL', 'SL'] },
  { code: 'VISUAL_ARTS', levels: ['HL', 'SL'] },
  { code: 'MUSIC', levels: ['HL', 'SL'] },
  { code: 'THEATRE', levels: ['HL', 'SL'] },
  { code: 'SPORTS_EXERCISE_HEALTH_SCIENCE', levels: ['HL', 'SL'] },
  { code: 'OTHER', levels: ['HL', 'SL'] },
]

const defaultSubjects = [
  { code: 'LANGUAGE_A', level: 'SL', grade: 6 },
  { code: 'LANGUAGE_B', level: 'SL', grade: 6 },
  { code: 'MATHEMATICS_AA', level: 'HL', grade: 6 },
  { code: 'PHYSICS', level: 'HL', grade: 6 },
  { code: 'COMPUTER_SCIENCE', level: 'HL', grade: 6 },
  { code: 'ECONOMICS', level: 'SL', grade: 6 },
]

function getProgramId(program) {
  return program.program_id ?? program.programId ?? program.id
}

function getProgramName(program, language) {
  const names =
    language?.startsWith('zh')
      ? [
          program.program_name_zh,
          program.name_cn,
          program.program_name,
          program.programName,
          program.name_en,
        ]
      : [
          program.name_en,
          program.program_name,
          program.programName,
          program.program_name_zh,
          program.name_cn,
        ]
  return cleanDisplayText(names.find(Boolean) ?? '')
}

function getUniversityName(program, language) {
  return cleanDisplayText(
    (language?.startsWith('zh')
      ? program.university_name_zh ?? program.university_name
      : program.university_name_en ?? program.university_name) ??
    program.universityName ??
    program.university ??
    ''
  )
}

async function loadCatalog() {
  const programs = []
  const pageSize = 100
  let offset = 0
  let total = Number.POSITIVE_INFINITY

  while (offset < total) {
    const response = await getPrograms({ limit: pageSize, offset })
    const page = Array.isArray(response)
      ? response
      : response?.items ?? response?.programs ?? []
    programs.push(...page)
    total = Array.isArray(response)
      ? programs.length
      : response?.total ?? programs.length
    if (page.length < pageSize) break
    offset += page.length
  }

  return programs
}

function QuickScoreLookup({ catalog, loading, error }) {
  const { t, i18n } = useTranslation()
  const [subjects, setSubjects] = useState(defaultSubjects)
  const [bonus, setBonus] = useState(0)
  const [searched, setSearched] = useState(false)
  const [visibleCount, setVisibleCount] = useState(12)
  const total = subjects.reduce((sum, subject) => sum + subject.grade, 0) + bonus
  const matches = useMemo(() => getScoreMatches(catalog, total), [catalog, total])

  function updateSubject(index, field, value) {
    setSearched(false)
    setSubjects((current) =>
      current.map((subject, subjectIndex) =>
        subjectIndex === index
          ? {
              ...subject,
              [field]: field === 'grade' ? Number(value) : value,
              ...(field === 'code' && value === 'LANGUAGE_AB_INITIO'
                ? { level: 'SL' }
                : {}),
              ...(field === 'code' && value === 'ESS' ? { level: 'SL' } : {}),
            }
          : subject,
      ),
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-xl border border-cyan-900/60 bg-cyan-950/20 p-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
            {t('quick_entry.predicted_total')}
          </p>
          <p className="mt-0.5 text-2xl font-black text-white">{total}/45</p>
        </div>
        <label className="text-[10px] text-slate-400">
          {t('quick_entry.core_bonus')}
          <select
            value={bonus}
            onChange={(event) => {
              setBonus(Number(event.target.value))
              setSearched(false)
              setVisibleCount(12)
            }}
            className="ml-2 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
          >
            {[0, 1, 2, 3].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-1.5">
        {subjects.map((subject, index) => (
          <div
            key={index}
            className="grid grid-cols-[1fr_56px_52px] items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/80 p-2"
          >
            <select
              value={subject.code}
              onChange={(event) =>
                updateSubject(index, 'code', event.target.value)
              }
              aria-label={t('quick_entry.subject_name', { index: index + 1 })}
              className="min-w-0 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white"
            >
              {ibSubjects.map((option) => (
                <option
                  key={option.code}
                  value={option.code}
                  disabled={
                    option.code !== subject.code &&
                    option.code !== 'OTHER' &&
                    subjects.some(
                      (selectedSubject, selectedIndex) =>
                        selectedIndex !== index &&
                        selectedSubject.code === option.code,
                    )
                  }
                >
                  {t(`quick_entry.ib_subjects.${option.code}`)}
                </option>
              ))}
            </select>
            <select
              value={subject.level}
              onChange={(event) =>
                updateSubject(index, 'level', event.target.value)
              }
              aria-label={t('quick_entry.subject_level', {
                index: index + 1,
              })}
              className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200"
            >
              <option
                value="HL"
                disabled={
                  !(
                    ibSubjects.find(
                      (option) => option.code === subject.code,
                    )?.levels ?? []
                  ).includes('HL')
                }
              >
                HL
              </option>
              <option
                value="SL"
                disabled={
                  !(
                    ibSubjects.find(
                      (option) => option.code === subject.code,
                    )?.levels ?? []
                  ).includes('SL')
                }
              >
                SL
              </option>
            </select>
            <select
              value={subject.grade}
              onChange={(event) =>
                updateSubject(index, 'grade', event.target.value)
              }
              aria-label={t('quick_entry.subject_grade', {
                index: index + 1,
              })}
              className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200"
            >
              {[1, 2, 3, 4, 5, 6, 7].map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <button
        type="button"
        disabled={loading || Boolean(error)}
        onClick={() => {
          setVisibleCount(12)
          setSearched(true)
        }}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-3 text-xs font-bold text-white transition active:scale-95 disabled:opacity-50"
      >
        {loading ? (
          <LoaderCircle className="h-4 w-4 animate-spin" />
        ) : (
          <Search className="h-4 w-4" />
        )}
        {t('quick_entry.find_schools')}
      </button>

      {error && (
        <p role="alert" className="text-xs text-red-300">
          {t('quick_entry.catalog_failed')}
        </p>
      )}
      {searched && (
        <div className="space-y-2">
          <p className="text-[11px] leading-relaxed text-slate-400">
            {t('quick_entry.score_result_note')}
          </p>
          {matches.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs text-slate-400">
              {t('quick_entry.no_score_matches')}
            </p>
          ) : (
            matches.slice(0, visibleCount).map(({ program, gap }) => (
              <article
                key={getProgramId(program)}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      {getUniversityName(program, i18n.language)}
                    </h4>
                    <p className="mt-1 text-[11px] text-indigo-300">
                      {getProgramName(program, i18n.language)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      gap >= 0
                        ? 'bg-emerald-950 text-emerald-300'
                        : 'bg-amber-950 text-amber-300'
                    }`}
                  >
                    {gap >= 0
                      ? t('quick_entry.score_fit')
                      : t('quick_entry.score_reach')}
                  </span>
                </div>
                <div className="mt-2 rounded-lg bg-slate-900 p-2 text-[10px]">
                  <AdmissionScore {...getAdmissionScore(program)} />
                </div>
              </article>
            ))
          )}
          {matches.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((current) => current + 12)}
              className="w-full rounded-xl border border-slate-700 py-2.5 text-xs font-semibold text-cyan-300 transition hover:bg-slate-800"
            >
              {t('quick_entry.show_more_matches', {
                remaining: matches.length - visibleCount,
              })}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function TargetProgramLookup({
  catalog,
  loading,
  error,
  profileId,
  answers,
  onProfileNotFound,
}) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [selectedProgram, setSelectedProgram] = useState(null)
  const options = useMemo(() => {
    const query = normalizeSearchText(search)
    if (!query) return []
    return catalog
      .filter((program) => {
        const aliases = [
          program.university_name,
          program.university_name_zh,
          program.university_name_en,
          program.universityName,
          program.university,
          program.program_name,
          program.program_name_zh,
          program.programName,
          program.name_cn,
          program.name_en,
        ]
        return normalizeSearchText(aliases.filter(Boolean).join(' ')).includes(
          query,
        )
      })
      .slice(0, 20)
  }, [catalog, search])
  const requirementMutation = useMutation({
    mutationFn: async (program) => {
      const explicitAnswers = {
        ...answers,
        primaryLanguageConfirmed: true,
        secondaryLanguageConfirmed: true,
      }
      try {
        return await calculateHarmonizedPlan(
          [getProgramId(program)],
          profileId ? { profileId } : { answers: explicitAnswers },
        )
      } catch (error) {
        if (profileId && isProfileNotFoundError(error)) {
          onProfileNotFound(profileId)
          return calculateHarmonizedPlan([getProgramId(program)], {
            answers: explicitAnswers,
          })
        }
        throw error
      }
    },
  })

  function selectProgram(program) {
    setSelectedProgram(program)
    setSearch(
      `${getUniversityName(program, i18n.language)} · ${getProgramName(
        program,
        i18n.language,
      )}`,
    )
    requirementMutation.mutate(program)
  }

  const {
    matrix,
    requirements,
    alternativeRequirements,
    conflicts,
  } = getQuickProgramPlan(requirementMutation.data)
  const isMissingBackendScore =
    requirementMutation.error?.response?.data?.error?.code ===
    'admission_data_missing'
  const hasUsableReferenceScore =
    selectedProgram && canUseScoreForTargetCalculation(selectedProgram)

  return (
    <div className="space-y-3">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
        <span className="sr-only">{t('quick_entry.target_search')}</span>
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setSelectedProgram(null)
            requirementMutation.reset()
          }}
          disabled={loading}
          placeholder={t('quick_entry.target_search')}
          className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
        />
      </label>

      {!selectedProgram && options.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          {options.map((program) => (
            <button
              key={getProgramId(program)}
              type="button"
              onClick={() => selectProgram(program)}
              className="block w-full border-b border-slate-800 px-3 py-2.5 text-left last:border-b-0 hover:bg-slate-900"
            >
              <span className="block text-xs font-semibold text-white">
                {getProgramName(program, i18n.language)}
              </span>
              <span className="mt-0.5 block text-[10px] text-slate-400">
                {getUniversityName(program, i18n.language)}
              </span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-300">
          {t('quick_entry.catalog_failed')}
        </p>
      )}
      {requirementMutation.isPending && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4 text-xs text-slate-400">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          {t('quick_entry.loading_requirements')}
        </div>
      )}
      {requirementMutation.isError &&
        isMissingBackendScore &&
        hasUsableReferenceScore && (
          <p
            role="alert"
            className="rounded-xl border border-amber-800 bg-amber-950/30 p-3 text-xs text-amber-200"
          >
            {t('quick_entry.reference_score_backend_gap')}
          </p>
        )}
      {requirementMutation.isError &&
        !(isMissingBackendScore && hasUsableReferenceScore) && (
          <p
            role="alert"
            className="rounded-xl border border-red-900 bg-red-950/30 p-3 text-xs text-red-200"
          >
            {requirementMutation.error?.response?.data?.error?.message ??
              requirementMutation.error?.message ??
              t('quick_entry.requirements_failed')}
          </p>
        )}
      {selectedProgram &&
        requirementMutation.isError &&
        isMissingBackendScore &&
        hasUsableReferenceScore && (
          <div className="space-y-2 rounded-xl border border-indigo-800/60 bg-indigo-950/20 p-3">
            <div>
              <p className="text-xs font-bold text-white">
                {getProgramName(selectedProgram, i18n.language)}
              </p>
              <p className="mt-0.5 text-[11px] text-indigo-300">
                {getUniversityName(selectedProgram, i18n.language)}
              </p>
            </div>
            <AdmissionScore {...getAdmissionScore(selectedProgram)} />
            <p className="text-[10px] leading-relaxed text-slate-400">
              {t('quick_entry.reference_score_note')}
            </p>
          </div>
        )}
      {selectedProgram && requirementMutation.isSuccess && (
        <div className="space-y-3 rounded-xl border border-indigo-800/60 bg-indigo-950/20 p-3">
          <div>
            <p className="text-xs font-bold text-white">
              {getProgramName(selectedProgram, i18n.language)}
            </p>
            <p className="mt-0.5 text-[11px] text-indigo-300">
              {getUniversityName(selectedProgram, i18n.language)}
            </p>
          </div>
          <AdmissionScore {...getAdmissionScore(selectedProgram)} />
          <div>
            <h4 className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
              <BookOpenCheck className="h-3.5 w-3.5 text-cyan-400" />
              {t('quick_entry.required_courses')}
            </h4>
            {requirements.length > 0 ? (
              <div className="mt-2 space-y-1.5">
                {requirements.map((subject) => (
                  <div
                    key={`${subject.subject_code}-${subject.level}`}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-2"
                  >
                    <div>
                      <p className="text-[11px] font-semibold text-white">
                        {subject.subject_name ?? subject.subject_code}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {subject.level ?? subject.subject_level}
                      </p>
                    </div>
                    <span className="rounded-md bg-cyan-950 px-2 py-1 text-xs font-bold text-cyan-300">
                      {t('quick_entry.target_grade', {
                        grade: subject.target_grade ?? '—',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-slate-400">
                {t('quick_entry.no_required_courses')}
              </p>
            )}
            {alternativeRequirements.length > 0 && (
              <p className="mt-2 text-[10px] leading-relaxed text-amber-200">
                {t('quick_entry.same_group_alternatives', {
                  subjects: alternativeRequirements
                    .map((subject) => subject.subject_name ?? subject.subject_code)
                    .join(' / '),
                })}
              </p>
            )}
          </div>
          <div>
            <h4 className="text-[11px] font-bold text-slate-200">
              {t('quick_entry.six_subject_plan')}
            </h4>
            {matrix.length > 0 ? (
              <div className="mt-2 space-y-1.5">
                {matrix
                  .slice()
                  .sort(
                    (left, right) =>
                      (left.group_number ?? 99) - (right.group_number ?? 99),
                  )
                  .map((subject) => (
                    <div
                      key={`${subject.group_number}-${subject.subject_code}`}
                      className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
                          {t('quick_entry.ib_group', {
                            group: subject.group_number,
                            name: subject.group_name ?? '',
                          })}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold text-white">
                          {subject.subject_name ?? subject.subject_code}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {subject.level ?? t('quick_entry.level_unavailable')}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-cyan-950 px-2 py-1 text-xs font-bold text-cyan-300">
                        {t('quick_entry.target_grade', {
                          grade: subject.target_grade ?? '—',
                        })}
                      </span>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-slate-400">
                {t('quick_entry.no_six_subject_plan')}
              </p>
            )}
          </div>
          {conflicts.some((conflict) => conflict?.severity === 'CRITICAL') && (
            <div className="rounded-lg border border-amber-800 bg-amber-950/30 p-2.5 text-[10px] leading-relaxed text-amber-100">
              <p className="font-bold">{t('quick_entry.plan_warning')}</p>
              {conflicts
                .filter((conflict) => conflict?.severity === 'CRITICAL')
                .map((conflict) => (
                  <p key={conflict.rule_code} className="mt-1">
                    {conflict.title}
                  </p>
                ))}
            </div>
          )}
          <p className="text-[10px] leading-relaxed text-slate-500">
            {t('quick_entry.requirement_note')}
          </p>
        </div>
      )}
      {search.trim() && !selectedProgram && options.length === 0 && !loading && (
        <p className="text-xs text-slate-500">{t('quick_entry.no_target_matches')}</p>
      )}
    </div>
  )
}

export default function QuickEntryTools({
  profileId,
  answers,
  onStartDiagnosis,
}) {
  const { t } = useTranslation()
  const { clearExpiredProfile, isLoadingSavedPrograms } = usePlan()
  const [mode, setMode] = useState(null)
  const catalogQuery = useQuery({
    queryKey: ['quick-entry-catalog'],
    queryFn: loadCatalog,
    enabled: mode !== null,
    retry: false,
  })
  const catalog = catalogQuery.data ?? []

  return (
    <section className="space-y-3" aria-labelledby="quick-entry-heading">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          {t('quick_entry.section')}
        </p>
        <h2 id="quick-entry-heading" className="mt-1 text-lg font-bold text-white">
          {t('quick_entry.title')}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          {t('quick_entry.subtitle')}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          aria-pressed={mode === 'score'}
          onClick={() => setMode(mode === 'score' ? null : 'score')}
          className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
            mode === 'score'
              ? 'border-cyan-500 bg-cyan-950/30'
              : 'border-slate-800 bg-slate-900 hover:border-slate-700'
          }`}
        >
          <GraduationCap className="h-5 w-5 shrink-0 text-cyan-300" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white">
              {t('quick_entry.by_score')}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {t('quick_entry.by_score_desc')}
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-500" />
        </button>
        <button
          type="button"
          aria-pressed={mode === 'target'}
          onClick={() => setMode(mode === 'target' ? null : 'target')}
          className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
            mode === 'target'
              ? 'border-indigo-500 bg-indigo-950/30'
              : 'border-slate-800 bg-slate-900 hover:border-slate-700'
          }`}
        >
          <Target className="h-5 w-5 shrink-0 text-indigo-300" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white">
              {t('quick_entry.by_target')}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {t('quick_entry.by_target_desc')}
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-500" />
        </button>
        <button
          type="button"
          onClick={onStartDiagnosis}
          className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 p-3 text-left transition hover:border-slate-700"
        >
          <Check className="h-5 w-5 shrink-0 text-emerald-300" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white">
              {t('quick_entry.full_diagnosis')}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {t('quick_entry.full_diagnosis_desc')}
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-500" />
        </button>
      </div>

      {mode === 'score' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3">
          <QuickScoreLookup
            catalog={catalog}
            loading={catalogQuery.isPending}
            error={catalogQuery.isError}
          />
        </div>
      )}
      {mode === 'target' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3">
          <TargetProgramLookup
            catalog={catalog}
            loading={catalogQuery.isPending || isLoadingSavedPrograms}
            error={catalogQuery.isError}
            profileId={profileId}
            answers={answers}
            onProfileNotFound={clearExpiredProfile}
          />
        </div>
      )}
    </section>
  )
}
