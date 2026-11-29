/**
 * Supplier Pricing Utilities
 * Helper functions for managing supplier prices and finding best deals
 */

import type { Types } from 'mongoose'

export interface SupplierPriceData {
  supplierId: string | Types.ObjectId
  price: number
  currency?: string
  supplierSku?: string
  moq?: number
  leadTime?: number
  notes?: string
  isPreferred?: boolean
}

export interface SupplierPriceComparison {
  supplierId: Types.ObjectId | string
  price: number
  currency: string
  moq: number
  leadTime?: number
  totalCost: number // price * moq
  isPreferred: boolean
  updatedAt: number
}

/**
 * Find the best supplier based on various criteria
 * @param supplierPrices - Array of supplier prices
 * @param options - Comparison options
 * @returns Best supplier or null
 */
export function findBestSupplier(
  supplierPrices: any[],
  options: {
    preferredOnly?: boolean
    maxMoq?: number
    maxLeadTime?: number
  } = {}
): SupplierPriceComparison | null {
  if (!supplierPrices || supplierPrices.length === 0) return null

  // Filter based on options
  const { preferredOnly, maxMoq, maxLeadTime } = options
  let filtered = supplierPrices

  if (preferredOnly) {
    filtered = filtered.filter(sp => sp.isPreferred)
  }

  if (maxMoq !== undefined) {
    filtered = filtered.filter(sp => !sp.moq || sp.moq <= maxMoq)
  }

  if (maxLeadTime !== undefined) {
    filtered = filtered.filter(sp => !sp.leadTime || sp.leadTime <= maxLeadTime)
  }

  if (filtered.length === 0) return null

  // Find lowest price
  return filtered.reduce((best: any, current: any) => {
    if (!best || current.price < best.price) {
      return {
        supplierId: current.supplierId,
        price: current.price,
        currency: current.currency || 'VND',
        moq: current.moq || 1,
        leadTime: current.leadTime,
        totalCost: current.price * (current.moq || 1),
        isPreferred: current.isPreferred || false,
        updatedAt: current.updatedAt
      }
    }
    return best
  }, null)
}

/**
 * Get price comparison for all suppliers
 * @param supplierPrices - Array of supplier prices
 * @returns Sorted array of supplier comparisons (cheapest first)
 */
export function getSupplierComparison(supplierPrices: any[]): SupplierPriceComparison[] {
  if (!supplierPrices || supplierPrices.length === 0) return []

  return supplierPrices
    .map(sp => ({
      supplierId: sp.supplierId,
      price: sp.price,
      currency: sp.currency || 'VND',
      moq: sp.moq || 1,
      leadTime: sp.leadTime,
      totalCost: sp.price * (sp.moq || 1),
      isPreferred: sp.isPreferred || false,
      updatedAt: sp.updatedAt
    }))
    .sort((a, b) => a.price - b.price)
}

/**
 * Calculate potential savings by choosing best supplier
 * @param supplierPrices - Array of supplier prices
 * @param quantity - Quantity to purchase
 * @returns Savings information
 */
export function calculateSavings(
  supplierPrices: any[],
  quantity: number
): {
  bestPrice: number
  worstPrice: number
  savings: number
  savingsPercentage: number
} | null {
  if (!supplierPrices || supplierPrices.length < 2) return null

  const prices = supplierPrices.map(sp => sp.price).filter(p => p > 0)
  if (prices.length < 2) return null

  const bestPrice = Math.min(...prices)
  const worstPrice = Math.max(...prices)
  const savings = (worstPrice - bestPrice) * quantity
  const savingsPercentage = ((worstPrice - bestPrice) / worstPrice) * 100

  return {
    bestPrice,
    worstPrice,
    savings,
    savingsPercentage
  }
}

/**
 * Get suppliers that need price updates (older than X days)
 * @param supplierPrices - Array of supplier prices
 * @param daysOld - Number of days to consider outdated
 * @returns Array of outdated supplier IDs
 */
export function getOutdatedPrices(
  supplierPrices: any[],
  daysOld: number = 90
): string[] {
  if (!supplierPrices || supplierPrices.length === 0) return []

  const cutoffDate = Date.now() - (daysOld * 24 * 60 * 60 * 1000)

  return supplierPrices
    .filter(sp => sp.updatedAt < cutoffDate)
    .map(sp => sp.supplierId.toString())
}

/**
 * Suggest reorder point based on supplier lead times
 * @param supplierPrices - Array of supplier prices
 * @param avgDailySales - Average daily sales quantity
 * @returns Suggested reorder point quantity
 */
export function suggestReorderPoint(
  supplierPrices: any[],
  avgDailySales: number
): number {
  if (!supplierPrices || supplierPrices.length === 0) return avgDailySales * 7 // Default 1 week

  const bestSupplier = findBestSupplier(supplierPrices)
  if (!bestSupplier || !bestSupplier.leadTime) return avgDailySales * 7

  // Reorder point = (Lead Time × Daily Sales) + Safety Stock (20%)
  const leadTimeDemand = bestSupplier.leadTime * avgDailySales
  const safetyStock = leadTimeDemand * 0.2

  return Math.ceil(leadTimeDemand + safetyStock)
}
