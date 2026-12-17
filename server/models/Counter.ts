import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface CounterDoc {
  _id: string;
  key: string;
  seq: number;
  updatedAt: Date;
}

const counterSchema = new Schema<CounterDoc>(
  {
    key: { type: String, required: true, unique: true, trim: true, uppercase: true },
    seq: { type: Number, required: true, default: 0, min: 0 },
  },
  {
    timestamps: true,
    collection: 'counters',
  }
);

export function getCounterModel(conn: Connection): Model<CounterDoc> {
  return (
    (conn.models.Counter as Model<CounterDoc> | undefined) ??
    conn.model<CounterDoc>('Counter', counterSchema)
  );
}
