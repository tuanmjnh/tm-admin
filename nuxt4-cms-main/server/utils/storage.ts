import { configService } from '~~/server/services/config.service'

/**
 * Recursively scans an object or array and processes image-like structures
 * (objects with 'url' and 'public_id') based on the global 'image_storage_mode' setting.
 *
 * @param data - The data structure to process (body from request or part of it)
 * @returns The processed data
 */
export function processImagesForStorage(data: any): any {
  return configService.transformImages(data, 'storage')
}

export function processImagesForResponse(data: any): any {
  return configService.transformImages(data, 'response')
}
