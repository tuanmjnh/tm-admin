/* global use, db */
// MongoDB Playground
// To disable this template go to Settings | MongoDB | Use Default Template For Playground.
// Make sure you are connected to enable completions and to be able to run a playground.
// Use Ctrl+Space inside a snippet or a string literal to trigger completions.
// The result of the last command run in a playground is shown on the results panel.
// By default the first 20 documents will be returned with a cursor.
// Use 'console.log()' to print to the debug output.
// For more documentation on playgrounds please refer to
// https://www.mongodb.com/docs/mongodb-vscode/playgrounds/

// Select the database to use.
use('sen-tuan')

// update history
// db.getCollection('content_categories').find().projection({ history: 1 })
// db.getCollection('content_categories').updateMany({}, { $set: { history: [] } })
// db.getCollection('item_categories').updateMany({}, { $set: { history: [] } })
// db.getCollection('items').updateMany({}, { $set: { history: [] } })
// db.getCollection('menus').updateMany({}, { $set: { history: [] } })
// db.getCollection('menu_items').updateMany({}, { $set: { history: [] } })

// 69c0fa6a041acbc0ed36f0d2
// 69c0fa6a041acbc0ed36f0f4
// 69c0fa6a041acbc0ed36f0f3
// const categoryIds = ['69c0fa6a041acbc0ed36f0f3']
// db.getCollection('items').find({ categories: { $in: categoryIds.map(id => new ObjectId(id)) } })
// const categoryIds = ['69c0fa6a041acbc0ed36f0d2', '69c0fa6a041acbc0ed36f0f4', '69c0fa6a041acbc0ed36f0f3']
// db.getCollection('items').updateMany(
//   { categories: { $in: ['69c0fa6a041acbc0ed36f0f3'].map(id => new ObjectId(id)) } },
//   { $set: { categories: categoryIds.map(id => new ObjectId(id)) } }
// )
db.getCollection('item_categories').deleteMany({ isDeleted: true })
db.getCollection('item_categories').find({ isDeleted: true })

// // Insert a few documents into the sales collection.
// db.getCollection('sales').insertMany([
//   { 'item': 'abc', 'price': 10, 'quantity': 2, 'date': new Date('2014-03-01T08:00:00Z') },
//   { 'item': 'jkl', 'price': 20, 'quantity': 1, 'date': new Date('2014-03-01T09:00:00Z') },
//   { 'item': 'xyz', 'price': 5, 'quantity': 10, 'date': new Date('2014-03-15T09:00:00Z') },
//   { 'item': 'xyz', 'price': 5, 'quantity': 20, 'date': new Date('2014-04-04T11:21:39.736Z') },
//   { 'item': 'abc', 'price': 10, 'quantity': 10, 'date': new Date('2014-04-04T21:23:13.331Z') },
//   { 'item': 'def', 'price': 7.5, 'quantity': 5, 'date': new Date('2015-06-04T05:08:13Z') },
//   { 'item': 'def', 'price': 7.5, 'quantity': 10, 'date': new Date('2015-09-10T08:43:00Z') },
//   { 'item': 'abc', 'price': 10, 'quantity': 5, 'date': new Date('2016-02-06T20:20:13Z') }
// ])

// // Run a find command to view items sold on April 4th, 2014.
// const salesOnApril4th = db.getCollection('sales').find({
//   date: { $gte: new Date('2014-04-04'), $lt: new Date('2014-04-05') }
// }).count()

// // Print a message to the output window.
// console.log(`${salesOnApril4th} sales occurred in 2014.`)

// // Here we run an aggregation and open a cursor to the results.
// // Use '.toArray()' to exhaust the cursor to return the whole result set.
// // You can use '.hasNext()/.next()' to iterate through the cursor page by page.
// db.getCollection('sales').aggregate([
//   // Find all of the sales that occurred in 2014.
//   { $match: { date: { $gte: new Date('2014-01-01'), $lt: new Date('2015-01-01') } } },
//   // Group the total sales for each product.
//   { $group: { _id: '$item', totalSaleAmount: { $sum: { $multiply: ['$price', '$quantity'] } } } }
// ])
