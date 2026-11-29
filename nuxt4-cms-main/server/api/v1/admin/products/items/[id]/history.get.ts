import { Item } from '~~/server/models/Item'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Item)
