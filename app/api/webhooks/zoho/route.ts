import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { normalizeAmount, resolveMembershipGrant } from '@/lib/memberships/from-zoho-payment'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

type ZohoPaymentPayload = {
  email?: string
  name?: string
  phone?: string
  payment_page?: string | number
  amount?: string | number
  transaction_id?: string
}

const ZOHO_DROP_IN_PAGE_ID = '3641595000000071012'

/** 'verified' = correct secret, 'unverified' = no secret configured on the server. */
function checkSender(request: Request): 'verified' | 'unverified' | 'rejected' {
  const secret = process.env.ZOHO_WEBHOOK_SECRET
  if (!secret) return 'unverified'

  const received =
    request.headers.get('x-zoho-webhook-secret') ??
    request.headers.get('x-webhook-secret') ??
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ??
    ''
  const a = createHash('sha256').update(received).digest()
  const b = createHash('sha256').update(secret).digest()
  return timingSafeEqual(a, b) ? 'verified' : 'rejected'
}

function parseWebhookBody(rawText: string, contentType: string): ZohoPaymentPayload {
  if (contentType.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(rawText)) as ZohoPaymentPayload
  }

  return JSON.parse(rawText) as ZohoPaymentPayload
}

const text = (value: unknown) => (value === undefined || value === null ? null : String(value).trim() || null)

export async function POST(req: Request) {
  const sender = checkSender(req)
  if (sender === 'rejected') {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const rawText = await req.text()
  let body: ZohoPaymentPayload | null
  try {
    body = parseWebhookBody(rawText, req.headers.get('content-type') ?? '')
  } catch {
    body = null
  }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 })
  }

  const paymentPage = rawText.includes(ZOHO_DROP_IN_PAGE_ID) ? ZOHO_DROP_IN_PAGE_ID : String(body.payment_page ?? '')
  const amount = normalizeAmount(body.amount)

  try {
    // Saves the payment, the student and their pass together. Unclear payments are
    // kept for review in /admin instead of being turned away.
    const { data, error } = await createSupabaseAdminClient().rpc('record_payment', {
      p_source: 'ZOHO',
      p_recorded_by: 'zoho-webhook',
      p_plan: resolveMembershipGrant(paymentPage, body.amount)?.type ?? null,
      p_amount: /^\d+(\.\d+)?$/.test(amount) ? Number(amount) : null,
      p_name: text(body.name),
      p_email: text(body.email),
      p_phone: text(body.phone),
      p_transaction_id: text(body.transaction_id),
      p_review_reason: sender === 'unverified' ? 'Check it in Zoho, the webhook secret is not set' : null,
    })
    if (error) throw new Error(error.message)
    return NextResponse.json({ success: true, duplicate: Boolean(data?.duplicate), needsReview: Boolean(data?.needs_review) })
  } catch (err) {
    // A 500 makes the failure visible to Zoho. Sending it again is safe.
    console.error('[zoho webhook]', err instanceof Error ? err.message : err)
    return NextResponse.json({ success: false, error: 'Could not record the payment' }, { status: 500 })
  }
}
