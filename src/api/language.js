function getLanguageValue(language, customLanguage, fallback) {
  if (language === 'Other') return customLanguage?.trim() || fallback
  return language || fallback
}

function getProvidedLanguageValue(language, customLanguage) {
  if (language === 'Other') return customLanguage?.trim() || ''
  return typeof language === 'string' ? language.trim() : ''
}

export function getLanguagePayload(answers = {}) {
  const payload = {
    primary_language: getLanguageValue(
      answers.primaryLanguage ?? answers.primary_language,
      answers.primaryLanguageCustom,
      '',
    ),
  }
  const secondaryLanguage = getProvidedLanguageValue(
    answers.secondaryLanguage ?? answers.secondary_language,
    answers.secondaryLanguageCustom,
  )
  if (secondaryLanguage) payload.secondary_language = secondaryLanguage
  return payload
}

export function getExplicitLanguagePayload(answers = {}) {
  const primaryLanguage = getProvidedLanguageValue(
    answers.primaryLanguage ?? answers.primary_language,
    answers.primaryLanguageCustom,
  )
  const secondaryLanguage = getProvidedLanguageValue(
    answers.secondaryLanguage ?? answers.secondary_language,
    answers.secondaryLanguageCustom,
  )

  if (!primaryLanguage || answers.primaryLanguageConfirmed === false) {
    return null
  }

  return {
    primary_language: primaryLanguage,
    ...(secondaryLanguage ? { secondary_language: secondaryLanguage } : {}),
    ...(answers.primaryLangLevel || answers.primary_lang_level
      ? {
          primary_lang_level:
            answers.primaryLangLevel ?? answers.primary_lang_level,
        }
      : {}),
    ...(answers.secondaryLangLevel || answers.secondary_lang_level
      ? {
          secondary_lang_level:
            answers.secondaryLangLevel ?? answers.secondary_lang_level,
        }
      : {}),
  }
}
