export default [
  {
    channel: 'admin',
    status: 'draft',
    discountAmount: 0,
    shippingFee: 30000,
    customerNote: 'Customer requested quote for bulk purchase of standard equipment.',
    adminNote: 'Waiting for inventory availability confirmation.',
    internalNote: 'Priority client with recurring orders.'
  },
  {
    channel: 'portal',
    status: 'submitted',
    discountAmount: 0,
    shippingFee: 0,
    customerNote: 'Please provide quotation with best pricing for next month delivery.',
    adminNote: 'Submitted from B2B customer portal.',
    internalNote: 'Review volume tier discounts.'
  },
  {
    channel: 'admin',
    status: 'quoted',
    discountAmount: 50000,
    shippingFee: 35000,
    customerNote: 'Inquiry for office project setup.',
    adminNote: 'Applied 5% corporate discount. Valid for 14 days.',
    internalNote: 'Margin approved by sales manager.'
  },
  {
    channel: 'portal',
    status: 'revision_requested',
    discountAmount: 20000,
    shippingFee: 25000,
    customerNote: 'Could we get a further discount on item prices if we increase quantity?',
    adminNote: 'Customer requested pricing revision.',
    internalNote: 'Negotiate higher quantity for lower unit price.'
  },
  {
    channel: 'portal',
    status: 'confirmed',
    discountAmount: 100000,
    shippingFee: 0,
    customerNote: 'Quotation accepted. Please prepare order contract.',
    adminNote: 'Customer accepted terms and prices.',
    internalNote: 'Ready to convert to order.'
  },
  {
    channel: 'admin',
    status: 'converted',
    discountAmount: 50000,
    shippingFee: 40000,
    customerNote: 'Confirmed over meeting.',
    adminNote: 'Successfully converted to sales order.',
    internalNote: 'Converted.'
  },
  {
    channel: 'portal',
    status: 'rejected',
    discountAmount: 0,
    shippingFee: 30000,
    customerNote: 'Found faster delivery timeline with another partner.',
    adminNote: 'Declined due to lead time.',
    internalNote: 'Follow up next quarter.'
  },
  {
    channel: 'admin',
    status: 'expired',
    discountAmount: 30000,
    shippingFee: 30000,
    customerNote: 'Initial project inquiry.',
    adminNote: 'Expired after validity period.',
    internalNote: 'No response after 2 followups.'
  }
]
