import 'cross-fetch/polyfill'
import * as fs   from 'fs'
import * as path from 'path'
import * as rdflib from 'rdflib'
import {
  createCdtStore,
  UCUMOperations,
  CDT_IRIS,
} from 'rdflib.js-ucum'
import {
  RDF_NS, XSD_NS, SCHEMA_NS, WGS84_NS, METEO_NS,
  METEO_TERMS, STATION_URLS, SI_UNITS, NETWORK_IRI,
} from './vocab'
import { ISLAMABAD, ISLAMABAD_IRI } from './islamabad-data'

function serializeToTurtle(store: any): Promise<string> {
  return new Promise((resolve, reject) => {
    ;(rdflib as any).serialize(null, store, null, 'text/turtle', (err: any, result: string) => {
      if (err) reject(err)
      else resolve(result ?? '')
    })
  })
}

// creates a throwaway store from a list of statements so we can serialize
// a single named graph without pulling in unrelated triples
async function serializeStatements(statements: any[]): Promise<string> {
  const tmp = new (rdflib as any).Store()
  for (const st of statements) {
    tmp.add(st.subject, st.predicate, st.object)
  }
  return serializeToTurtle(tmp)
}

type StationRecord = {
  node:        any
  name:        string
  country:     string
  tempLit:     any
  windLit:     any
  precipLit:   any
  pressureLit: any
}

function readStations(store: any, RDF: any, SCHEMA: any, METEO: any): StationRecord[] {
  const nodes = store.each(null, RDF('type'), METEO(METEO_TERMS.WeatherStation))
  const records: StationRecord[] = []
  for (const node of nodes) {
    // store.any returns the actual Literal node, needed for CDT functions
    // store.anyValue just gives back the .value string, not useful for CDT ops
    const tempLit     = store.any(node, METEO(METEO_TERMS.temperature))
    const windLit     = store.any(node, METEO(METEO_TERMS.windSpeed))
    const precipLit   = store.any(node, METEO(METEO_TERMS.precipitation))
    const pressureLit = store.any(node, METEO(METEO_TERMS.pressure))
    if (!tempLit || !windLit || !precipLit || !pressureLit) continue
    records.push({
      node,
      name:    store.anyValue(node, SCHEMA('name'))              ?? node.value,
      country: store.anyValue(node, METEO(METEO_TERMS.country)) ?? '?',
      tempLit, windLit, precipLit, pressureLit,
    })
  }
  return records
}

async function main(): Promise<void> {
  const store   = createCdtStore(rdflib)
  // Fetcher tracks which URLs it has loaded; calling load() twice on the same URL is safe
  const fetcher = new (rdflib as any).Fetcher(store)
  // UCUMOperations wraps all CDT functions — one instance, rdflib passed once
  const ops     = new UCUMOperations(rdflib)

  const RDF    = rdflib.Namespace(RDF_NS)
  const XSD    = rdflib.Namespace(XSD_NS)
  const SCHEMA = rdflib.Namespace(SCHEMA_NS)
  const WGS84  = rdflib.Namespace(WGS84_NS)
  const METEO  = rdflib.Namespace(METEO_NS)

  const cdtType    = rdflib.namedNode(CDT_IRIS.ucum)
  const xsdDecimal = XSD('decimal')

  // Named graph IRIs for data we insert ourselves.
  // Using the station's own IRI as its graph IRI is a common Linked Data pattern.
  const ISLAMABAD_GRAPH = rdflib.sym(ISLAMABAD_IRI)
  const COMPUTED_GRAPH  = rdflib.sym('http://localhost:3000/computed')

  // fetch the 3 remote stations
  // rdflib stores each document's triples in a named graph whose IRI is the document URL
  // this is how the store can tell where any given triple came from
  console.log('\nloading station documents...\n')
  for (const url of STATION_URLS) {
    await fetcher.load(url)
    const n = store.statementsMatching(null, null, null, rdflib.sym(url)).length
    console.log(`  ${url.split('/').pop()}  —  ${n} data triples`)
  }
  console.log(`\nstore total: ${store.length} quads (rdflib adds provenance metadata per document)\n`)

  const records = readStations(store, RDF, SCHEMA, METEO)

  console.log('station readings (native units):\n')
  for (const r of records) {
    console.log(`${r.name} (${r.country})`)
    console.log(`  temperature   ${r.tempLit.value}`)
    console.log(`  wind          ${r.windLit.value}`)
    console.log(`  precipitation ${r.precipLit.value}`)
    console.log(`  pressure      ${r.pressureLit.value}`)
    console.log()
  }

  // ops.getValue converts without creating a new RDF node, useful just for display
  console.log('temperatures in Celsius:\n')
  for (const r of records) {
    const c = ops.getValue(r.tempLit, 'Cel')
    console.log(`  ${r.name.padEnd(42)} ${c?.toFixed(2).padStart(6)} °C  (${r.tempLit.value})`)
  }
  const sorted = [...records].sort((a, b) => ops.compare(a.tempLit, b.tempLit))
  console.log(`\n  hottest: ${sorted[sorted.length - 1].name}`)
  console.log(`  coldest: ${sorted[0].name}\n`)

  // a plain rdflib store would return nothing here — "90 km/h" !== "25 m/s" as strings
  // the CDT store overrides statementsMatching to compare by physical value instead
  const queryLit    = rdflib.literal('90 km/h', rdflib.namedNode(CDT_IRIS.ucum))
  const windMatches = store.statementsMatching(null, METEO(METEO_TERMS.windSpeed), queryLit)

  console.log('query: which station has wind equivalent to 90 km/h?\n')
  if (windMatches.length > 0) {
    for (const st of windMatches) {
      const name  = store.anyValue(st.subject, SCHEMA('name'))
      const inKmh = ops.getValue(st.object, 'km/h')
      console.log(`  ${name}  stored "${st.object.value}", equals ${inKmh?.toFixed(2)} km/h`)
    }
  } else {
    console.log('  no match')
  }
  console.log()

  console.log('commensurability checks:\n')
  const paris  = records.find(r => r.country === 'France')!
  const denver = records.find(r => r.country === 'United States')!
  const london = records.find(r => r.country === 'United Kingdom')!
  const checks: [string, boolean][] = [
    ['Paris wind (m/s) vs Denver wind ([mi_i]/h)',      ops.sameDimension(paris.windLit,   denver.windLit)],
    ['Paris temp (Cel) vs Denver temp ([degF])',         ops.sameDimension(paris.tempLit,   denver.tempLit)],
    ['London temp (Cel) vs London precip (mm)',          ops.sameDimension(london.tempLit,  london.precipLit)],
    ['Paris precip (mm) vs Denver precip ([in_i])',     ops.sameDimension(paris.precipLit, denver.precipLit)],
    ['Paris pressure (hPa) vs Denver pressure ([psi])', ops.sameDimension(paris.pressureLit, denver.pressureLit)],
  ]
  for (const [label, result] of checks) {
    console.log(`  ${result ? '✓' : '✗'}  ${label}`)
  }
  console.log()

  // insert Islamabad into its own named graph so it can be serialized separately later
  // the values come from islamabad-data.ts, the same file the server uses to respond to HTTP
  console.log('inserting Islamabad station...\n')
  const islamabadNode = rdflib.sym(ISLAMABAD_IRI)

  store.add(islamabadNode, RDF('type'),                      METEO(METEO_TERMS.WeatherStation),  ISLAMABAD_GRAPH)
  store.add(islamabadNode, SCHEMA('name'),                   rdflib.literal(ISLAMABAD.name),      ISLAMABAD_GRAPH)
  store.add(islamabadNode, METEO(METEO_TERMS.country),       rdflib.literal(ISLAMABAD.country),   ISLAMABAD_GRAPH)
  store.add(islamabadNode, WGS84('lat'),                     rdflib.literal(ISLAMABAD.lat,  xsdDecimal), ISLAMABAD_GRAPH)
  store.add(islamabadNode, WGS84('long'),                    rdflib.literal(ISLAMABAD.long, xsdDecimal), ISLAMABAD_GRAPH)
  store.add(islamabadNode, METEO(METEO_TERMS.temperature),   rdflib.literal(ISLAMABAD.temperature,   cdtType), ISLAMABAD_GRAPH)
  store.add(islamabadNode, METEO(METEO_TERMS.windSpeed),     rdflib.literal(ISLAMABAD.windSpeed,     cdtType), ISLAMABAD_GRAPH)
  store.add(islamabadNode, METEO(METEO_TERMS.precipitation), rdflib.literal(ISLAMABAD.precipitation, cdtType), ISLAMABAD_GRAPH)
  store.add(islamabadNode, METEO(METEO_TERMS.pressure),      rdflib.literal(ISLAMABAD.pressure,      cdtType), ISLAMABAD_GRAPH)

  // confirm the IRI is dereferenceable — the same triple that's in the store
  // is also available over HTTP from the server
  const httpCheck = await fetch(ISLAMABAD_IRI, { headers: { Accept: 'text/turtle' } })
  console.log(`  GET ${ISLAMABAD_IRI}  ${httpCheck.status} ${httpCheck.statusText}`)

  const allRecords = readStations(store, RDF, SCHEMA, METEO)
  console.log(`  store now has ${store.length} quads — ${allRecords.length} stations\n`)

  // show all stations including Islamabad in common units for easy comparison
  // ops.getValue converts at display time — stored values are untouched
  console.log('all stations normalised (°C / km/h / mm / hPa):\n')
  console.log(
    '  ' +
    'Station'.padEnd(46) +
    'Temp (°C)'.padEnd(12) +
    'Wind (km/h)'.padEnd(14) +
    'Precip (mm)'.padEnd(14) +
    'Pressure (hPa)'
  )
  console.log('  ' + '-'.repeat(100))
  for (const r of allRecords) {
    const temp     = ops.getValue(r.tempLit,     'Cel')
    const wind     = ops.getValue(r.windLit,     'km/h')
    const precip   = ops.getValue(r.precipLit,   'mm')
    const pressure = ops.getValue(r.pressureLit, 'hPa')
    console.log(
      '  ' +
      r.name.padEnd(46) +
      `${temp?.toFixed(2)}`.padEnd(12) +
      `${wind?.toFixed(2)}`.padEnd(14) +
      `${precip?.toFixed(2)}`.padEnd(14) +
      `${pressure?.toFixed(2)}`
    )
  }
  console.log()

  // ops.convert returns a new CDT Literal in the target unit
  // we store it under a separate predicate alongside the native reading
  console.log('SI normalisation (inserting *SI predicates):\n')
  for (const r of allRecords) {
    const tempSI   = ops.convert(r.tempLit,     SI_UNITS.temperature)
    const windSI   = ops.convert(r.windLit,     SI_UNITS.windSpeed)
    const precipSI = ops.convert(r.precipLit,   SI_UNITS.precipitation)
    const pressSI  = ops.convert(r.pressureLit, SI_UNITS.pressure)

    if (tempSI)   store.add(r.node, METEO(METEO_TERMS.temperatureSI),   tempSI,   COMPUTED_GRAPH)
    if (windSI)   store.add(r.node, METEO(METEO_TERMS.windSpeedSI),     windSI,   COMPUTED_GRAPH)
    if (precipSI) store.add(r.node, METEO(METEO_TERMS.precipitationSI), precipSI, COMPUTED_GRAPH)
    if (pressSI)  store.add(r.node, METEO(METEO_TERMS.pressureSI),      pressSI,  COMPUTED_GRAPH)

    console.log(`  ${r.name}`)
    console.log(`    temp   ${r.tempLit.value}  ->  ${tempSI?.value ?? 'failed'}`)
    console.log(`    wind   ${r.windLit.value}  ->  ${windSI?.value ?? 'failed'}`)
    console.log(`    precip ${r.precipLit.value}  ->  ${precipSI?.value ?? 'failed'}`)
    console.log(`    press  ${r.pressureLit.value}  ->  ${pressSI?.value ?? 'failed'}`)
    console.log()
  }

  // ops.add converts b to a's unit before summing, so mixing Fahrenheit and Celsius is fine
  // the result stays in the first operand's unit (Celsius) throughout the chain
  console.log('average temperature across all stations:\n')

  let sumLit: any = allRecords[0].tempLit
  for (let i = 1; i < allRecords.length; i++) {
    sumLit = ops.add(sumLit, allRecords[i].tempLit)
    if (!sumLit) throw new Error(`ops.add failed at index ${i}`)
  }
  const divisor = rdflib.literal(String(allRecords.length), XSD('integer'))
  const avgLit  = ops.divide(sumLit, divisor)
  if (!avgLit) throw new Error('ops.divide failed')

  console.log(`  stations : ${allRecords.map(r => r.country).join(', ')}`)
  console.log(`  sum      : ${sumLit.value}`)
  console.log(`  average  : ${avgLit.value}\n`)

  const networkNode = rdflib.sym(NETWORK_IRI)
  store.add(networkNode, RDF('type'),                           METEO(METEO_TERMS.WeatherNetwork), COMPUTED_GRAPH)
  store.add(networkNode, METEO(METEO_TERMS.averageTemperature), avgLit,                           COMPUTED_GRAPH)

  // serialize each named graph to its own file
  // output clearly shows what came from which source vs what was computed
  const outDir = path.join(__dirname, '../output')
  fs.mkdirSync(outDir, { recursive: true })

  console.log('serializing per named graph:\n')

  for (const url of STATION_URLS) {
    const sts      = store.statementsMatching(null, null, null, rdflib.sym(url))
    const filename = `graph-${url.split('/').pop()}`
    fs.writeFileSync(path.join(outDir, filename), await serializeStatements(sts), 'utf8')
    console.log(`  ${filename}  (${sts.length} triples)`)
  }

  const islamabadSts = store.statementsMatching(null, null, null, ISLAMABAD_GRAPH)
  fs.writeFileSync(path.join(outDir, 'graph-islamabad.ttl'), await serializeStatements(islamabadSts), 'utf8')
  console.log(`  graph-islamabad.ttl  (${islamabadSts.length} triples)`)

  const computedSts = store.statementsMatching(null, null, null, COMPUTED_GRAPH)
  fs.writeFileSync(path.join(outDir, 'computed.ttl'), await serializeStatements(computedSts), 'utf8')
  console.log(`  computed.ttl  (${computedSts.length} triples — SI normalisation + network average)\n`)
}

main().catch(err => {
  console.error('error:', err.message)
  process.exit(1)
})