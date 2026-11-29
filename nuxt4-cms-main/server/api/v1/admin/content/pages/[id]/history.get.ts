import { Content } from '~~/server/models/Content'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Content)
