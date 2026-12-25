import type { HistoryItem, ReportResponse } from '../types/api'
import { http } from './http'

export async function fetchParticipantReport(
  participant: string,
  token?: string | null,
): Promise<ReportResponse> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  const { data } = await http.get<ReportResponse>(`/api/report/${encodeURIComponent(participant)}`, {
    headers,
  })
  return data
}

export async function fetchParticipantSessions(
  participant: string,
  token?: string | null,
): Promise<HistoryItem[]> {
  const report = await fetchParticipantReport(participant, token)
  return report.history
}
