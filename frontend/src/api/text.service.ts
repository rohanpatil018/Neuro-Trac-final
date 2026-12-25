import type { SessionResult, TypingPayload } from '../types/api'
import type { TextBiomarkers } from '../types/biomarkers'
import type { ServiceResult } from '../types/service'
import { http, unavailableResult } from './http'

export async function submitText(
  payload: TypingPayload,
  token?: string | null,
): Promise<SessionResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const { data } = await http.post<SessionResult>('/api/text', payload, { headers })
  return data
}

export async function getExtendedTextBiomarkers(
  _participant: string,
): Promise<ServiceResult<TextBiomarkers>> {
  return unavailableResult(
    'Extended linguistic biomarkers (TTR, syntactic depth, verb-noun ratio, content word ratio) are scheduled for backend module upgrade.',
  )
}
