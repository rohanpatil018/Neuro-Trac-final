import type { SessionResult } from '../types/api'
import type { EyeBiomarkers } from '../types/biomarkers'
import type { ServiceResult } from '../types/service'
import { http, unavailableResult } from './http'

export async function submitEyes(
  participant: string,
  consent: boolean,
  videoBlob: Blob,
  token?: string | null,
  promptId?: string | null,
): Promise<SessionResult> {
  const headers: Record<string, string> = { 'Content-Type': 'video/webm' }
  if (token) headers.Authorization = `Bearer ${token}`
  const params: Record<string, string | boolean> = { participant, consent }
  if (promptId) params.prompt_id = promptId
  const { data } = await http.post<SessionResult>('/api/eyes', videoBlob, {
    params,
    headers,
  })
  return data
}

export async function getExtendedEyeBiomarkers(
  _participant: string,
): Promise<ServiceResult<EyeBiomarkers>> {
  return unavailableResult(
    'Extended eye biomarkers (gaze stability, fixations, saccades) are scheduled for backend module upgrade.',
  )
}
