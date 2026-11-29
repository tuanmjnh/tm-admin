import { Menu } from '~~/server/models/Menu'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(Menu)
