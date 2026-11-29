import mongoose from 'mongoose'

export interface IWebAuthnCredentialDocument extends mongoose.Document {
  user: mongoose.Types.ObjectId
  credentialId: string
  publicKey: string
  counter: number
  transports: string[]
  deviceName?: string
  aaguid?: string | null
  createdAt: number
  lastUsedAt?: number | null
}

const WebAuthnCredentialSchema = new mongoose.Schema<IWebAuthnCredentialDocument>({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'users',
    required: true,
    index: true
  },
  credentialId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  publicKey: {
    type: String,
    required: true
  },
  counter: {
    type: Number,
    default: 0
  },
  transports: {
    type: [String],
    default: []
  },
  deviceName: {
    type: String,
    default: 'Passkey'
  },
  aaguid: {
    type: String,
    default: null
  },
  createdAt: {
    type: Number,
    default: () => Date.now()
  },
  lastUsedAt: {
    type: Number,
    default: null
  }
}, {
  timestamps: { currentTime: () => Date.now() }
})

WebAuthnCredentialSchema.index({ user: 1, createdAt: -1 })

export const WebAuthnCredential: mongoose.Model<IWebAuthnCredentialDocument> =
  (mongoose.models.webauthn_credentials as mongoose.Model<IWebAuthnCredentialDocument>) ||
  mongoose.model<IWebAuthnCredentialDocument>('webauthn_credentials', WebAuthnCredentialSchema)

export default WebAuthnCredential
