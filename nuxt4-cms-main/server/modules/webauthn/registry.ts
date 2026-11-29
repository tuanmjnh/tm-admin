export interface WebAuthnChallenge {
  challenge: string
  userId: string
  type: 'register' | 'login'
  expiresAt: number
}

const CHALLENGE_TTL_MS = 5 * 60 * 1000

class ChallengeRegistry {
  private challenges: Map<string, { challenge: WebAuthnChallenge; createdAt: number }> = new Map()
  private cleanupTimer: NodeJS.Timeout | null = null

  constructor() {
    this.startCleanup()
  }

  private startCleanup(): void {
    if (this.cleanupTimer) return
    this.cleanupTimer = setInterval(() => {
      this.cleanup()
    }, 60 * 1000)
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref()
    }
  }

  private cleanup(): void {
    const now = Date.now()
    Array.from(this.challenges.entries()).forEach(([key, entry]) => {
      if (now - entry.createdAt > CHALLENGE_TTL_MS) {
        this.challenges.delete(key)
      }
    })
  }

  store(challenge: WebAuthnChallenge): void {
    this.challenges.set(challenge.challenge, {
      challenge,
      createdAt: Date.now()
    })
  }

  get(challengeId: string): WebAuthnChallenge | null {
    const entry = this.challenges.get(challengeId)
    if (!entry) return null

    if (Date.now() - entry.createdAt > CHALLENGE_TTL_MS) {
      this.challenges.delete(challengeId)
      return null
    }

    return entry.challenge
  }

  consume(challengeId: string): WebAuthnChallenge | null {
    const challenge = this.get(challengeId)
    if (challenge) {
      this.challenges.delete(challengeId)
    }
    return challenge
  }

  delete(challengeId: string): boolean {
    return this.challenges.delete(challengeId)
  }

  clear(): void {
    this.challenges.clear()
  }

  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = null
    }
    this.challenges.clear()
  }
}

export const challengeRegistry = new ChallengeRegistry()
