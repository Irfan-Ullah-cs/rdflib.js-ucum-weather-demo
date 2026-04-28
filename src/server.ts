import express from 'express'
import path from 'path'
import { STATION_URLS } from './vocab'
import { ISLAMABAD_IRI, buildIslamabadTurtle } from './islamabad-data'

const PORT     = 3_000
const DATA_DIR = path.join(__dirname, '../data')
const app      = express()

app.use(
  express.static(DATA_DIR, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.ttl')) {
        res.setHeader('Content-Type', 'text/turtle; charset=utf-8')
      }
    },
  })
)

// Islamabad has no static file — data comes from islamabad-data.ts
// so the IRI is dereferenceable without a file on disk
app.get('/station/islamabad', (_req, res) => {
  res.setHeader('Content-Type', 'text/turtle; charset=utf-8')
  res.send(buildIslamabadTurtle())
})

app.listen(PORT, () => {
  console.log(`\nserver running at http://localhost:${PORT}\n`)
  for (const url of STATION_URLS) {
    console.log(`  ${url}`)
  }
  console.log(`  ${ISLAMABAD_IRI}  (dynamic)\n`)
  console.log('leave this terminal open, then run the client in a second terminal\n')
})