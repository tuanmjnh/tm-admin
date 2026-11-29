/* global use, db */
// Check meta field format in system_datas collection

use('sen-tuan')

console.log('Checking meta field format in system_datas...')

const sample = db.getCollection('system_datas').findOne({}, { meta: 1, type: 1, code: 1 })
if (sample) {
  console.log('Sample document:')
  printjson(sample)
  console.log('Meta type:', typeof sample.meta)
  console.log('Meta value:', sample.meta)
} else {
  console.log('No documents found in system_datas')
}

// Check all documents with meta
const withMeta = db.getCollection('system_datas').find({ meta: { $exists: true, $ne: null } }, { meta: 1, type: 1, code: 1 }).limit(5).toArray()
console.log(`\nDocuments with meta (${withMeta.length}):`)
withMeta.forEach((doc, i) => {
  console.log(`${i + 1}. ${doc.type}/${doc.code}:`, typeof doc.meta, doc.meta)
})
