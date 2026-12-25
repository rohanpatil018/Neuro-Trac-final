import type { RagQueryRequest, RagQueryResponse, ShapContribution } from '../types/ai'
import type { ServiceResult } from '../types/service'
import { unavailableResult } from './http'

export async function getShapExplanations(
  _participant: string,
): Promise<ServiceResult<ShapContribution[]>> {
  return unavailableResult(
    'SHAP attributions are not available until an experimental ML classifier is trained and deployed.',
  )
}

export async function askRagAssistant(
  _payload: RagQueryRequest,
): Promise<ServiceResult<RagQueryResponse>> {
  return unavailableResult(
    'RAG / AI Research Assistant endpoint (POST /api/rag/ask) is not yet connected on the backend.',
  )
}
