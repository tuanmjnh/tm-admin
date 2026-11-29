import { SystemConfig } from '~~/server/models/SystemConfig'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(SystemConfig)
