# weather-stations-rdf

A working example demonstrating [rdflib.js](https://github.com/linkeddata/rdflib.js) and [rdflib.js-ucum](https://github.com/Irfan-Ullah-cs/rdflib.js-ucum) in a realistic distributed data scenario.

---

## 1. The problem: distributed data with no shared unit system

The Semantic Web and Solid are built on a decentralised model. Each entity owns its IRI. It publishes its own RDF document at that URL. No central authority enforces a common format or a common unit system.

A client application that wants to reason across multiple independent publishers has to accept whatever those publishers chose. France follows metric. The United States follows imperial. The UK mixes both. Pakistan uses metric. None of these publishers has any reason to coordinate with the others.

This is not an edge case. It is the normal state of distributed data. The client cannot refuse data because of the unit. It has to handle whatever comes back.

---

## 2. How physical quantities are represented in RDF today

The established approach for physical quantities in RDF is [QUDT](https://qudt.org) (Quantities Units Dimensions and Types). A temperature reading from the Denver station would look like this in correct QUDT Turtle:

```turtle
<http://localhost:3000/station/denver>
    qudt:quantityValue [
        a qudt:QuantityValue ;
        qudt:hasUnit unit:DEG_F ;
        qudt:numericValue "75.2"^^xsd:float
    ] .
```

Three nodes just to express one measurement.

To compare this with Paris's temperature in rdflib.js a developer has to:

1. Traverse the blank node to reach the `QuantityValue`
2. Extract `numericValue` as a float
3. Extract `hasUnit` as a named node IRI
4. Look up the conversion factor for `unit:DEG_F` in the QUDT vocabulary
5. Apply the conversion manually in application code

QUDT defines conversion multipliers and offsets as RDF triples in its vocabulary. But it does not provide a runtime that does the conversion inside the store. The developer carries that burden in every query, every comparison and every calculation.

Querying the store for a physical value is not possible at all. There is no way to ask "which station has a temperature above 20 degrees Celsius" without fetching every value and filtering manually in application code.

---

## 3. What CDT literals are

CDT (Custom Datatypes) is a specification from the [LINDT project](https://ci.mines-stetienne.fr/lindt/v4/custom_datatypes.html) at MINES Saint-Étienne. It defines `cdt:ucum` as a datatype for self-contained physical quantities.

A temperature in CDT looks like this:

```turtle
meteo:temperature "75.2 [degF]"^^cdt:ucum .
```

One node. Value and unit together in one typed literal. No blank node traversal. No separate unit predicate.

The unit code follows [UCUM](https://ucum.org) (Unified Code for Units of Measure). UCUM is an international standard used in medicine science and engineering. Any publisher using UCUM codes produces data that is interoperable with any other CDT-aware system.

CDT does not replace QUDT. QUDT provides full ontological description of units and quantity kinds. CDT provides a compact literal form for publishing and exchanging physical quantities in distributed data.

---

## 4. What rdflib.js provides as the foundation

[rdflib.js](https://github.com/linkeddata/rdflib.js) was built for the Solid and Linked Data ecosystem. It is designed for exactly the distributed model described above.

**Fetcher** dereferences any IRI over HTTP. It parses the response automatically based on the Content-Type header. The triples land in the store with no extra code.

**Named graphs** preserve provenance. Each document's triples are stored under the document URL as a graph IRI. After merging three sources you can still ask where any given triple came from.

**The quad store** extends the classic triple model with a fourth element: the graph. Subject predicate object graph. This is what makes provenance possible after merging.

**The query API** works across all loaded documents simultaneously. `store.each()` finds all nodes matching a pattern. `store.any()` returns the first matching object. `store.statementsMatching()` returns full statements with optional graph scoping.

rdflib.js-ucum sits on top of this infrastructure. It does not replace any of it.

---

## 5. What rdflib.js-ucum adds

**`createCdtStore`** is the entry point. It wraps a standard rdflib Store. The rest of the API is unchanged.

**Physical-value store matching.** `statementsMatching` in a plain rdflib store compares literals as strings. `"90 km/h"` and `"25 m/s"` are different strings so a query for one will never find the other. In a CDT store both are converted to a common unit at query time for comparison only. The stored value is never modified. The query for `"90 km/h"` finds Paris's stored `"25 m/s"` and returns it exactly as it was inserted.

**`cdtValueIn`** extracts a numeric value from any CDT literal in any target unit. No manual conversion code. Used in two places: displaying all temperatures in Celsius for ranking, and producing a full normalised table showing every measurement from every station in the same units (°C / km/h / mm / hPa). The stored values are never touched. Paris stays as `"25 m/s"` in the store while the display shows `90.00 km/h`.

**`cdtCompare`** orders two CDT literals across incompatible units. Used here to rank the four stations by temperature with a single sort call.

**`cdtCommensurable`** checks whether two literals measure the same physical dimension. Useful before any operation that requires compatible units.

**`cdtConvert`** produces a new CDT Literal in a target unit. The result is a real rdflib Literal node. It can be inserted into the store serialized to Turtle and published over HTTP. Used here for SI normalisation across all four stations.

**`cdtAdd` and `cdtDivide`** perform arithmetic across mixed units. The average temperature across France the United States the United Kingdom and Pakistan is computed with no manual conversion anywhere in the application. `cdtAdd` converts to the first operand's unit before summing. The result stays in that unit throughout the chain.

All results are real rdflib Literal nodes with `cdt:ucum` as their datatype. They are first-class RDF values.

---

## 6. This example and what it mimics

This example mimics a real Linked Data architecture with four independent weather station publishers.

**Paris Denver London** are served as static Turtle files by an Express server. This mimics a real HTTP server publishing RDF documents at stable IRIs.

**Islamabad** has no file on disk. The server generates its Turtle response dynamically from a shared data module. This mimics a live sensor or API endpoint that produces RDF on demand. The IRI `http://localhost:3000/station/islamabad` is fully dereferenceable. Any external application fetching that URL gets valid Turtle back. This is proper Linked Data not just RDF in memory.

The client dereferences all four IRIs and merges the results into one CDT store. Named graphs preserve which triples came from which source even after merging. The 84 quads in the merged store include not just data triples but also HTTP metadata that rdflib records automatically per document.

The computed graph is kept separate from the source graphs. SI normalisation and network average are new knowledge derived from the merged data. They did not exist in any source document.

---

## 7. Running the example

This project lives inside the rdflib.js-ucum repository.

```bash
cd examples/weather-stations
npm install
```

Open two terminals inside `examples/weather-stations/`.

Terminal 1:
```bash
npm run server
```

Terminal 2:
```bash
npm run client
```

---

## 7b. Example: all stations normalised

After inserting Islamabad the client displays every measurement converted to common units. The stored values are never modified — conversion happens at display time via `cdtValueIn`.

```
all stations normalised (°C / km/h / mm / hPa):

  Station                                         Temp (°C)   Wind (km/h)   Precip (mm)   Pressure (hPa)
  ----------------------------------------------------------------------------------------------------
  Station Météo Paris-Montsouris                  12.50       90.00         3.20          1013.25
  NOAA Weather Station Denver                     24.00       30.58         3.30           839.78
  Met Office London Heathrow                       9.80       22.00         5.10          1008.00
  Pakistan Meteorological Department Islamabad    32.00       14.00         0.80          1002.50
```

Paris reported wind as `"25 m/s"^^cdt:ucum`. It appears here as `90.00 km/h`. The triple in the store is unchanged.
Denver reported temperature as `"75.2 [degF]"^^cdt:ucum`. It appears here as `24.00 °C`. Again the store is unchanged.

---

## 8. Output files

The client writes one file per named graph into `output/`. This separates source data from inserted data from computed data. A single flat serialization would lose all provenance information.

| File | Source | Triples |
|---|---|---|
| `graph-station-paris.ttl` | Fetched from Paris document | 9 |
| `graph-station-denver.ttl` | Fetched from Denver document | 9 |
| `graph-station-london.ttl` | Fetched from London document | 9 |
| `graph-islamabad.ttl` | Inserted in code by the client | 9 |
| `computed.ttl` | Derived by CDT arithmetic | 18 |

`computed.ttl` contains triples that did not exist in any source. SI-normalised readings for all four stations plus the network average temperature. These are new facts produced by the client.

The `output/` directory is not committed to version control.

---

## 9. References

| Resource | Link |
|---|---|
| rdflib.js | https://github.com/linkeddata/rdflib.js |
| rdflib.js-ucum | https://github.com/Irfan-Ullah-cs/rdflib.js-ucum |
| LINDT CDT v4 specification | https://ci.mines-stetienne.fr/lindt/v4/custom_datatypes.html |
| UCUM | https://ucum.org |
| QUDT | https://qudt.org |