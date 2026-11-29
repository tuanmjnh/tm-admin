import { MenuItem } from '~~/server/models/MenuItem'
import { historyService } from '~~/server/services/history.service'

export default historyService.createHistoryHandler(MenuItem, 'itemId')
