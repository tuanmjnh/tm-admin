import { CustomerSegment } from '~~/server/models/CustomerSegment'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(CustomerSegment)
