import { Supplier } from '~~/server/models/Supplier'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Supplier)
