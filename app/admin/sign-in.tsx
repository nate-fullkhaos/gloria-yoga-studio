'use client'

import { useActionState } from 'react'
import { signIn } from './actions'

export function SignIn() {
  const [state, action, pending] = useActionState(signIn, {})
  return (
    <main className="sign-in">
      <h1>Studio admin</h1>
      <form action={action}>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="button" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
        <p role="alert" className="form-message">{state.message}</p>
      </form>
    </main>
  )
}
