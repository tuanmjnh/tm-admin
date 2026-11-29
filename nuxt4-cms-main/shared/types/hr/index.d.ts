export { }

declare global {
  namespace Models {
    interface StaffProfile {
      _id: string
      userId: string | User
      positionCode: string // director, manager, staff
      jobDescription?: string
      workStatus: 'probation' | 'official' | 'resigned'

      isDeleted: boolean
      deletedAt?: number
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }

    interface Attendance {
      _id: string
      userId: string | User
      date: string // YYYY-MM-DD
      checkIn?: number
      checkOut?: number
      status: 'present' | 'late' | 'leave'
      warehouseId?: string | Warehouse
      createdAt?: number
      updatedAt?: number
    }

    interface SalaryConfig {
      _id: string
      userId: string | User
      baseSalary: number
      allowances: { title: string, amount: number }[]
      effectiveDate: number

      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }

    interface Payroll {
      _id: string
      userId: string | User
      month: number
      year: number
      totalWorkDays: number
      calculatedSalary: number
      status: 'pending' | 'paid'
      createdAt?: number
      updatedAt?: number
    }
  }
}
