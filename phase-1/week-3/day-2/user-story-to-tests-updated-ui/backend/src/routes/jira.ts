import express from 'express'
import { z } from 'zod'
import { JiraClient, JiraError, isJiraEnabled } from '../jira/jiraClient'
import { createXrayImport, getXrayImportStatus, isXrayEnabled, XrayError } from '../jira/xrayClient'

export const jiraRouter = express.Router()

const CredentialsSchema = z.object({
  email: z.string().trim().email('A valid email is required'),
  baseUrl: z.string().trim().min(1, 'Jira URL is required')
})

const StoriesSchema = CredentialsSchema.extend({
  projectKey: z.string().trim().min(1, 'Project key is required')
})

const XrayImportSchema = z.object({
  projectKey: z.string().trim().regex(/^[A-Za-z0-9_]+$/, 'A valid Jira project key is required'),
  requirementKey: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_]*-\d+$/, 'A valid Jira issue key is required').optional(),
  cases: z.array(z.object({
    id: z.string().min(1).max(100),
    title: z.string().trim().min(1).max(255),
    steps: z.array(z.string().trim().min(1).max(5000)).min(1).max(100),
    testData: z.string().max(5000).optional(),
    expectedResult: z.string().trim().min(1).max(10000),
    category: z.string().trim().min(1).max(100)
  })).min(1).max(50)
})

// Every Jira route is unavailable unless JIRA_API_KEY is configured
jiraRouter.use((_req, res, next) => {
  if (!isJiraEnabled()) {
    res.status(404).json({ error: 'Jira integration is not configured (JIRA_API_KEY missing in .env)' })
    return
  }
  next()
})

function handleError(res: express.Response, err: unknown) {
  if (err instanceof JiraError || err instanceof XrayError) {
    res.status(err.status >= 400 && err.status < 600 ? err.status : 502).json({ error: err.message })
    return
  }
  console.error('Jira route error:', err)
  res.status(500).json({ error: 'Unexpected error talking to Jira' })
}

function parse<T>(schema: z.ZodType<T>, body: unknown, res: express.Response): T | undefined {
  const result = schema.safeParse(body)
  if (!result.success) {
    res.status(400).json({ error: result.error.issues.map(i => i.message).join(', ') })
    return undefined
  }
  return result.data
}

/** Validate credentials and return the Jira user. */
jiraRouter.post('/connect', async (req, res) => {
  const creds = parse(CredentialsSchema, req.body, res)
  if (!creds) return
  try {
    const client = new JiraClient(creds)
    const me = await client.myself()
    res.json({ connected: true, baseUrl: client.url, user: { displayName: me.displayName, email: me.emailAddress } })
  } catch (err) {
    handleError(res, err)
  }
})

jiraRouter.post('/projects', async (req, res) => {
  const creds = parse(CredentialsSchema, req.body, res)
  if (!creds) return
  try {
    const projects = await new JiraClient(creds).listProjects()
    res.json({ projects })
  } catch (err) {
    handleError(res, err)
  }
})

jiraRouter.post('/stories', async (req, res) => {
  const body = parse(StoriesSchema, req.body, res)
  if (!body) return
  try {
    const stories = await new JiraClient(body).listStories(body.projectKey)
    res.json({ stories })
  } catch (err) {
    handleError(res, err)
  }
})

jiraRouter.post('/xray/import', async (req, res) => {
  if (!isXrayEnabled()) {
    res.status(503).json({ error: 'Xray Cloud is not configured. Set XRAY_CLIENT_ID and XRAY_CLIENT_SECRET in .env.' })
    return
  }

  const body = parse(XrayImportSchema, req.body, res)
  if (!body) return
  try {
    const result = await createXrayImport(body.projectKey, body.requirementKey, body.cases)
    res.json(result)
  } catch (err) {
    handleError(res, err)
  }
})

jiraRouter.get('/xray/import/:jobId', async (req, res) => {
  if (!isXrayEnabled()) {
    res.status(503).json({ error: 'Xray Cloud is not configured. Set XRAY_CLIENT_ID and XRAY_CLIENT_SECRET in .env.' })
    return
  }
  if (!/^[a-f0-9-]{20,64}$/i.test(req.params.jobId)) {
    res.status(400).json({ error: 'Invalid Xray import job ID' })
    return
  }

  try {
    res.json(await getXrayImportStatus(req.params.jobId))
  } catch (err) {
    handleError(res, err)
  }
})
