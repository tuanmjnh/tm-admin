import { Keywords } from '~~/server/models/Keywords'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Keywords)
