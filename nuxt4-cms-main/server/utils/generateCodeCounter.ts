// server/utils/codeGenerator.ts
import type { ClientSession } from 'mongoose'
import { Counter } from '~~/server/models/Counter'

/**
 * Generate automatic code.
 * @param prefix Prefix (PO, ORD)
 * @param counterName Counter name in DB
 * @param dateFormat 'YYMM' (Reset month) or 'YYMMDD' (Reset day)
 * @param length Length of the number sequence (default 4)
 */
export const generateCodeCounter = async (
  prefix: string,
  counterName: string,
  dateFormat: 'YYMM' | 'YYMMDD' = 'YYMM', // Default is month
  length = 4,
  session: ClientSession | null = null
) => {
  const now = new Date()
  const year = now.getFullYear().toString().substr(-2)
  const month = (now.getMonth() + 1).toString().padStart(2, '0')
  const date = now.getDate().toString().padStart(2, '0')

  // Create period based on selected format
  let period = ''
  if (dateFormat === 'YYMMDD') {
    period = `${year}${month}${date}` // Example: 240201 (Day 1/2/24)
  } else {
    period = `${year}${month}` // Example: 2402 (Month 2/24)
  }

  // Atomic Logic: Find and Update
  const counter = await Counter.findOneAndUpdate(
    { counterName: counterName },
    [
      {
        $set: {
          // If period changes (to new day or new month) -> Reset seq to 1
          seq: {
            $cond: {
              if: { $eq: ['$period', period] },
              then: { $add: ['$seq', 1] },
              else: 1
            }
          },
          period: period
        }
      }
    ],
    { returnDocument: 'after', upsert: true, session: session, updatePipeline: true } as any
  ) as any // Cast result to any or ICounter to avoid type errors with ModifyResult

  if (!counter) {
    throw new Error(`Failed to generate sequence for ${counterName}`)
  }

  const sequence = counter.seq.toString().padStart(length, '0')

  // Result: PO-240201-0001 or PO-2402-0001
  return `${prefix}-${period}-${sequence}`
}
