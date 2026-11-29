import { Company } from '~~/server/models/Company'

export default defineEventHandler(async (event) => {
  try {
    const company = await Company.findOne().select('-history -__v').lean()
    return { success: true, data: company || {} }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
