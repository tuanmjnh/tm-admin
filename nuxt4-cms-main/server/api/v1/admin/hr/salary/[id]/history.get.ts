import { SalaryConfig } from '~~/server/models/SalaryConfig'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(SalaryConfig)
