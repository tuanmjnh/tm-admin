import { configService } from '~~/server/services/config.service'

export const validateLocalizedInput = async (input: Record<string, any> | undefined) => {
  if (!input) return // Optional field

  const config = configService.get('i18n_config')

  if (!config || !config.locales) {
    // If config is missing, maybe allow all or default?
    // Fallback to allowing at least 'en' and 'vi' or just log warning.
    // Ideally we should throw if strict system requirement.
    // For now, let's assume if config missing, we skip validation or fallback to [vi, en]
    return
  }

  const allowedLangs = config.locales
    .filter((l: any) => l.enabled)
    .map((l: any) => l.code)

  const keys = Object.keys(input)

  // Clean up keys not in allowed (optional, or throw error)
  // Requirement says: "Throws an error if a forbidden language is trying to be saved."

  for (const key of keys) {
    if (!allowedLangs.includes(key)) {
      throw createError({
        statusCode: 400,
        message: `Language '${key}' is not enabled in System Config.`
      })
    }
  }
}
