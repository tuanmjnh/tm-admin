export default [
  {
    code: 'viettel_post',
    title: 'Viettel Post',
    description: 'Tổng Công ty Cổ phần Bưu chính Viettel - Mạng lưới giao hàng rộng khắp 63 tỉnh thành',
    logo: '/images/carriers/viettelpost.svg',
    environment: 'sandbox',
    isConnected: true,
    isActive: true,
    isDefault: true,
    credentials: {
      username: 'DEMO_VTPOST',
      customerCode: 'VTP_CUST_001',
      appId: 'vtp_app_demo_01'
    },
    settings: {
      defaultServiceCode: 'VCN',
      payer: 'shop',
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Cho xem hàng, không cho thử hàng'
    }
  },
  {
    code: 'vnpost',
    title: 'Vietnam Post (Bưu điện Việt Nam)',
    description: 'Tổng công ty Bưu điện Việt Nam - Chuyển phát bưu phẩm, bưu kiện, dịch vụ EMS',
    logo: '/images/carriers/vnpost.svg',
    environment: 'sandbox',
    isConnected: false,
    isActive: false,
    isDefault: false,
    credentials: {
      username: 'DEMO_VNPOST',
      customerCode: 'VNP_CUST_001',
      appId: 'vnp_app_demo_01'
    },
    settings: {
      defaultServiceCode: 'EMS',
      payer: 'shop',
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Cho xem hàng, không cho thử hàng'
    }
  },
  {
    code: 'spx_express',
    title: 'SPX Express',
    description: 'Dịch vụ vận chuyển thương mại điện tử chuyên nghiệp, giao hàng nhanh chóng',
    logo: '/images/carriers/spx.svg',
    environment: 'sandbox',
    isConnected: false,
    isActive: false,
    isDefault: false,
    credentials: {
      appId: 'spx_app_demo_01'
    },
    settings: {
      defaultServiceCode: 'STANDARD',
      payer: 'shop',
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Cho xem hàng, không cho thử hàng'
    }
  }
]
