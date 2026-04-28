export const RDF_NS    = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
export const XSD_NS    = 'http://www.w3.org/2001/XMLSchema#'
export const SCHEMA_NS = 'https://schema.org/'
export const WGS84_NS  = 'http://www.w3.org/2003/01/geo/wgs84_pos#'
export const CDT_NS    = 'https://w3id.org/cdt/'
export const METEO_NS  = 'http://localhost:3000/vocab#'

export const METEO_TERMS = {
  WeatherStation:    'WeatherStation',
  WeatherNetwork:    'WeatherNetwork',
  country:           'country',
  temperature:       'temperature',
  windSpeed:         'windSpeed',
  precipitation:     'precipitation',
  pressure:          'pressure',
  // inserted by the client after SI normalisation
  temperatureSI:     'temperatureSI',
  windSpeedSI:       'windSpeedSI',
  precipitationSI:   'precipitationSI',
  pressureSI:        'pressureSI',
  // computed and stored on the network node
  averageTemperature: 'averageTemperature',
} as const

// UCUM codes for SI base units of each measured quantity
export const SI_UNITS = {
  temperature:   'K',
  windSpeed:     'm/s',
  precipitation: 'm',
  pressure:      'Pa',
} as const

export const NETWORK_IRI = 'http://localhost:3000/network/global'

// Documents served by server.ts — Islamabad is built in code, no file for it
export const STATION_URLS = [
  'http://localhost:3000/station-paris.ttl',
  'http://localhost:3000/station-denver.ttl',
  'http://localhost:3000/station-london.ttl',
] as const