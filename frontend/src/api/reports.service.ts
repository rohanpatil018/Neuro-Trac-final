import type { ReportResponse } from '../types/api'
import type { ServiceResult } from '../types/service'
import { http, unavailableResult } from './http'

export async function fetchReport(
  participant: string,
  token?: string | null,
): Promise<ReportResponse> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  const { data } = await http.get<ReportResponse>(`/api/report/${encodeURIComponent(participant)}`, {
    headers,
  })
  return data
}

export async function downloadReportPdf(_participant: string): Promise<ServiceResult<Blob>> {
  return unavailableResult('PDF report export endpoint is not yet connected on the backend.')
}
