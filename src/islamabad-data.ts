// Single source of truth for the Islamabad station.
// Server imports buildIslamabadTurtle to respond to HTTP requests.
// Client imports ISLAMABAD to build the same triples in the store.
// Keeping both in sync without duplicating values.

export const ISLAMABAD_IRI = 'http://localhost:3000/station/islamabad'

export const ISLAMABAD = {
  name:          'Pakistan Meteorological Department Islamabad',
  country:       'Pakistan',
  lat:           '33.7215',
  long:          '73.0433',
  temperature:   '32.0 Cel',
  windSpeed:     '14 km/h',
  precipitation: '0.8 mm',
  pressure:      '1002.5 hPa',
} as const

export function buildIslamabadTurtle(): string {
  return `@prefix meteo:  <http://localhost:3000/vocab#> .
@prefix cdt:    <https://w3id.org/cdt/> .
@prefix xsd:    <http://www.w3.org/2001/XMLSchema#> .
@prefix rdf:    <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix schema: <https://schema.org/> .
@prefix wgs84:  <http://www.w3.org/2003/01/geo/wgs84_pos#> .

<${ISLAMABAD_IRI}>
    rdf:type              meteo:WeatherStation ;
    schema:name           "${ISLAMABAD.name}" ;
    meteo:country         "${ISLAMABAD.country}" ;
    wgs84:lat             "${ISLAMABAD.lat}"^^xsd:decimal ;
    wgs84:long            "${ISLAMABAD.long}"^^xsd:decimal ;
    meteo:temperature     "${ISLAMABAD.temperature}"^^cdt:ucum ;
    meteo:windSpeed       "${ISLAMABAD.windSpeed}"^^cdt:ucum ;
    meteo:precipitation   "${ISLAMABAD.precipitation}"^^cdt:ucum ;
    meteo:pressure        "${ISLAMABAD.pressure}"^^cdt:ucum .
`
}
