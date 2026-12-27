export interface ShippingCarrierPreset {
  code: string;
  title: string;
  shortLabel: string;
  isInternal?: boolean;
  rateCard: {
    baseFee: number;
    perKgFee: number;
    codFeePercent: number;
    freeShipThreshold: number;
    estimatedDaysMin: number;
    estimatedDaysMax: number;
  };
  settings: {
    defaultServiceCode: string;
    payer: 'shop' | 'customer';
    autoCompleteOrderOnDelivered: boolean;
    defaultNote: string;
  };
}

export const SHIPPING_CARRIER_PRESETS: readonly ShippingCarrierPreset[] = [
  {
    code: 'internal',
    title: 'Tự giao hàng / Đội xe nội bộ',
    shortLabel: 'Tự giao (Nội bộ)',
    isInternal: true,
    rateCard: {
      baseFee: 0,
      perKgFee: 0,
      codFeePercent: 0,
      freeShipThreshold: 0,
      estimatedDaysMin: 1,
      estimatedDaysMax: 2,
    },
    settings: {
      defaultServiceCode: 'INTERNAL',
      payer: 'shop',
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Đơn vị tự sắp xếp xe/nhân viên giao và lắp đặt trực tiếp',
    },
  },
  {
    code: 'ghn',
    title: 'Giao Hàng Nhanh (GHN)',
    shortLabel: 'GHN',
    rateCard: {
      baseFee: 28000,
      perKgFee: 6000,
      codFeePercent: 0.5,
      freeShipThreshold: 3000000,
      estimatedDaysMin: 1,
      estimatedDaysMax: 3,
    },
    settings: {
      defaultServiceCode: 'STANDARD',
      payer: 'shop',
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Cho khách kiểm tra hàng trước khi thanh toán',
    },
  },
  {
    code: 'ghtk',
    title: 'Giao Hàng Tiết Kiệm (GHTK)',
    shortLabel: 'GHTK',
    rateCard: {
      baseFee: 24000,
      perKgFee: 5000,
      codFeePercent: 0.5,
      freeShipThreshold: 2500000,
      estimatedDaysMin: 2,
      estimatedDaysMax: 4,
    },
    settings: {
      defaultServiceCode: 'ROAD',
      payer: 'customer',
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Giao giờ hành chính',
    },
  },
  {
    code: 'viettelpost',
    title: 'Viettel Post',
    shortLabel: 'Viettel Post',
    rateCard: {
      baseFee: 30000,
      perKgFee: 7000,
      codFeePercent: 0.8,
      freeShipThreshold: 5000000,
      estimatedDaysMin: 2,
      estimatedDaysMax: 5,
    },
    settings: {
      defaultServiceCode: 'VCN',
      payer: 'shop',
      autoCompleteOrderOnDelivered: false,
      defaultNote: 'Hàng dễ vỡ, nhẹ tay',
    },
  },
  {
    code: 'spx',
    title: 'SPX Express (Shopee Xpress)',
    shortLabel: 'SPX Express',
    rateCard: {
      baseFee: 22000,
      perKgFee: 5000,
      codFeePercent: 0.5,
      freeShipThreshold: 2000000,
      estimatedDaysMin: 2,
      estimatedDaysMax: 4,
    },
    settings: {
      defaultServiceCode: 'STD',
      payer: 'shop',
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Không đồng kiểm, liên hệ trước khi giao',
    },
  },
];
