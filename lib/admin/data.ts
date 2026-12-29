import 'server-only'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { isPreview } from './session'
import { sampleData } from './sample'
import type { DashboardData } from './types'

export async function loadDashboard(today: string): Promise<DashboardData> {
  if (isPreview()) return sampleData(today)
  const { data, error } = await createSupabaseAdminClient().rpc('admin_dashboard')
  if (error) throw new Error(`Could not load the dashboard: ${error.message}`)
  return data as DashboardData
}
