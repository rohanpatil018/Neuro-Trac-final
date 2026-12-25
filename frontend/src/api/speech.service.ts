import type { SessionResult } from '../types/api'
import type { SpeechBiomarkers } from '../types/biomarkers'
import type { ServiceResult } from '../types/service'
import { http, unavailableResult } from './http'

export async function submitSpeech(
  participant: string,
  consent: boolean,
  audioWav: ArrayBuffer,
  token?: string | null,
): Promise<SessionResult> {
  const headers: Record<string, string> = { 'Content-Type': 'audio/wav' }
  if (token) headers.Authorization = `Bearer ${token}`
  const { data } = await http.post<SessionResult>('/api/speech', audioWav, {
    params: { participant, consent },
    headers,
  })
  return data
}

export async function getExtendedSpeechBiomarkers(
  _participant: string,
): Promise<ServiceResult<SpeechBiomarkers>> {
  return unavailableResult(
    'Extended speech biomarkers (MFCC, jitter, shimmer, HNR, transcript) are scheduled for backend module upgrade.',
  )
}
