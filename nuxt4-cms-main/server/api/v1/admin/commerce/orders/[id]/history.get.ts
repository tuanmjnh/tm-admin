import { Order } from '~~/server/models/Order'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Order)
