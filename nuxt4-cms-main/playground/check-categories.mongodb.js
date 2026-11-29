/*
  BƯỚC 1: XÁC MINH ID VÀ CẤU TRÚC DANH MỤC
  Vì tìm theo tên thất bại, chúng ta sẽ tìm trực tiếp theo ID mà bạn đã dùng trong query trước đó.
*/

// 1. Danh sách ID bạn đã sử dụng
const idToCheck = "69c0fa6a041acbc0ed36f0d2";

// 2. Kiểm tra trong cả 2 collection (để chắc chắn)
const itemCat = db.getCollection('item_categories').findOne({ _id: ObjectId(idToCheck) });
const contentCat = db.getCollection('content_categories').findOne({ _id: ObjectId(idToCheck) });

if (!itemCat && !contentCat) {
  ({
    error: "Không tìm thấy category với ID này trong cả item_categories và content_categories.",
    id_searched: idToCheck,
    hint: "Hãy copy 1 ID bất kỳ từ danh sách sản phẩm của bạn vào đây để tôi kiểm tra format."
  })
} else {
  const cat = itemCat || contentCat;
  const colName = itemCat ? 'item_categories' : 'content_categories';

  // 3. Tìm các danh mục con (pid = id của danh mục cha)
  const children = db.getCollection(colName).find({ pid: cat._id }).toArray();
  const childIds = children.map(c => c._id);

  // 4. Đếm số lượng sản phẩm
  const countParent = db.getCollection('items').countDocuments({ categories: cat._id });
  const countChildrenTotal = db.getCollection('items').countDocuments({ categories: { $in: childIds } });

  // 5. Tìm sản phẩm chỉ có Cha, không có bất kỳ Con nào trong danh sách trên
  const loneItems = db.getCollection('items').find({
    $and: [
      { categories: cat._id },
      { categories: { $nin: childIds } }
    ]
  }).toArray();

  ({
    found_in_collection: colName,
    category_info: {
      id: cat._id,
      name: cat.title?.vi || cat.name || "N/A",
      children_count: children.length
    },
    counts: {
      total_in_parent: countParent,
      total_in_any_child: countChildrenTotal,
      discrepancy: countParent - countChildrenTotal
    },
    lone_items_list: loneItems.map(p => ({ id: p._id, name: p.title?.vi || p.name })),
    raw_category_data: cat // Để xem cấu trúc chính xác
  })
}
