/* global use, db */
// MongoDB Playground - Reset all item and variant quantities to 0

use('sen-tuan')

console.log('1. Resetting main item stock and reserved to 0...')
const itemResult = db.getCollection('items').updateMany(
  {},
  {
    $set: {
      stock: 0,
      reserved: 0,
      updatedAt: Date.now()
    }
  }
)
console.log(`Main item update: matched=${itemResult.matchedCount}, modified=${itemResult.modifiedCount}`)

console.log('2. Resetting all variant stock and reserved to 0...')
const variantResult = db.getCollection('items').updateMany(
  { 'variants.0': { $exists: true } },
  {
    $set: {
      'variants.$[].stock': 0,
      'variants.$[].reserved': 0
    }
  }
)
console.log(`Variant update: matched=${variantResult.matchedCount}, modified=${variantResult.modifiedCount}`)

console.log('3. Verify sample items and variants...')
const sampleItems = db.getCollection('items')
  .find({}, { title: 1, sku: 1, stock: 1, reserved: 1, variants: 1 })
  .limit(10)
  .toArray()

// Ensure the playground outputs the result as JSON rather than undefined
sampleItems
