import { historyService } from '~~/server/services/history.service'
import { Quotation } from '~~/server/models/Quotation'

export default historyService.createHistoryHandler(Quotation)
