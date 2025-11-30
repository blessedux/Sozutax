import enTranslations from "./en.json"
import esTranslations from "./es.json"

export type Language = "en" | "es"

export type TranslationKey = 
  | keyof typeof enTranslations.common
  | `auth.${keyof typeof enTranslations.auth}`
  | `dashboard.${keyof typeof enTranslations.dashboard}`
  | `settings.${keyof typeof enTranslations.settings}`
  | `invoice.${keyof typeof enTranslations.invoice}`
  | `errors.${keyof typeof enTranslations.errors}`
  | `taxAdvisor.${keyof typeof enTranslations.taxAdvisor}`

const translations = {
  en: enTranslations,
  es: esTranslations,
}

export function getTranslation(lang: Language, key: string): string {
  const keys = key.split(".")
  let value: any = translations[lang]

  for (const k of keys) {
    value = value?.[k]
    if (value === undefined) {
      // Fallback to English if translation is missing
      value = translations.en
      for (const k2 of keys) {
        value = value?.[k2]
      }
      break
    }
  }

  return typeof value === "string" ? value : key
}

export function t(lang: Language, key: string, params?: Record<string, string | number>): string {
  let translation = getTranslation(lang, key)
  
  // Replace parameters like ${amount} with actual values
  if (params) {
    Object.entries(params).forEach(([paramKey, paramValue]) => {
      translation = translation.replace(new RegExp(`\\$\\{${paramKey}\\}`, "g"), String(paramValue))
    })
  }
  
  return translation
}

