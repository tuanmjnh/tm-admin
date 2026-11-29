import { ContentCategory } from '~~/server/models/ContentCategory'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(ContentCategory)
