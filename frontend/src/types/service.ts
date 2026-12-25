export type ServiceResult<T> =
  | { status: 'ok'; data: T; source: 'api' | 'preview' }
  | { status: 'unavailable'; reason: string }
