import { StaffProfile } from '~~/server/models/StaffProfile'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(StaffProfile)
