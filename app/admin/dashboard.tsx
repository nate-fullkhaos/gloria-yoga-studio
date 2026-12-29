'use client'

import { Fragment, startTransition, useActionState, useEffect, useRef, useState, useTransition } from 'react'
import {
  PLANS, SOURCES, currentPass, daysBetween, passState,
  type DashboardData, type Pass, type PassState, type Payment, type Plan, type Student,
} from '@/lib/admin/types'
import { adjustClasses, recordPayment, signOut } from './actions'

const STATES: Record<PassState, string> = {
  active: 'Active', ending: 'Ending soon', used: 'No classes left', upcoming: 'Starts later', expired: 'Expired', none: 'No pass',
}
const FILTERS: Array<[string, PassState[] | null]> = [
  ['All', null], ['Active', ['active', 'ending']], ['Needs renewal', ['ending', 'used']], ['Expired', ['expired', 'none']],
]

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`
const date = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const studioDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

function detail(pass: Pass | null, state: PassState, today: string): string {
  if (!pass) return 'Not started'
  if (state === 'expired') return `Ended ${date(pass.end)}`
  if (state === 'upcoming') return `Starts ${date(pass.start)}`
  const days = daysBetween(today, pass.end)
  const until = days === 0 ? 'ends today' : days <= 7 ? `${days} day${days === 1 ? '' : 's'} left` : `until ${date(pass.end)}`
  const total = PLANS[pass.plan].classes
  return total === null ? `Unlimited, ${until}` : `${pass.classesLeft} of ${total} classes, ${until}`
}

export function Dashboard({ data, today, preview }: { data: DashboardData; today: string; preview: boolean }) {
  const [tab, setTab] = useState<'students' | 'payments'>('students')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Payment | Student | 'new' | null>(null)

  const students = data.students.map((student) => ({ student, ...currentPass(student, today) }))
  const recorded = data.payments.filter((payment) => payment.status === 'RECORDED')
  const review = data.payments.filter((payment) => payment.status === 'NEEDS_REVIEW')
  const thisMonth = recorded.filter((payment) => studioDay(payment.paidAt).slice(0, 7) === today.slice(0, 7))
  const count = (...states: PassState[]) => students.filter(({ state }) => states.includes(state)).length

  const needle = query.trim().toLowerCase()
  const matches = (...values: Array<string | null>) => values.some((value) => value?.toLowerCase().includes(needle))
  const wanted = FILTERS[filter][1]
  const shownStudents = students.filter(({ student, state }) =>
    (!wanted || wanted.includes(state)) && matches(student.name, student.email, student.phone))
  const shownPayments = data.payments.filter((payment) =>
    matches(payment.name, payment.email, payment.phone, payment.transactionId))

  return (
    <>
      <header className="bar">
        <p className="bar__name">PsyYogshala <span>Studio admin</span></p>
        <button className="button" onClick={() => setEditing('new')}>Record a payment</button>
        {!preview && <form action={signOut}><button className="plain">Sign out</button></form>}
      </header>

      <main>
        {preview && <p className="notice">Sample data. These people aren’t real, and changes won’t save until the database is connected.</p>}

        <h1 className="hidden">Studio admin</h1>
        <dl className="figures">
          <div><dt>Active students</dt><dd>{count('active', 'ending')}</dd></div>
          <div><dt>Received this month</dt><dd>{rupees(thisMonth.reduce((sum, payment) => sum + Number(payment.amount ?? 0), 0))}</dd></div>
          <div><dt>Need to renew</dt><dd>{count('ending', 'used')}</dd></div>
          <div><dt>Expired</dt><dd>{count('expired')}</dd></div>
        </dl>

        {review.length > 0 && (
          <section className="review" aria-labelledby="review-heading">
            <h2 id="review-heading">{review.length === 1 ? '1 payment needs' : `${review.length} payments need`} your help</h2>
            <ul>
              {review.map((payment) => (
                <li key={payment.id}>
                  <span><strong>{payment.name || payment.email || 'Unknown payer'}</strong> paid {payment.amount === null ? 'an unknown amount' : rupees(Number(payment.amount))} on {date(payment.paidAt)}. {payment.reason}.</span>
                  <button className="button button--quiet" onClick={() => setEditing(payment)}>Match to a pass</button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="tools">
          <div className="switch" role="group" aria-label="Show">
            <button aria-pressed={tab === 'students'} onClick={() => setTab('students')}>Students</button>
            <button aria-pressed={tab === 'payments'} onClick={() => setTab('payments')}>Payments</button>
          </div>
          <input type="search" aria-label="Search" placeholder="Name, email or phone" value={query} onChange={(event) => setQuery(event.target.value)} />
          {tab === 'students' && (
            <div className="filters" role="group" aria-label="Filter students">
              {FILTERS.map(([label], index) => (
                <button key={label} aria-pressed={filter === index} onClick={() => setFilter(index)}>{label}</button>
              ))}
            </div>
          )}
        </div>

        {tab === 'students' ? (
          <table>
            <thead><tr><th>Student</th><th>Pass</th><th>Status</th><th>Remaining</th><th className="number">Total paid</th></tr></thead>
            <tbody>
              {shownStudents.map(({ student, pass, state }) => {
                const open = openId === student.id
                const paid = recorded.filter((payment) => payment.studentId === student.id)
                return (
                  <Fragment key={student.id}>
                    <tr className={open ? 'is-open' : undefined}>
                      <td>
                        <button className="person" aria-expanded={open} onClick={() => setOpenId(open ? null : student.id)}>
                          <strong>{student.name || student.email}</strong><span>{student.phone || student.email}</span>
                        </button>
                      </td>
                      <td data-label="Pass">{pass ? PLANS[pass.plan].label : 'None'}</td>
                      <td data-label="Status"><span className={`state state--${state}`}>{STATES[state]}</span></td>
                      <td data-label="Remaining">{detail(pass, state, today)}</td>
                      <td data-label="Total paid" className="number">{rupees(paid.reduce((sum, payment) => sum + Number(payment.amount ?? 0), 0))}</td>
                    </tr>
                    {open && <tr className="more"><td colSpan={5}><StudentDetail student={student} payments={paid} today={today} onRenew={() => setEditing(student)} /></td></tr>}
                  </Fragment>
                )
              })}
              {shownStudents.length === 0 && (
                <tr><td colSpan={5} className="empty">{data.students.length ? 'No students match.' : 'No students yet. They appear here after their first payment.'}</td></tr>
              )}
            </tbody>
          </table>
        ) : (
          <table>
            <thead><tr><th>Paid by</th><th>Date</th><th>Pass</th><th>Method</th><th className="number">Amount</th></tr></thead>
            <tbody>
              {shownPayments.map((payment) => (
                <tr key={payment.id}>
                  <td><span className="person"><strong>{payment.name || payment.email || 'Unknown payer'}</strong><span>{payment.email}</span></span></td>
                  <td data-label="Date">{date(payment.paidAt)}</td>
                  <td data-label="Pass">{payment.status === 'NEEDS_REVIEW' ? <span className="state state--ending">Needs review</span> : payment.plan && PLANS[payment.plan].label}</td>
                  <td data-label="Method">{SOURCES[payment.source]}{payment.transactionId && <small> {payment.transactionId}</small>}</td>
                  <td data-label="Amount" className="number">{payment.amount === null ? 'Unknown' : rupees(Number(payment.amount))}</td>
                </tr>
              ))}
              {shownPayments.length === 0 && <tr><td colSpan={5} className="empty">{data.payments.length ? 'No payments match.' : 'No payments yet.'}</td></tr>}
            </tbody>
          </table>
        )}
      </main>

      {editing && <PaymentForm from={editing} today={today} onClose={() => setEditing(null)} />}
    </>
  )
}

function StudentDetail({ student, payments, today, onRenew }: { student: Student; payments: Payment[]; today: string; onRenew: () => void }) {
  const [pending, start] = useTransition()
  const [message, setMessage] = useState('')
  const change = (pass: Pass, delta: 1 | -1) => start(async () => setMessage((await adjustClasses(pass.id, delta)).message ?? ''))
  const whatsapp = student.phone?.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')

  return (
    <div className="detail">
      <div>
        <h3>Contact</h3>
        <p><a href={`mailto:${student.email}`}>{student.email}</a></p>
        {whatsapp && <p><a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer">WhatsApp {student.phone}</a></p>}
        <button className="button button--quiet" onClick={onRenew}>Record a renewal</button>
      </div>
      <div>
        <h3>Passes</h3>
        <ul>
          {student.passes.map((pass) => {
            const state = passState(pass, today)
            const total = PLANS[pass.plan].classes
            return (
              <li key={pass.id}>
                <strong>{PLANS[pass.plan].label}</strong> {date(pass.start)} to {date(pass.end)}
                {total !== null && state !== 'expired' && (
                  <span className="counter">
                    {pass.classesLeft} of {total} left
                    <button disabled={pending || pass.classesLeft === 0} onClick={() => change(pass, -1)}>Use a class</button>
                    <button disabled={pending || pass.classesLeft === total} onClick={() => change(pass, 1)}>Undo</button>
                  </span>
                )}
              </li>
            )
          })}
          {student.passes.length === 0 && <li>None yet</li>}
        </ul>
        <p role="alert" className="form-message">{message}</p>
      </div>
      <div>
        <h3>Payments</h3>
        <ul>
          {payments.map((payment) => <li key={payment.id}><strong>{rupees(Number(payment.amount ?? 0))}</strong> {date(payment.paidAt)}, {SOURCES[payment.source]}</li>)}
          {payments.length === 0 && <li>None yet</li>}
        </ul>
      </div>
    </div>
  )
}

function PaymentForm({ from, today, onClose }: { from: Payment | Student | 'new'; today: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [state, action, pending] = useActionState(recordPayment, {})
  const person = from === 'new' ? null : from
  const waiting = person && 'paidAt' in person ? person : null
  const lastPlan = person && 'passes' in person ? person.passes[0]?.plan : undefined
  const [plan, setPlan] = useState<Plan | ''>(waiting?.plan ?? lastPlan ?? '')
  const [amount, setAmount] = useState(waiting?.amount != null ? String(waiting.amount) : plan ? String(PLANS[plan].price) : '')

  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => { if (state.ok) dialog.current?.close() }, [state])

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="payment-heading">
      {/* onSubmit rather than action, so a rejected form keeps what was typed */}
      <form onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); startTransition(() => action(form)) }}>
        <h2 id="payment-heading">{waiting ? 'Match to a pass' : lastPlan ? 'Record a renewal' : 'Record a payment'}</h2>
        {waiting && <input type="hidden" name="paymentId" value={waiting.id} />}
        <label>Name<input name="name" defaultValue={person?.name ?? ''} autoComplete="off" required /></label>
        <label>Email<input name="email" type="email" defaultValue={person?.email ?? ''} autoComplete="off" required /></label>
        <label>Phone<input name="phone" type="tel" defaultValue={person?.phone ?? ''} autoComplete="off" /></label>
        <label>Pass
          <select name="plan" value={plan} required onChange={(event) => {
            const next = event.target.value as Plan
            setPlan(next)
            if (!waiting) setAmount(String(PLANS[next].price))
          }}>
            <option value="" disabled>Choose a pass</option>
            {Object.entries(PLANS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <div className="pair">
          <label>Amount (₹)<input name="amount" type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
          <label>Paid on<input name="paidOn" type="date" max={today} defaultValue={waiting ? studioDay(waiting.paidAt) : today} readOnly={Boolean(waiting)} required /></label>
        </div>
        {waiting ? <input type="hidden" name="source" value={waiting.source} /> : (
          <label>Paid by
            <select name="source" defaultValue="UPI">{Object.entries(SOURCES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
          </label>
        )}
        <p role="alert" className="form-message">{state.message}</p>
        <div className="actions">
          <button type="button" className="plain" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="button" disabled={pending}>{pending ? 'Saving…' : 'Save payment'}</button>
        </div>
      </form>
    </dialog>
  )
}
