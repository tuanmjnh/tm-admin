export function normalizeAddressText(text?: string): string {
  if (!text) return ''
  return text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/^(tinh|thanh pho|tp\.|tp)\s+/i, '')
    .replace(/^(quan|huyen|thi xa|tx\.|q\.)\s+/i, '')
    .replace(/^(phuong|xa|thi tran|tt\.|p\.)\s+/i, '')
    .trim()
}

export const PROVINCE_MAP: Record<string, { code: string; name: string }> = {
  'ha noi': { code: 'HN', name: 'Hà Nội' },
  'ho chi minh': { code: 'HCM', name: 'Hồ Chí Minh' },
  'da nang': { code: 'DNG', name: 'Đà Nẵng' },
  'hai phong': { code: 'HPG', name: 'Hải Phòng' },
  'can tho': { code: 'CTO', name: 'Cần Thơ' },
  'an giang': { code: 'AGG', name: 'An Giang' },
  'ba ria - vung tau': { code: 'VTU', name: 'Bà Rịa - Vũng Tàu' },
  'vung tau': { code: 'VTU', name: 'Bà Rịa - Vũng Tàu' },
  'bac giang': { code: 'BGG', name: 'Bắc Giang' },
  'bac kan': { code: 'BKN', name: 'Bắc Kạn' },
  'bac lieu': { code: 'BLU', name: 'Bạc Liêu' },
  'bac ninh': { code: 'BNH', name: 'Bắc Ninh' },
  'ben tre': { code: 'BTE', name: 'Bến Tre' },
  'binh dinh': { code: 'BDH', name: 'Bình Định' },
  'binh duong': { code: 'BDG', name: 'Bình Dương' },
  'binh phuoc': { code: 'BPC', name: 'Bình Phước' },
  'binh thuan': { code: 'BTN', name: 'Bình Thuận' },
  'ca mau': { code: 'CMU', name: 'Cà Mau' },
  'cao bang': { code: 'CBG', name: 'Cao Bằng' },
  'dak lak': { code: 'DLK', name: 'Đắk Lắk' },
  'dak nong': { code: 'DKN', name: 'Đắk Nông' },
  'dien bien': { code: 'DBN', name: 'Điện Biên' },
  'dong nai': { code: 'DNI', name: 'Đồng Nai' },
  'dong thap': { code: 'DTP', name: 'Đồng Tháp' },
  'gia lai': { code: 'GLI', name: 'Gia Lai' },
  'ha giang': { code: 'HGG', name: 'Hà Giang' },
  'ha nam': { code: 'HNM', name: 'Hà Nam' },
  'ha tinh': { code: 'HTH', name: 'Hà Tĩnh' },
  'hai duong': { code: 'HDG', name: 'Hải Dương' },
  'hau giang': { code: 'HGI', name: 'Hậu Giang' },
  'hoa binh': { code: 'HBH', name: 'Hòa Bình' },
  'hung yen': { code: 'HYN', name: 'Hưng Yên' },
  'khanh hoa': { code: 'KHA', name: 'Khánh Hòa' },
  'kien giang': { code: 'KGG', name: 'Kiên Giang' },
  'kon tum': { code: 'KTM', name: 'Kon Tum' },
  'lai chau': { code: 'LCA', name: 'Lai Châu' },
  'lam dong': { code: 'LDG', name: 'Lâm Đồng' },
  'lang son': { code: 'LSN', name: 'Lạng Sơn' },
  'lao cai': { code: 'LCI', name: 'Lào Cai' },
  'long an': { code: 'LAN', name: 'Long An' },
  'nam dinh': { code: 'NDH', name: 'Nam Định' },
  'nghe an': { code: 'NAN', name: 'Nghệ An' },
  'ninh binh': { code: 'NBH', name: 'Ninh Bình' },
  'ninh thuan': { code: 'NTH', name: 'Ninh Thuận' },
  'phu tho': { code: 'PTO', name: 'Phú Thọ' },
  'phu yen': { code: 'PYN', name: 'Phú Yên' },
  'quang binh': { code: 'QBH', name: 'Quảng Bình' },
  'quang nam': { code: 'QNM', name: 'Quảng Nam' },
  'quang ngai': { code: 'QNG', name: 'Quảng Ngãi' },
  'quang ninh': { code: 'QNH', name: 'Quảng Ninh' },
  'quang tri': { code: 'QTI', name: 'Quảng Trị' },
  'soc trang': { code: 'STG', name: 'Sóc Trăng' },
  'son la': { code: 'SLA', name: 'Sơn La' },
  'tay ninh': { code: 'TNH', name: 'Tây Ninh' },
  'thai binh': { code: 'TBH', name: 'Thái Bình' },
  'thai nguyen': { code: 'TNN', name: 'Thái Nguyên' },
  'thanh hoa': { code: 'THA', name: 'Thanh Hóa' },
  'thua thien hue': { code: 'TTH', name: 'Thừa Thiên Huế' },
  'hue': { code: 'TTH', name: 'Thừa Thiên Huế' },
  'tien giang': { code: 'TGG', name: 'Tiền Giang' },
  'tra vinh': { code: 'TVH', name: 'Trà Vinh' },
  'tuyen quang': { code: 'TQG', name: 'Tuyên Quang' },
  'vinh long': { code: 'VLG', name: 'Vĩnh Long' },
  'vinh phuc': { code: 'VPC', name: 'Vĩnh Phúc' },
  'yen bai': { code: 'YBI', name: 'Yên Bái' }
}

export function matchProvince(provinceName?: string): { code: string; name: string } | null {
  if (!provinceName) return null
  const normalized = normalizeAddressText(provinceName)
  return PROVINCE_MAP[normalized] || null
}
