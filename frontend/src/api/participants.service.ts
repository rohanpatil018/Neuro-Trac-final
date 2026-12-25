import type { DeleteResponse } from '../types/api'
import type { ServiceResult } from '../types/service'
import { http, unavailableResult } from './http'

export interface ParticipantSummary {
  participant_id: string
  session_count: number
  modules_present: string[]
  latest_ts: number | null
}

export async function deleteParticipant(
  participant: string,
  token?: string | null,
): Promise<DeleteResponse> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  const { data } = await http.delete<DeleteResponse>(
    `/api/participant/${encodeURIComponent(participant)}`,
    { headers },
  )
  return data
}

export async function listParticipants(): Promise<ServiceResult<ParticipantSummary[]>> {
  return unavailableResult(
    'Participant directory endpoint (GET /api/participants) is not yet available on the backend.',
  )
}
