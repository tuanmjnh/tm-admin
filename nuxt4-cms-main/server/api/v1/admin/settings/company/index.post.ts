import { Company } from '~~/server/models/Company'
import { keywordService } from '~~/server/services/keywords.service'
import { createCompanySchema } from '~~/shared/schemas/company'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const validated = createCompanySchema((k: string) => k).partial().parse(body)
    const user = event.context.user
    if (body.seo?.keywords) await keywordService.syncKeywords(body.seo.keywords, 'share')

    let company = await Company.findOne()
    const before = company ? company.toObject() : null

    if (company) {
      Object.assign(company, validated)
      await company.save()
    } else {
      company = await Company.create({
        ...validated
      })
    }

    // Log history
    await historyService.logChange({
      model: Company,
      docId: company._id,
      actor: user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: before,
      after: company.toObject(),
      action: before ? 'update' : 'create'
    })

    return { success: true, data: company, message: 'Company info updated successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
