import { Company } from '~~/server/models/Company'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Company)
