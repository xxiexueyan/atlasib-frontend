function getProvidedLanguageValue(language, customLanguage) {
  if (language === 'Other') return customLanguage?.trim() || ''
  return typeof language === 'string' ? language.trim() : ''
}

export function getLanguagePayload(answers = {}) {
  const primaryLanguage = getProvidedLanguageValue(
    answers.primaryLanguage ?? answers.primary_language,
    answers.primaryLanguageCustom,
  )
  const payload = { primary_language: primaryLanguage }
  const secondaryLanguage = getProvidedLanguageValue(
    answers.secondaryLanguage ?? answers.secondary_language,
    answers.secondaryLanguageCustom,
  )
  if (
    secondaryLanguage &&
    secondaryLanguage.toLocaleLowerCase() !==
      primaryLanguage.toLocaleLowerCase()
  ) {
    payload.secondary_language = secondaryLanguage
  } else {
    payload.secondary_language = null
  }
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
    ...(secondaryLanguage &&
    secondaryLanguage.toLocaleLowerCase() !==
      primaryLanguage.toLocaleLowerCase()
      ? { secondary_language: secondaryLanguage }
      : {}),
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
