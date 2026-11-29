import { Connect } from '~~/server/models/Connect'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Connect)
