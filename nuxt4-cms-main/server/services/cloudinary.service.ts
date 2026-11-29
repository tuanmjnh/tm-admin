import { v2 as cloudinary_v2 } from 'cloudinary'
import { configService } from '~~/server/services/config.service'
import { Connect } from '~~/server/models/Connect'
import { historyService } from '~~/server/services/history.service'

export const cloudinaryService = {
  async getCredentials() {
    const cloud_name = configService.get('cloudinary_cloud_name')
    const api_key = configService.get('cloudinary_api_key')
    const api_secret = configService.get('cloudinary_api_secret')
    const upload_preset = configService.get('cloudinary_upload_preset')
    const folder = configService.get('cloudinary_folder')

    return {
      cloud_name,
      api_key,
      api_secret,
      upload_preset,
      folder
    }
  },

  async getInstance() {
    const creds = await this.getCredentials()

    const cloudinary_config = {
      cloud_name: creds.cloud_name,
      api_key: creds.api_key,
      api_secret: creds.api_secret
    }

    cloudinary_v2.config(cloudinary_config)

    return {
      cloudinary: cloudinary_v2,
      folder: creds.folder,
      preset: creds.upload_preset,
      config: cloudinary_config
    }
  },

  async listFolders(parent_folder: string | null = null) {
    const { cloudinary, folder } = await this.getInstance()
    const configRoot = folder || ''

    // Normalize 'root' keyword to the configured root folder
    const targetFolder = (!parent_folder || parent_folder.toLowerCase() === 'root')
      ? configRoot
      : parent_folder

    try {
      if (!targetFolder) {
        // If we are at the very top (no folder prefix), list root folders
        return await cloudinary.api.root_folders()
      } else {
        // List subfolders of the target folder
        return await cloudinary.api.sub_folders(targetFolder)
      }
    } catch (error: any) {
      console.error('Cloudinary listFolders Error:', error.message || error)
      throw error
    }
  },

  async listResources(folderName: string, max_results = 20, next_cursor?: string) {
    const { cloudinary, folder } = await this.getInstance()
    const configRoot = folder || ''

    // Normalize 'root' keyword
    const targetFolder = (!folderName || folderName.toLowerCase() === 'root')
      ? configRoot
      : folderName

    const expression = targetFolder ? `folder:${targetFolder}` : ''

    try {
      // Use search API for better sorting/filtering
      let search = cloudinary.search
        .expression(expression)
        .max_results(max_results)
        .sort_by('created_at', 'desc')

      if (next_cursor) {
        search = search.next_cursor(next_cursor)
      }

      return await search.execute()
    } catch (error: any) {
      console.error('Cloudinary listResources Error:', error.message || error)
      throw error
    }
  },

  async getSignature(paramsToSign: any) {
    const { cloudinary, config } = await this.getInstance()
    // signature generation is synchronous but we needed async config load
    const signature = cloudinary.utils.api_sign_request(paramsToSign, config.api_secret)
    return signature
  },

  async deleteResources(publicIds: string[]) {
    const { cloudinary } = await this.getInstance()
    return await cloudinary.api.delete_resources(publicIds)
  },

  async deleteFolder(folderPath: string) {
    const { cloudinary } = await this.getInstance()
    return await cloudinary.api.delete_folder(folderPath)
  },

  async createFolder(folderPath: string) {
    const { cloudinary } = await this.getInstance()
    return await cloudinary.api.create_folder(folderPath)
  },

  async renameResource(fromPublicId: string, toPublicId: string, options: any = { overwrite: true }) {
    const { cloudinary } = await this.getInstance()
    return await cloudinary.uploader.rename(fromPublicId, toPublicId, options)
  },

  async connect(credentials: any, currentUser?: any, ip?: string) {
    let { cloud_name, api_key, api_secret, upload_preset, isQuick } = credentials

    // If Quick Connect, use data from system config
    if (isQuick) {
      cloud_name = configService.get('cloudinary_cloud_name')?.trim()
      api_key = configService.get('cloudinary_api_key')?.trim()
      api_secret = configService.get('cloudinary_api_secret')?.trim()
      upload_preset = configService.get('cloudinary_upload_preset')?.trim()
    }

    if (!cloud_name || !api_key || !api_secret) {
      throw createError({
        statusCode: 400,
        message: isQuick ? 'Cloudinary credentials not configured in system settings' : 'Missing required Cloudinary credentials'
      })
    }

    // 1. Verify Credentials - Apply fresh config
    cloudinary_v2.config({
      cloud_name,
      api_key,
      api_secret,
      secure: true
    })

    try {
      // Try root_folders as a more reliable check for Admin API
      await cloudinary_v2.api.root_folders()
    } catch (error: any) {
      console.error('Cloudinary API Error Detail:', error)
      const remoteMsg = error.error?.message || error.message || 'Unknown Cloudinary Error'
      throw createError({
        statusCode: 400,
        message: `Cloudinary Verification Failed: ${remoteMsg}`
      })
    }

    // 2. Update Config
    await configService.set('cloudinary_cloud_name', cloud_name, { group: 'storage', subGroup: 'Cloudinary' })
    await configService.set('cloudinary_api_key', api_key, { group: 'storage', subGroup: 'Cloudinary' })
    await configService.set('cloudinary_api_secret', api_secret, { group: 'storage', subGroup: 'Cloudinary' })
    await configService.set('cloudinary_upload_preset', upload_preset || 'ml_default', { group: 'storage', subGroup: 'Cloudinary' })

    // 3. Update Connect Status
    const before = await Connect.findOne({ key: 'cloudinary' }).lean()

    const connect = await Connect.findOneAndUpdate(
      { key: 'cloudinary' },
      {
        title: 'Cloudinary',
        key: 'cloudinary',
        provider: 'cloudinary',
        isConnected: true,
        config: {
          connected: true,
          connectedAt: Date.now()
        }
      },
      { upsert: true, returnDocument: 'after' }
    ).lean()

    await historyService.logChange({
      model: Connect,
      docId: connect?._id,
      actor: currentUser,
      ip: ip || null,
      before,
      after: connect,
      action: 'connect'
    })

    return connect
  }
}
