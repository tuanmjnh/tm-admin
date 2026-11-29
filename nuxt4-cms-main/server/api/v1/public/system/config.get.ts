import { configService } from '~~/server/services/config.service'

export default defineEventHandler(async (event) => {
  // Return all public configs
  const allConfigs = configService.getAll()
  const publicKeys = Object.keys(configService.getDefaults().public)

  const publicConfigs = Object.keys(allConfigs).reduce((acc: any, key) => {
    if (publicKeys.includes(key)) {
      acc[key] = allConfigs[key]
    }
    return acc
  }, {})

  return publicConfigs
})
