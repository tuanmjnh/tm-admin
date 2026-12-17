import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type FinanceTxType = 'income' | 'expense';
export type FinancePaymentMethod = 'cash' | 'bank_transfer' | 'card';
export type FinanceTxStatus = 'completed' | 'pending';

export interface FinanceTransactionDoc {
  _id: string;
  txCode: string;
  type: FinanceTxType;
  category: string;
  amount: number;
  paymentMethod: FinancePaymentMethod;
  referenceCode: string;
  counterparty: string;
  status: FinanceTxStatus;
  note: string;
  txDate: Date;
  createdAt: Date;
  updatedAt: Date;
}

const financeTransactionSchema = new Schema<FinanceTransactionDoc>(
  {
    txCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    type: { type: String, enum: ['income', 'expense'], required: true },
    category: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['cash', 'bank_transfer', 'card'],
      default: 'bank_transfer',
    },
    referenceCode: { type: String, default: '', trim: true },
    counterparty: { type: String, default: '', trim: true },
    status: { type: String, enum: ['completed', 'pending'], default: 'completed' },
    note: { type: String, default: '' },
    txDate: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: 'finance_transactions' }
);

financeTransactionSchema.index({ txDate: -1, createdAt: -1 });
financeTransactionSchema.index({ type: 1, txDate: -1 });
financeTransactionSchema.index({ status: 1, txDate: -1 });
financeTransactionSchema.index({ referenceCode: 1 }, { sparse: true });
financeTransactionSchema.index({ counterparty: 1, txDate: -1 });

export function getFinanceTransactionModel(conn: Connection): Model<FinanceTransactionDoc> {
  return (
    (conn.models.FinanceTransaction as Model<FinanceTransactionDoc> | undefined) ??
    conn.model<FinanceTransactionDoc>('FinanceTransaction', financeTransactionSchema)
  );
}
