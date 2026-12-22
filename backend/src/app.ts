import { timingSafeEqual } from 'node:crypto'
import express from 'express'
import { resorts } from './catalog.js'
import { listResorts } from './resorts.js'
import { downloadTrailMap } from './trail-maps.js'

const app = express()
app.disable('x-powered-by')

const frontendOrigin = process.env.FRONTEND_ORIGIN
if (frontendOrigin) {
  app.use('/api', (request, response, next) => {
    response.vary('Origin')
    if (request.get('origin') === frontendOrigin && request.method === 'GET') {
      response.set('Access-Control-Allow-Origin', frontendOrigin)
    }
    next()
  })
}

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' })
})

app.get('/api/resorts', async (_request, response) => {
  const data = await listResorts()
  if (data.some(item => item.report)) response.set('Vercel-CDN-Cache-Control', 's-maxage=300, stale-while-revalidate=300')
  response.json({ resorts: data })
})

app.get('/api/resorts/:slug', async (request, response) => {
  if (!resorts.some(resort => resort.slug === request.params.slug)) {
    response.status(404).json({ error: 'Estació no trobada' })
    return
  }
  const [resort] = await listResorts(request.params.slug)
  if (resort.report) response.set('Vercel-CDN-Cache-Control', 's-maxage=300, stale-while-revalidate=300')
  response.json({ resort })
})

app.get('/api/resorts/:slug/trail-map', downloadTrailMap)

app.post('/api/refresh', async (request, response) => {
  const secret = process.env.CRON_SECRET
  const actual = Buffer.from(request.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret ?? ''}`)
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    response.status(401).json({ error: 'No autoritzat' })
    return
  }
  const snapshots = await listResorts()
  const forecasts = snapshots.filter(resort => resort.weather && !resort.weatherStale).length
  const reports = snapshots.filter(resort => resort.report).length
  response.status(forecasts || reports ? 200 : 503).json({ activeForecasts: forecasts, activeReports: reports })
})

app.use((_request, response) => {
  response.status(404).json({ error: 'Ruta no trobada' })
})

export default app
