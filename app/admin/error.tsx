'use client'

export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <main className="sign-in">
      <h1>The dashboard couldn’t load</h1>
      <p>The database didn’t respond as expected. Your records are not affected.</p>
      <button className="button" onClick={reset}>Try again</button>
    </main>
  )
}
