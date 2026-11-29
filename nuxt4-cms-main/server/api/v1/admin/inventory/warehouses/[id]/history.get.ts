import { Warehouse } from '~~/server/models/Warehouse'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Warehouse)
