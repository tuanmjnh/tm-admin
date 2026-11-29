export default defineEventHandler(async (event) => {
  if (process.env.BUILD === 'true' || import.meta.prerender || process.env.PRERENDER === 'true') return
  await connectMongoDB()
})
