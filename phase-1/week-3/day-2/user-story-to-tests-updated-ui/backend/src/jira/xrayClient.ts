export interface XrayTestCase {
  id: string
  title: string
  steps: string[]
  testData?: string
  expectedResult: string
  category: string
}

export interface XrayImportStatus {
  status: 'pending' | 'working' | 'failed' | 'successful' | 'partially_successful' | 'unsuccessful'
  result?: {
    issues?: Array<{ elementNumber: number; key: string; self?: string }>
    errors?: Array<{ elementNumber: number; errors: Record<string, unknown> }>
  }
}

export class XrayError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

const DEFAULT_XRAY_API_BASE_URL = 'https://xray.cloud.getxray.app'
const TOKEN_CACHE_MS = 23 * 60 * 60 * 1000

let cachedToken: { value: string; expiresAt: number } | null = null
let tokenRequest: Promise<string> | null = null

export function isXrayEnabled(): boolean {
  return Boolean(process.env.XRAY_CLIENT_ID?.trim() && process.env.XRAY_CLIENT_SECRET?.trim())
}

function getApiBaseUrl(): string {
  const configuredUrl = process.env.XRAY_API_BASE_URL?.trim() || DEFAULT_XRAY_API_BASE_URL
  try {
    const url = new URL(configuredUrl)
    if (url.protocol !== 'https:') throw new Error('HTTPS is required')
    return url.origin
  } catch {
    throw new XrayError('XRAY_API_BASE_URL must be a valid HTTPS URL', 500)
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers || {})
      },
      signal: AbortSignal.timeout(20_000)
    })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new XrayError(`Could not reach Xray Cloud: ${detail}`, 502)
  }

  const body = await response.text()
  if (!response.ok) {
    let detail = body.slice(0, 300)
    try {
      const parsed = JSON.parse(body)
      detail = parsed.error || parsed.message || detail
    } catch {
      // Keep the response text when Xray does not return JSON.
    }
    throw new XrayError(detail || `Xray returned HTTP ${response.status}`, response.status)
  }

  try {
    return JSON.parse(body) as T
  } catch {
    throw new XrayError('Xray returned an invalid JSON response', 502)
  }
}

async function authenticate(): Promise<string> {
  if (!isXrayEnabled()) {
    throw new XrayError('Xray Cloud is not configured. Set XRAY_CLIENT_ID and XRAY_CLIENT_SECRET in .env.', 503)
  }

  const token = await requestJson<unknown>('/api/v2/authenticate', {
    method: 'POST',
    body: JSON.stringify({
      client_id: process.env.XRAY_CLIENT_ID,
      client_secret: process.env.XRAY_CLIENT_SECRET
    })
  })

  if (typeof token !== 'string' || !token) {
    throw new XrayError('Xray authentication returned an invalid token', 502)
  }
  return token
}

async function getToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value
  if (!tokenRequest) {
    tokenRequest = authenticate()
      .then(value => {
        cachedToken = { value, expiresAt: Date.now() + TOKEN_CACHE_MS }
        return value
      })
      .finally(() => {
        tokenRequest = null
      })
  }
  return tokenRequest
}

export async function createXrayImport(
  projectKey: string,
  requirementKey: string | undefined,
  testCases: XrayTestCase[]
): Promise<{ jobId: string }> {
  const token = await getToken()
  const tests = testCases.map(testCase => ({
    testtype: 'Manual',
    fields: {
      project: { key: projectKey },
      summary: testCase.title,
      description: `Generated test case: ${testCase.id}\nCategory: ${testCase.category}`
    },
    steps: testCase.steps.map((action, index) => ({
      action,
      data: index === 0 ? testCase.testData || '' : '',
      result: index === testCase.steps.length - 1 ? testCase.expectedResult : ''
    })),
    ...(requirementKey
      ? {
          update: {
            issuelinks: [
              {
                add: {
                  type: { name: 'Test' },
                  outwardIssue: { key: requirementKey }
                }
              }
            ]
          }
        }
      : {})
  }))

  const result = await requestJson<{ jobId?: string }>(
    '/api/v2/import/test/bulk',
    { method: 'POST', body: JSON.stringify(tests) },
    token
  )

  if (!result.jobId) throw new XrayError('Xray did not return an import job ID', 502)
  return { jobId: result.jobId }
}

export async function getXrayImportStatus(jobId: string): Promise<XrayImportStatus> {
  const token = await getToken()
  return requestJson<XrayImportStatus>(
    `/api/v2/import/test/bulk/${encodeURIComponent(jobId)}/status`,
    {},
    token
  )
}
