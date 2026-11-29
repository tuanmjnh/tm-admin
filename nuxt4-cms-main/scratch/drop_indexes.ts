import mongoose from 'mongoose'
import dotenv from 'dotenv'

dotenv.config()

async function fixIndexes() {
  const baseUri = process.env.MONGODB_URI || 'mongodb://localhost:27017'
  const dbName = process.env.MONGODB_NAME || 'sen-tuan'
  const uri = baseUri.includes('?') ? baseUri.replace('?', `/${dbName}?`) : `${baseUri.replace(/\/$/, '')}/${dbName}`
  
  console.log('Connecting to:', uri)
  
  await mongoose.connect(uri)
  const collection = mongoose.connection.collection('items')

  const indexesToDrop = [
    'sku_1',
    'barcode_1',
    'variants.sku_1',
    'variants.barcode_1'
  ]

  for (const index of indexesToDrop) {
    try {
      console.log(`Dropping index: ${index}`)
      await collection.dropIndex(index)
      console.log(`Dropped index: ${index}`)
    } catch (e: any) {
      console.warn(`Could not drop ${index}: ${e.message}`)
    }
  }

  console.log('Done. Restart the server to let Mongoose recreate indexes.')
  await mongoose.disconnect()
}

fixIndexes()
