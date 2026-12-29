export type Plan = 'DROP_IN' | 'EIGHT_CLASS' | 'TWELVE_CLASS' | 'MONTHLY' | '3MONTH'

export const PLANS: Record<Plan, { label: string; price: number; classes: number | null }> = {
  DROP_IN: { label: 'Drop-In', price: 400, classes: 1 },
  EIGHT_CLASS: { label: '8-Class', price: 3200, classes: 8 },
  TWELVE_CLASS: { label: '12-Class', price: 3900, classes: 12 },
  MONTHLY: { label: 'Monthly', price: 4400, classes: null },
  '3MONTH': { label: '3-Month', price: 12000, classes: null },
}

export const SOURCES = { ZOHO: 'Zoho', UPI: 'UPI', CASH: 'Cash', BANK: 'Bank transfer', OTHER: 'Other' } as const
export type Source = keyof typeof SOURCES

export type Pass = { id: string; plan: Plan; classesLeft: number; start: string; end: string }

export type Student = { id: string; name: string; email: string; phone: string | null; passes: Pass[] }

export type Payment = {
  id: string
  studentId: string | null
  source: Source
  transactionId: string | null
  plan: Plan | null
  amount: number | null
  paidAt: string
  status: 'RECORDED' | 'NEEDS_REVIEW'
  reason: string | null
  name: string | null
  email: string | null
  phone: string | null
}

export type DashboardData = { students: Student[]; payments: Payment[] }

export type PassState = 'active' | 'ending' | 'used' | 'upcoming' | 'expired' | 'none'

const DAY = 86_400_000
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

/** All dates are plain YYYY-MM-DD in studio time, so they compare as text. */
export function passState(pass: Pass, today: string): PassState {
  if (pass.end < today) return 'expired'
  if (pass.start > today) return 'upcoming'
  if (PLANS[pass.plan].classes !== null && pass.classesLeft === 0) return 'used'
  return daysBetween(today, pass.end) <= 7 ? 'ending' : 'active'
}

const RANK: PassState[] = ['active', 'ending', 'upcoming', 'used', 'expired']

/** The pass that best describes where a student stands today. */
export function currentPass(student: Student, today: string): { pass: Pass | null; state: PassState } {
  const ranked = student.passes
    .map((pass) => ({ pass, state: passState(pass, today) }))
    .sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state) || b.pass.end.localeCompare(a.pass.end))
  const best = ranked[0]
  if (!best) return { pass: null, state: 'none' }
  // Already renewed: the current pass ending soon needs no follow-up.
  if (best.state === 'ending' && ranked.some((entry) => entry.state === 'upcoming')) {
    return { pass: best.pass, state: 'active' }
  }
  return best
}
