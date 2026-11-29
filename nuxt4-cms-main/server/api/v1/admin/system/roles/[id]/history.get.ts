import { Role } from '~~/server/models/Role'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Role)
