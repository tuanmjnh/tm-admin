import mongoose from 'mongoose'

export interface ICartDocument extends Omit<Models.Cart, '_id'>, mongoose.Document { }

const CartSchema = new mongoose.Schema<ICartDocument>({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'users', index: true },
  sessionId: { type: String, index: true },

  items: [{
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'items' },
    variantId: { type: mongoose.Schema.Types.ObjectId }, // Link to Item.variants._id
    quantity: { type: Number, min: 1, default: 1 },
    updatedAt: { type: Number, default: () => Date.now() }
  }],

  updatedAt: { type: Number },
  createdAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

export const Cart: mongoose.Model<ICartDocument> = (mongoose.models.carts as mongoose.Model<ICartDocument>) || mongoose.model<ICartDocument>('carts', CartSchema)
