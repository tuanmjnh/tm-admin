import type {
  TransactionType,
  TransactionSource,
  RefModel,
  PartnerType,
  PaymentMethod,
  TransactionStatus
} from '../utils/constants'

declare global {
  namespace Models {
    export interface PaymentTransaction {
      _id?: string
      code?: string
      amount: number
      type: TransactionType
      category: string
      source: TransactionSource
      referenceId?: string
      referenceModel?: RefModel
      referenceCode?: string
      partnerId?: string
      partnerName?: string
      partnerType?: PartnerType
      partnerAvatar?: string
      method: PaymentMethod
      status?: TransactionStatus
      note?: string
      bankingDetails?: Common.IBankAccount
      createdBy?: string
      createdAt?: number
      updatedAt?: number
    }
  }
}
