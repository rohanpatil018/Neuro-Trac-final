export type Role = 'participant' | 'researcher' | 'admin'
export type BackendRole = 'participant' | 'researcher'

export interface UserPublic {
  id: number
  email: string
  role: Role
}

export interface TokenResponse {
  access_token: string
  token_type: string
  user: UserPublic
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  email: string
  password: string
  role?: BackendRole
}

export interface ResearcherSendCodeResponse {
  message: string
}

export interface ResearcherVerifyCodePayload {
  email: string
  password: string
  code: string
}

export interface ForgotPasswordPayload {
  email: string
}

export interface ResetPasswordPayload {
  token: string
  new_password: string
}
