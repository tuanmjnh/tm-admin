import { User } from '~~/server/models/User'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(User)
