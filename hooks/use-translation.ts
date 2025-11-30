import { useLanguage } from "@/contexts/language-context"
import { t } from "@/lib/translations"

export function useTranslation() {
  const { language } = useLanguage()

  return {
    t: (key: string, params?: Record<string, string | number>) => t(language, key, params),
    language,
  }
}

