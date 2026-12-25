import type {
  ForgotPasswordPayload,
  LoginPayload,
  RegisterPayload,
  ResearcherSendCodeResponse,
  ResearcherVerifyCodePayload,
  ResetPasswordPayload,
  TokenResponse,
  UserPublic,
} from '../types/auth'
import type { ServiceResult } from '../types/service'
import { http, unavailableResult } from './http'

export async function login(payload: LoginPayload): Promise<TokenResponse> {
  const { data } = await http.post<TokenResponse>('/api/auth/login', payload)
  return data
}

export async function register(payload: RegisterPayload): Promise<TokenResponse> {
  const { data } = await http.post<TokenResponse>('/api/auth/register', payload)
  return data
}

export async function sendResearcherCode(email: string): Promise<ResearcherSendCodeResponse> {
  const { data } = await http.post<ResearcherSendCodeResponse>('/api/auth/researcher/send-code', {
    email,
  })
  return data
}

export async function verifyResearcherCode(
  payload: ResearcherVerifyCodePayload,
): Promise<TokenResponse> {
  const { data } = await http.post<TokenResponse>('/api/auth/researcher/verify-code', payload)
  return data
}

export async function getMe(token?: string | null): Promise<UserPublic> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  const { data } = await http.get<UserPublic>('/api/auth/me', { headers })
  return data
}

export async function requestPasswordReset(
  _payload: ForgotPasswordPayload,
): Promise<ServiceResult<{ message: string }>> {
  return unavailableResult('Password reset endpoint is not yet connected on the backend.')
}

export async function confirmPasswordReset(
  _payload: ResetPasswordPayload,
): Promise<ServiceResult<{ message: string }>> {
  return unavailableResult('Password reset confirmation endpoint is not yet connected on the backend.')
}
