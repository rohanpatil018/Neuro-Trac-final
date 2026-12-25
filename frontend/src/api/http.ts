import axios from 'axios'
import { env } from '../config/env'
import type { ServiceResult } from '../types/service'

export const http = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 120_000,
})

type TokenGetter = () => string | null
type UnauthorizedHandler = () => void

let getToken: TokenGetter = () => null
let onUnauthorized: UnauthorizedHandler | null = null

export function configureHttpAuth(getter: TokenGetter, unauthorizedHandler?: UnauthorizedHandler): void {
  getToken = getter
  onUnauthorized = unauthorizedHandler ?? null
}

http.interceptors.request.use((config) => {
  const token = getToken()
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && onUnauthorized) {
      const url = error.config?.url ?? ''
      if (!url.includes('/api/auth/login') && !url.includes('/api/auth/register')) {
        onUnauthorized()
      }
    }
    return Promise.reject(error)
  },
)

export function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { detail?: unknown } | string | undefined
    if (data && typeof data === 'object' && 'detail' in data) {
      const detail = data.detail
      if (typeof detail === 'string' && detail.trim()) return detail
      if (Array.isArray(detail)) {
        const messages = detail
          .map((item) => (item && typeof item === 'object' && 'msg' in item ? String(item.msg) : ''))
          .filter(Boolean)
        if (messages.length > 0) return messages.join('; ')
      }
    }
    if (typeof data === 'string' && data.trim() && data.length < 240) {
      return data.trim()
    }
    if (err.response?.status) {
      return `Request failed (HTTP ${err.response.status})`
    }
    if (err.message) {
      return err.message
    }
  }
  if (err instanceof Error) return err.message
  return 'Unexpected error communicating with the API.'
}

export function unavailableResult<T>(reason: string): ServiceResult<T> {
  return { status: 'unavailable', reason }
}
