import { loadDashboard } from '@/lib/admin/data'
import { currentAdmin, isPreview } from '@/lib/admin/session'
import { todayYmdInKolkata } from '@/lib/memberships/from-zoho-payment'
import { Dashboard } from './dashboard'
import { SignIn } from './sign-in'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const admin = await currentAdmin()
  if (!admin) return <SignIn />
  const today = todayYmdInKolkata()
  return <Dashboard data={await loadDashboard(today)} today={today} preview={isPreview()} />
}
