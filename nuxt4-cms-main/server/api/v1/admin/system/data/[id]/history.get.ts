import { SystemData } from '~~/server/models/SystemData'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(SystemData)
