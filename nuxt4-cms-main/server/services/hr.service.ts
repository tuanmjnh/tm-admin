import mongoose from 'mongoose'
import { Payroll } from '~~/server/models/Payroll'
import { PaymentTransaction } from '~~/server/models/PaymentTransaction'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'

export const hrService = {
  /**
   * Mark Payroll as Paid and generate Payment Transaction
   */
  async markPayrollAsPaid(payrollId: string, operatorId: string) {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      // 1. Fetch Payroll
      const payroll = await Payroll.findById(payrollId).session(session)
      if (!payroll) throw new Error('Payroll record not found')

      if (payroll.status === 'paid') {
        throw new Error('Payroll is already marked as paid')
      }

      // 2. Update Status
      payroll.status = 'paid'
      await payroll.save({ session })

      // 3. Create Payment Transaction
      const transactionCode = await generateCodeCounter('PT', 'payment_transactions', 'YYMM')

      await PaymentTransaction.create([{
        code: transactionCode,
        amount: payroll.calculatedSalary,
        type: 'out',
        category: 'salary', // Based on system-data.ts requirement
        source: 'admin',
        referenceId: payroll._id,
        referenceModel: 'Other', // Or we could add 'Payroll' to enum if needed
        referenceCode: `PAYROLL-${payroll.month}/${payroll.year}`,
        partnerId: payroll.userId,
        partnerType: 'Employee',
        method: 'banking', // Default or based on user setup
        status: 'completed',
        note: `Salary payment for ${payroll.month}/${payroll.year}`,
        createdBy: new mongoose.Types.ObjectId(operatorId)
      }], { session })

      await session.commitTransaction()
      return payroll
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  }
}
