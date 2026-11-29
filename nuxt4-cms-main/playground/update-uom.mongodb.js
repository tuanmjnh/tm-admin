/* global use, db */
// MongoDB Playground - Update UOM for all items
// This script updates the 'uom' field for all documents in the 'items' collection.

// Select the database to use.
use('sen-tuan')

// 1. Update all items to a default UOM (e.g., 'pcs', 'Cái', 'Unit')
const defaultUom = 'piece'

console.log(`Checking items...`)
const totalItems = db.getCollection('items').countDocuments()
const missingUom = db.getCollection('items').countDocuments({ uom: { $exists: false } })

console.log(`Total items: ${totalItems}`)
console.log(`Items missing UOM: ${missingUom}`)

console.log(`Updating all items to default uom: "${defaultUom}"...`)

const result = db.getCollection('items').updateMany(
  {}, // Match all documents. Use { uom: { $exists: false } } to only update missing ones.
  {
    $set: {
      uom: defaultUom,
      updatedAt: Date.now()
    }
  }
)

console.log(`Matched ${result.matchedCount} documents and modified ${result.modifiedCount} documents.`)

// 2. Optional: If you want to update specific items based on their SKU or Category
// db.getCollection('items').updateMany(
//   { sku: { $regex: /^TSHIRT/ } },
//   { $set: { uom: 'Áo' } }
// );

// 3. Verify the changes
db.getCollection('items').find({}, { title: 1, uom: 1, sku: 1 }).limit(10)
