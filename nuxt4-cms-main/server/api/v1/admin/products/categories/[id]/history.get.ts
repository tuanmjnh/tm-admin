import { ItemCategory } from '~~/server/models/ItemCategory'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(ItemCategory)
