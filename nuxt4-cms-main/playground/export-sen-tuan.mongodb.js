import { MongoClient } from 'mongodb'
import { EJSON } from 'bson'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Cấu hình kết nối
const MONGO_URI = 'mongodb://localhost:27017'
const DATABASE_NAME = 'sen-tuan'
// const OUTPUT_DIR = path.join(__dirname, 'export-sen-tuan')
const OUTPUT_DIR = 'D:\\Applications\\DB\\sen-tuan'
const OVERWRITE_ALL = true // Tùy chọn xóa sạch thư mục cũ trước khi export (mặc định false)

async function exportDatabase() {
  const client = new MongoClient(MONGO_URI)

  try {
    console.log(`🚀 Đang kết nối tới MongoDB: ${MONGO_URI}...`)
    await client.connect()
    console.log('✅ Đã kết nối thành công!')

    const db = client.db(DATABASE_NAME)
    const collections = await db.listCollections().toArray()

    if (OVERWRITE_ALL && fs.existsSync(OUTPUT_DIR)) {
      console.log(`🗑️ Đang xóa thư mục cũ tại: ${OUTPUT_DIR}...`)
      fs.rmSync(OUTPUT_DIR, { recursive: true, force: true })
    }

    if (!fs.existsSync(OUTPUT_DIR)) {
      fs.mkdirSync(OUTPUT_DIR, { recursive: true })
    }

    console.log(`📦 Tìm thấy ${collections.length} bảng (collections). Bắt đầu xuất dữ liệu...`)

    for (const collectionInfo of collections) {
      const collectionName = collectionInfo.name
      console.log(`- Đang xuất bảng: ${collectionName}...`)

      const data = await db.collection(collectionName).find({}).toArray()

      const filePath = path.join(OUTPUT_DIR, `${collectionName}.json`)
      fs.writeFileSync(filePath, EJSON.stringify(data, null, 2), 'utf-8')

      console.log(`  ✅ Đã lưu ${data.length} bản ghi vào ${collectionName}.json`)
    }

    console.log('\n✨ Hoàn tất! Tất cả dữ liệu đã được xuất ra thư mục:', OUTPUT_DIR)
  } catch (error) {
    console.error('❌ Có lỗi xảy ra:', error)
  } finally {
    await client.close()
  }
}

exportDatabase()
