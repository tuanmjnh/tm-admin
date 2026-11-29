import { Attribute } from '~~/server/models/Attribute'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Attribute)
