import { useTranslation } from 'react-i18next'

const basisStyles = {
  OFFICIAL_MINIMUM: 'border-emerald-800 bg-emerald-950/60 text-emerald-300',
  OFFICIAL_INDICATIVE: 'border-blue-800 bg-blue-950/60 text-blue-300',
  ESTIMATED: 'border-amber-800 bg-amber-950/60 text-amber-300',
  NOT_PUBLISHED: 'border-slate-700 bg-slate-800/70 text-slate-300',
  UNVERIFIED: 'border-orange-800 bg-orange-950/60 text-orange-300',
}

export default function AdmissionScore({
  score,
  basis,
  sourceUrl,
  entryYear,
  scale,
  verifiedAt,
}) {
  const { t } = useTranslation()
  const scoreIsPublished = basis !== 'NOT_PUBLISHED' && score !== null
  const badgeLabel = basis
    ? t(`admission_score.basis.${basis}`)
    : scoreIsPublished
      ? t('admission_score.unverified_label')
      : null
  const scoreValue =
    scoreIsPublished && scale !== null ? `${score}/${scale}` : score

  return (
    <div className="space-y-1.5">
      {badgeLabel && (
        <span
          className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
            basisStyles[basis] ??
            'border-orange-800 bg-orange-950/60 text-orange-300'
          }`}
        >
          {badgeLabel}
        </span>
      )}
      <p className="font-semibold text-slate-200">
        {basis === 'NOT_PUBLISHED'
          ? t('admission_score.not_published')
          : scoreIsPublished
            ? t(
                basis
                  ? `admission_score.name.${basis}`
                  : 'admission_score.unverified_name',
                { score: scoreValue },
              )
            : t(
                basis
                  ? 'admission_score.missing_score'
                  : 'admission_score.no_data',
              )}
      </p>
      {basis && (
        <p className="text-slate-400">
          {t(`admission_score.explanation.${basis}`)}
        </p>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-500">
        {entryYear !== null && (
          <span>
            {t('admission_score.entry_year', { year: entryYear })}
          </span>
        )}
        {scale !== null && (
          <span>{t('admission_score.scale', { scale })}</span>
        )}
        {verifiedAt && (
          <span>{t('admission_score.verified_at', { date: verifiedAt })}</span>
        )}
        {sourceUrl && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 underline underline-offset-2"
          >
            {t('admission_score.source')}
          </a>
        )}
      </div>
    </div>
  )
}
