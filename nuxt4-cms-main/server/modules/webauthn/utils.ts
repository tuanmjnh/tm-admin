export function base64urlEncode(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer
  let binary = ''
  const len = bytes.byteLength
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

export function base64urlDecode(input: string): Uint8Array {
  let base64 = input.replace(/-/g, '+').replace(/_/g, '/')
  const pad = base64.length % 4
  if (pad) {
    base64 += '='.repeat(4 - pad)
  }
  const binary = atob(base64)
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function arrayBufferToBase64url(buffer: ArrayBuffer): string {
  return base64urlEncode(buffer)
}

export function base64urlToArrayBuffer(base64url: string): ArrayBuffer {
  const uint8 = base64urlDecode(base64url)
  const buffer = new ArrayBuffer(uint8.length)
  new Uint8Array(buffer).set(uint8)
  return buffer
}

export function generateRandomBuffer(length: number): Uint8Array {
  const buffer = new Uint8Array(length)
  crypto.getRandomValues(buffer)
  return buffer
}

export function generateChallenge(): string {
  return base64urlEncode(generateRandomBuffer(32))
}
