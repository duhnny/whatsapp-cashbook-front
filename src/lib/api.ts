import type {
  ApiRoutes,
  CreateFinancialAccountRequestBody,
  CreateTransactionRequestBody,
  GetTransactionsSummaryRequestQuery,
  ListTransactionsRequestQuery,
  UpdateFinancialAccountRequestBody,
  UpdateTransactionRequestBody,
  UpdateUserRequestBody,
} from '@duhnny/whatsapp-cashbook-api'

import { API_BASE_URL } from './env'

type MethodKey<Path extends keyof ApiRoutes> = keyof ApiRoutes[Path] & string

type RouteQuery<Path extends keyof ApiRoutes, Method extends MethodKey<Path>> =
  ApiRoutes[Path][Method] extends { query: infer Q } ? Q : never

type RouteParams<Path extends keyof ApiRoutes, Method extends MethodKey<Path>> =
  ApiRoutes[Path][Method] extends { params: infer P } ? P : never

type RouteBody<Path extends keyof ApiRoutes, Method extends MethodKey<Path>> =
  ApiRoutes[Path][Method] extends { body: infer B } ? B : never

type RouteResponse<Path extends keyof ApiRoutes, Method extends MethodKey<Path>> =
  ApiRoutes[Path][Method] extends { response: infer R } ? R : never

export interface ApiResponse<Path extends keyof ApiRoutes, Method extends MethodKey<Path>> {
  status: number
  body: RouteResponse<Path, Method>
}

/**
 * Serializes a query object the way the backend's `qs` parser expects it:
 * arrays as repeated keys (`categories=a&categories=b`), nested objects as
 * bracket keys (`dates[kind]=between&dates[start]=…`).
 */
function encodeQuery(input: Record<string, unknown>): string {
  const parts: string[] = []

  const walk = (prefix: string, value: unknown) => {
    if (value === undefined || value === null) {
      return
    }
    if (Array.isArray(value)) {
      value.forEach((item) => walk(`${prefix}[]`, item))
      return
    }
    if (value instanceof Date) {
      parts.push(`${prefix}=${encodeURIComponent(value.toISOString())}`)
      return
    }
    if (typeof value === 'object') {
      Object.entries(value).forEach(([key, item]) => walk(`${prefix}[${key}]`, item))
      return
    }
    parts.push(`${prefix}=${encodeURIComponent(String(value))}`)
  }

  Object.entries(input).forEach(([key, value]) => walk(key, value))

  return parts.length > 0 ? `?${parts.join('&')}` : ''
}

/**
 * Calls a backend route from @duhnny/whatsapp-cashbook-api.
 *
 * The backend answers with a result envelope: `{ _tag: "ok", value }` on success
 * and `{ _tag: "err", error }` with a matching HTTP status code on failure.
 * Auth is a Clerk session JWT sent as a Bearer token (the backend reads it from
 * the Authorization header for cross-origin requests).
 */
async function callApi<Path extends keyof ApiRoutes, Method extends MethodKey<Path>>(
  path: Path,
  options: {
    method: Method
    params?: RouteParams<Path, Method>
    body?: RouteBody<Path, Method>
    query?: RouteQuery<Path, Method>
    token: string | null
  },
): Promise<ApiResponse<Path, Method>> {
  let resolvedPath = path as string

  if (options.params) {
    for (const [key, value] of Object.entries(options.params)) {
      resolvedPath = resolvedPath.replace(`:${key}`, String(value))
    }
  }

  const query = options.query ? encodeQuery(options.query as Record<string, unknown>) : ''

  const response = await fetch(`${API_BASE_URL}${resolvedPath}${query}`, {
    method: options.method,
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })

  const body = (await response.json().catch(() => null)) as RouteResponse<Path, Method>

  return { status: response.status, body }
}

/**
 * POST /auth/whatsapp-verification
 *
 * Sends (or re-sends) the WhatsApp confirmation message. When the user has
 * already replied "SIM", the backend answers `alreadyVerified: true` instead of
 * sending anything, which doubles as our verification status check.
 *
 * The wire body is a JSON number; the backend coerces it with
 * `z.coerce.bigint()` (see src/schemas/auth.ts in the backend repo).
 */
export const requestWhatsappVerification = (token: string | null, phoneDigits: string) =>
  callApi('/auth/whatsapp-verification', {
    method: 'POST',
    body: { phone: Number(phoneDigits) },
    token,
  })

export const getTransactionsSummary = (token: string | null, query: GetTransactionsSummaryRequestQuery) =>
  callApi('/transactions/summary', {
    method: 'GET',
    query,
    token,
  })

export const listTransactions = (token: string | null, query: ListTransactionsRequestQuery) =>
  callApi('/transactions', {
    method: 'GET',
    query,
    token,
  })

/**
 * GET /auth/whatsapp-verification
 *
 * Live check of the user's verification status straight from the database.
 * Unlike the POST below, this has no side effects — it never sends a WhatsApp
 * message — so it is safe to call on every dashboard mount. It replaces the
 * cached sessionStorage flag that used to gate /dashboard.
 */
export const getUserWhatsappVerification = (token: string | null) =>
  callApi('/auth/whatsapp-verification', {
    method: 'GET',
    token,
  })

/**
 * POST /transactions
 *
 * Creates a new transaction. `timestamp` is optional — when omitted the backend
 * uses the current time.
 */
export const createTransaction = (token: string | null, body: CreateTransactionRequestBody) =>
  callApi('/transactions', {
    method: 'POST',
    body,
    token,
  })

/**
 * PUT /transactions/:id
 *
 * Updates a transaction. All body fields are optional — send only what changed.
 * The `id` is sent as a URL path parameter.
 */
export const updateTransaction = (
  token: string | null,
  { id, body }: { id: number; body: UpdateTransactionRequestBody },
) =>
  callApi('/transactions/:id', {
    method: 'PUT',
    params: { id },
    body,
    token,
  })

/**
 * DELETE /transactions/:id
 *
 * Deletes a transaction. Returns `{ success: true, message }`.
 * The `id` is sent as a URL path parameter.
 */
export const deleteTransaction = (token: string | null, { id }: { id: number }) =>
  callApi('/transactions/:id', {
    method: 'DELETE',
    params: { id },
    token,
  })

/**
 * GET /financialAccounts
 *
 * List all financial accounts the user has access to.
 */
export const listFinancialAccounts = (token: string | null) =>
  callApi('/financialAccounts', {
    method: 'GET',
    token,
  })

/**
 * POST /financialAccounts
 *
 * Creates a new financial account. `description` is optional: if omitted
 * the backend sets it to null.
 */
export const createFinancialAccount = (token: string | null, body: CreateFinancialAccountRequestBody) =>
  callApi('/financialAccounts', {
    method: 'POST',
    body,
    token,
  })

/**
 * PUT /financialAccounts/:id
 *
 * Updates a financial account. All body fields are optional — send only what changed.
 * The `id` is sent as a URL path parameter.
 */
export const updateFinancialAccount = (
  token: string | null,
  { id, body }: { id: number; body: UpdateFinancialAccountRequestBody },
) =>
  callApi('/financialAccounts/:id', {
    method: 'PUT',
    params: { id },
    body,
    token,
  })

/**
 * DELETE /financialAccounts/:id
 *
 * Deletes a financial account and every transaction in it. Returns the deleted
 * account. The `id` is sent as a URL path parameter.
 */
export const deleteFinancialAccount = (token: string | null, { id }: { id: number }) =>
  callApi('/financialAccounts/:id', {
    method: 'DELETE',
    params: { id },
    token,
  })

/**
 * GET /users/me
 *
 * Returns the signed-in user's profile, including `defaultFinancialAccountId`.
 */
export const getMe = (token: string | null) =>
  callApi('/users/me', {
    method: 'GET',
    token,
  })

/**
 * PUT /users/me
 *
 * Updates the signed-in user's profile. Currently only
 * `defaultFinancialAccountId` (set to a number, or null to clear it).
 */
export const updateMe = (token: string | null, body: UpdateUserRequestBody) =>
  callApi('/users/me', {
    method: 'PUT',
    body,
    token,
  })
