'use server'

import { createClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { currentAdmin, endSession, isAllowedAdmin, isPreview, startSession } from '@/lib/admin/session'
import { PLANS, SOURCES } from '@/lib/admin/types'

export type Result = { ok?: boolean; message?: string }

const PREVIEW: Result = { message: 'This is sample data. Connect the database to save changes.' }

export async function signIn(_previous: Result, form: FormData): Promise<Result> {
  const email = String(form.get('email') ?? '').trim()
  const password = String(form.get('password') ?? '')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return { message: 'The dashboard is not connected to its database yet.' }

  // A separate client, so the signed-in user never replaces the server's own access.
  const auth = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }).auth
  const { data, error } = await auth.signInWithPassword({ email, password })
  const user = data?.user
  if (error || !user?.email || !user.email_confirmed_at || !isAllowedAdmin(user.email)) {
    return { message: 'That email and password don’t match an admin account.' }
  }
  await startSession(user.email)
  redirect('/admin')
}

export async function signOut(): Promise<void> {
  await endSession()
  redirect('/admin')
}

export async function recordPayment(_previous: Result, form: FormData): Promise<Result> {
  const admin = await currentAdmin()
  if (!admin) return { message: 'Please sign in again.' }

  const field = (name: string) => String(form.get(name) ?? '').trim()
  const plan = field('plan')
  const source = field('source')
  const amount = Number(field('amount'))
  const paidOn = field('paidOn')
  if (!field('name') || !/^\S+@\S+\.\S+$/.test(field('email'))) return { message: 'Enter a name and a valid email.' }
  if (!Object.hasOwn(PLANS, plan) || !Object.hasOwn(SOURCES, source)) return { message: 'Choose a pass and how they paid.' }
  if (!field('amount') || !Number.isFinite(amount) || amount < 0) return { message: 'Enter the amount paid.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn))) return { message: 'Enter the payment date.' }
  if (isPreview()) return PREVIEW

  const { error } = await createSupabaseAdminClient().rpc('record_payment', {
    p_source: source,
    p_recorded_by: admin,
    p_plan: plan,
    p_amount: amount,
    p_name: field('name'),
    p_email: field('email'),
    p_phone: field('phone'),
    p_paid_at: `${paidOn}T12:00:00+05:30`,
    p_payment_id: field('paymentId') || null,
  })
  if (error) return failed(error)
  revalidatePath('/admin')
  return { ok: true, message: 'Payment saved.' }
}

export async function adjustClasses(passId: string, delta: 1 | -1): Promise<Result> {
  if (!(await currentAdmin())) return { message: 'Please sign in again.' }
  if (isPreview()) return PREVIEW
  const { error } = await createSupabaseAdminClient().rpc('adjust_credits', { p_membership_id: passId, p_delta: delta })
  if (error) return failed(error)
  revalidatePath('/admin')
  return { ok: true }
}

// P0001 marks messages written for people in our own SQL functions.
function failed(error: { code: string; message: string }): Result {
  if (error.code === 'P0001') return { message: error.message }
  console.error('[admin]', error.message)
  return { message: 'That didn’t save. Please try again.' }
}
