import type { DashboardData, Pass, Payment, Plan, Source } from './types'
import { PLANS } from './types'

/** Invented people, shown only by `npm run dev` when no database is connected. */
export function sampleData(today: string): DashboardData {
  const day = (offset: number) => new Date(Date.parse(today) + offset * 86_400_000).toISOString().slice(0, 10)
  const people: Array<[string, Array<[Plan, number, number, number, Source]>]> = [
    // name, passes: [plan, started days ago, lasts days, classes left, paid by]
    ['Sample Asha', [['MONTHLY', 24, 30, 0, 'ZOHO'], ['MONTHLY', 55, 30, 0, 'ZOHO']]],
    ['Sample Bharat', [['EIGHT_CLASS', 12, 30, 5, 'UPI']]],
    ['Sample Celine', [['3MONTH', 40, 91, 0, 'ZOHO']]],
    ['Sample Deepa', [['EIGHT_CLASS', 20, 30, 0, 'ZOHO']]],
    ['Sample Eshan', [['DROP_IN', 3, 30, 1, 'ZOHO']]],
    ['Sample Fatima', [['MONTHLY', 47, 30, 0, 'CASH']]],
    ['Sample Girish', [['TWELVE_CLASS', 9, 30, 8, 'ZOHO']]],
  ]
  const payments: Payment[] = []
  const students = people.map(([name, passes], index) => {
    const id = `student-${index}`
    const email = `${name.split(' ')[1].toLowerCase()}@example.com`
    return {
      id, name, email, phone: `90000 0000${index}`,
      passes: passes.map(([plan, ago, lasts, classesLeft, source], n): Pass => {
        payments.push({
          id: `${id}-${n}`, studentId: id, source, transactionId: source === 'ZOHO' ? `SAMPLE-${index}${n}` : null, plan,
          amount: PLANS[plan].price, paidAt: `${day(-ago)}T06:30:00Z`, status: 'RECORDED', reason: null, name, email, phone: null,
        })
        return { id: `${id}-pass-${n}`, plan, classesLeft, start: day(-ago), end: day(lasts - ago) }
      }),
    }
  })
  payments.push({
    id: 'review-1', studentId: null, source: 'ZOHO', transactionId: 'SAMPLE-90', plan: null, amount: 1500,
    paidAt: `${day(-1)}T09:10:00Z`, status: 'NEEDS_REVIEW', reason: 'Pass not recognised', name: 'Sample Harini',
    email: 'harini@example.com', phone: '90000 00009',
  })
  payments.sort((a, b) => b.paidAt.localeCompare(a.paidAt))
  return { students, payments }
}
