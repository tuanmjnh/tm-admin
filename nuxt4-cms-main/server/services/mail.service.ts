import { googleService } from './google.service'
import { GoogleGmailClient } from '~~/shared/google/gmail'

export const mailService = {
  async getClient() {
    const accessToken = await googleService.getValidToken()
    return new GoogleGmailClient(accessToken)
  },

  async listMessages(options: { query?: string, maxResults?: number, cursor?: string } = {}) {
    const client = await this.getClient()
    const { query, maxResults, cursor } = options
    const res = await client.listMessages('me', { query, maxResults, pageToken: cursor })
    return {
      messages: res.messages || [],
      nextCursor: res.nextPageToken
    }
  },

  async getMessage(id: string) {
    const client = await this.getClient()
    return await client.getMessage(id)
  },

  async sendEmail(options: { to: string, from?: string, subject: string, body: string, threadId?: string }) {
    const client = await this.getClient()
    return await client.sendEmail(options)
  },

  async deleteMessage(id: string) {
    const client = await this.getClient()
    // @ts-ignore
    return await client.fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}/trash`, {
      method: 'POST'
    })
  }
}
