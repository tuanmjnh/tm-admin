import { z } from 'zod'

export const createStaffProfileSchema = (t: any) => z.object({
  userId: z.string().min(1, t('error.required')),
  positionCode: z.string().min(1, t('error.required')),
  jobDescription: z.string().optional(),
  workStatus: z.enum(['probation', 'official', 'resigned']).default('probation')
})

export type StaffProfileInput = z.infer<ReturnType<typeof createStaffProfileSchema>>

export const createSalaryConfigSchema = (t: any) => z.object({
  userId: z.string().min(1, t('error.required')),
  baseSalary: z.number().min(0, t('error.invalid_amount')),
  allowances: z.array(z.object({
    title: z.string().min(1, t('error.required')),
    amount: z.number().min(0, t('error.invalid_amount'))
  })).default([]),
  effectiveDate: z.number().default(() => Date.now())
})

export type SalaryConfigInput = z.infer<ReturnType<typeof createSalaryConfigSchema>>

export const createAttendanceSchema = (t: any) => z.object({
  userId: z.string().min(1, t('error.required')),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, t('error.invalid_date')),
  checkIn: z.number().optional(),
  checkOut: z.number().optional(),
  status: z.enum(['present', 'late', 'leave']).default('present'),
  warehouseId: z.string().optional()
})

export type AttendanceInput = z.infer<ReturnType<typeof createAttendanceSchema>>

export const createPayrollSchema = (t: any) => z.object({
  userId: z.string().min(1, t('error.required')),
  month: z.number().min(1).max(12),
  year: z.number().min(2000),
  totalWorkDays: z.number().min(0).default(0),
  calculatedSalary: z.number().min(0),
  status: z.enum(['pending', 'paid']).default('pending')
})

export type PayrollInput = z.infer<ReturnType<typeof createPayrollSchema>>
