export default [
  {
    '_id': '000000000000000000000001',
    'role': 'ROOT',
    'username': 'root',
    'name': 'Root User',
    'email': 'root@example.com',
    'password': 'Bd%u&kSdW%qU#104',
    'phone': '0900000000',
    'gender': 'male',
    'birthday': 631152000000, // 1990-01-01
    'avatar': 'https://api.dicebear.com/9.x/fun-emoji/svg?seed=root',
    'city': 'Ho Chi Minh',
    'country': 'Vietnam',
    'type': 'system'
  },
  {
    'role': 'ADMIN',
    'username': 'admin',
    'name': 'Admin User',
    'email': 'admin@example.com',
    'password': 'password123',
    'phone': '0900000001',
    'gender': 'male',
    'birthday': 662688000000, // 1991-01-01
    'avatar': 'https://api.dicebear.com/9.x/fun-emoji/svg?seed=admin',
    // 'staffProfile': {
    //   'positionCode': 'system_administration',
    //   'workStatus': 'official',
    //   'jobDescription': 'System Administrator'
    // },
    'type': 'system'
  },
  {
    'role': 'MANAGER',
    'username': 'manager',
    'name': 'Manager User',
    'email': 'manager@example.com',
    'password': 'password123',
    'phone': '0900000002',
    'gender': 'male',
    'birthday': 694224000000, // 1992-01-01
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=manager',
    'staffProfile': {
      'positionCode': 'manager',
      'workStatus': 'official',
      'jobDescription': 'System Manager'
    },
    'type': 'system'
  },
  {
    'role': 'CONTENT_APPROVER',
    'username': 'approver',
    'name': 'Approver User',
    'email': 'approver@example.com',
    'password': 'password123',
    'phone': '0900000003',
    'gender': 'female',
    'birthday': 725846400000, // 1993-01-01
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=approver',
    'staffProfile': {
      'positionCode': 'staff',
      'workStatus': 'official',
      'jobDescription': 'Content Approver'
    },
    'type': 'staff'
  },
  {
    'role': 'CONTENT_EDITOR',
    'username': 'editor',
    'name': 'Editor User',
    'email': 'editor@example.com',
    'password': 'password123',
    'phone': '0900000004',
    'gender': 'female',
    'birthday': 725846400000, // 1993-01-01
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=editor',
    'staffProfile': {
      'positionCode': 'staff',
      'workStatus': 'official',
      'jobDescription': 'Content Editor'
    },
    'type': 'staff'
  },
  {
    'role': 'CONTENT_WRITER',
    'username': 'author',
    'name': 'Author User',
    'email': 'author@example.com',
    'password': 'password123',
    'phone': '0900000005',
    'gender': 'male',
    'birthday': 757382400000, // 1994-01-01
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=author',
    'staffProfile': {
      'positionCode': 'staff',
      'workStatus': 'official',
      'jobDescription': 'Content Writer'
    },
    'type': 'staff'
  },
  {
    'role': 'SALES_STAFF',
    'username': 'commercial',
    'name': 'Commercial User',
    'email': 'commercial@example.com',
    'password': 'password123',
    'phone': '0900000006',
    'gender': 'female',
    'birthday': 788918400000, // 1995-01-01
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=commercial',
    'staffProfile': {
      'positionCode': 'staff',
      'workStatus': 'official',
      'jobDescription': 'Sales Representative'
    },
    'type': 'staff'
  },
  {
    'role': 'CUSTOMER',
    'username': 'customer1',
    'name': 'Customer 01',
    'email': 'customer1@example.com',
    'password': 'password123',
    'phone': '0910000001',
    'gender': 'male',
    'birthday': 820454400000, // 1996-01-01
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=customer1',
    'customerSegment': 'VIP',
    'loyaltyPoints': 1500,
    'addresses': [
      {
        'title': 'home',
        'recipientName': 'Nguyen Van A',
        'phone': '0901234501',
        'street': '123 Le Loi',
        'ward': 'Ben Nghe',
        'city': 'Ho Chi Minh',
        'country': 'Vietnam',
        'isDefault': true
      }
    ],
    'note': 'VIP Customer',
    'city': 'Hồ Chí Minh',
    'country': 'Vietnam',
    'type': 'customer'
  },
  {
    'role': 'CUSTOMER',
    'username': 'customer2',
    'name': 'Customer 02',
    'email': 'customer2@example.com',
    'password': 'password123',
    'phone': '0910000002',
    'gender': 'female',
    'birthday': 851990400000, // 1997-01-01
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=customer2',
    'customerSegment': 'NEW',
    'loyaltyPoints': 100,
    'addresses': [
      {
        'title': 'office',
        'recipientName': 'Tran Thi B',
        'phone': '0901234502',
        'street': '456 Nguyen Hue',
        'ward': 'Ben Nghe',
        'city': 'Ho Chi Minh',
        'country': 'Vietnam',
        'isDefault': true
      }
    ],
    'note': 'New Customer',
    'city': 'Hồ Chí Minh',
    'country': 'Vietnam',
    'type': 'customer'
  },
  {
    'role': 'CUSTOMER',
    'username': 'customer3',
    'name': 'Customer 03',
    'email': 'customer3@example.com',
    'password': 'password123',
    'phone': '0910000003',
    'gender': 'male',
    'birthday': 883526400000, // 1998-01-01
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=customer3',
    'customerSegment': 'NEW',
    'loyaltyPoints': 50,
    'addresses': [],
    'note': 'Frequent browser',
    'city': 'Hà Nội',
    'country': 'Vietnam',
    'type': 'customer'
  },
  {
    'role': 'SUPPLIER',
    'username': 'supplier1',
    'name': 'Supplier 01',
    'email': 'supplier1@example.com',
    'password': 'password123',
    'phone': '0920000001',
    'gender': 'male',
    'birthday': 820454400000,
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=supplier1',
    'type': 'supplier'
  },
  {
    'role': 'SUPPLIER',
    'username': 'supplier2',
    'name': 'Supplier 02',
    'email': 'supplier2@example.com',
    'password': 'password123',
    'phone': '0920000002',
    'gender': 'female',
    'birthday': 851990400000,
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=supplier2',
    'type': 'supplier'
  },
  {
    'role': 'SUPPLIER',
    'username': 'supplier3',
    'name': 'Supplier 03',
    'email': 'supplier3@example.com',
    'password': 'password123',
    'phone': '0920000003',
    'gender': 'male',
    'birthday': 883526400000,
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=supplier3',
    'type': 'supplier'
  },
  {
    'role': 'WAREHOUSE_MANAGER',
    'username': 'staff1',
    'name': 'Kho Trung Tam Staff',
    'email': 'staff1@example.com',
    'password': 'password123',
    'phone': '0930000001',
    'gender': 'female',
    'warehouseCode': 'WH001',
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=staff1',
    'staffProfile': {
      'positionCode': 'staff',
      'workStatus': 'official',
      'jobDescription': 'Staff at warehouse'
    },
    'type': 'staff'
  },
  {
    'role': 'WAREHOUSE_MANAGER',
    'username': 'staff2',
    'name': 'Kho Bac Giang Staff',
    'email': 'staff2@example.com',
    'password': 'password123',
    'phone': '0930000002',
    'gender': 'female',
    'warehouseCode': 'WH002',
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=staff2',
    'staffProfile': {
      'positionCode': 'staff',
      'workStatus': 'official',
      'jobDescription': 'Staff at warehouse'
    },
    'type': 'staff'
  },
  {
    'role': 'HR_MANAGER',
    'username': 'humanresources1',
    'name': 'Human Resources 1',
    'email': 'humanresources1@example.com',
    'password': 'password123',
    'phone': '0940000001',
    'gender': 'male',
    'avatar': 'https://api.dicebear.com/9.x/micah/svg?seed=humanresources1',
    'staffProfile': {
      'positionCode': 'manager',
      'workStatus': 'official',
      'jobDescription': 'HR Manager'
    },
    'type': 'hr'
  }
]
