import mongoose from 'mongoose'

export interface IDocumentTemplateDocument extends mongoose.Document {
  name: string
  code: string
  type: 'quotation' | 'order' | 'invoice'
  isDefault: boolean
  primaryColor: string
  showLogo: boolean
  title: string
  subtitle?: string
  companyName?: string
  companyAddress?: string
  companyPhone?: string
  companyEmail?: string
  companyTaxCode?: string
  companyWebsite?: string
  showSku: boolean
  showThumbnail: boolean
  showUom: boolean
  showUnitPrice: boolean
  showDiscount: boolean
  showTotalInWords: boolean
  showBankAccounts: boolean
  terms?: string
  notes?: string
  showSignatures: boolean
  senderTitle?: string
  receiverTitle?: string
  accountantTitle?: string
  createdAt?: number
  updatedAt?: number
}

const DocumentTemplateSchema = new mongoose.Schema<IDocumentTemplateDocument>({
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, trim: true },
  type: { type: String, enum: ['quotation', 'order', 'invoice'], default: 'quotation', index: true },
  isDefault: { type: Boolean, default: false },
  primaryColor: { type: String, default: '#0284c7' },
  showLogo: { type: Boolean, default: true },
  title: { type: String, default: 'BẢNG BÁO GIÁ' },
  subtitle: { type: String, default: '' },
  companyName: { type: String, default: '' },
  companyAddress: { type: String, default: '' },
  companyPhone: { type: String, default: '' },
  companyEmail: { type: String, default: '' },
  companyTaxCode: { type: String, default: '' },
  companyWebsite: { type: String, default: '' },
  showSku: { type: Boolean, default: true },
  showThumbnail: { type: Boolean, default: false },
  showUom: { type: Boolean, default: true },
  showUnitPrice: { type: Boolean, default: true },
  showDiscount: { type: Boolean, default: true },
  showTotalInWords: { type: Boolean, default: true },
  showBankAccounts: { type: Boolean, default: true },
  terms: { type: String, default: '' },
  notes: { type: String, default: '' },
  showSignatures: { type: Boolean, default: true },
  senderTitle: { type: String, default: 'Người lập báo giá' },
  receiverTitle: { type: String, default: 'Khách hàng xác nhận' },
  accountantTitle: { type: String, default: 'Kế toán trưởng' },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, {
  timestamps: { currentTime: () => Date.now() }
})

export const DocumentTemplate: mongoose.Model<IDocumentTemplateDocument> =
  (mongoose.models.document_templates as mongoose.Model<IDocumentTemplateDocument>) ||
  mongoose.model<IDocumentTemplateDocument>('document_templates', DocumentTemplateSchema)
