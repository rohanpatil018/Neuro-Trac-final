import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { describe, expect, it } from 'vitest'
import { extractErrorMessage } from './client'

function makeAxiosError(status: number, data: unknown): AxiosError {
  return new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_REQUEST',
    {} as InternalAxiosRequestConfig,
    {},
    { status, statusText: '', headers: {}, config: {} as InternalAxiosRequestConfig, data },
  )
}

describe('extractErrorMessage', () => {
  it('reads FastAPI string detail', () => {
    expect(extractErrorMessage(makeAxiosError(403, { detail: 'Consent is required' }))).toBe(
      'Consent is required',
    )
  })

  it('joins FastAPI validation error arrays', () => {
    const err = makeAxiosError(422, { detail: [{ msg: 'Field required' }, { msg: 'Invalid type' }] })
    expect(extractErrorMessage(err)).toBe('Field required; Invalid type')
  })

  it('falls back to HTTP status for empty or non-JSON bodies', () => {
    expect(extractErrorMessage(makeAxiosError(500, {}))).toBe('Request failed (HTTP 500)')
    expect(extractErrorMessage(makeAxiosError(502, 'Bad Gateway'))).toBe('Bad Gateway')
  })
})
