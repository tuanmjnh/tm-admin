import { SystemRoute } from '~~/server/models/SystemRoute'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(SystemRoute)
