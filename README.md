# SHEF Inspector

[Open SHEF Inspector](https://cosine-software.github.io/shef/) · [SHEF format field guide](https://cosine-software.github.io/shef/guide/)

A browser-based editor for hydrological station reports in the Standard Hydrometeorological Exchange Format (SHEF). Edit a report, inspect decoded observations, and click a reading or diagnostic to select its source. Processing is local to the browser; download your draft before closing the tab.

## Run locally

With Node.js 24 and npm:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm test` for the analyzer and editor tests, or `npm run build` to produce a static site in `dist/`.

## Publishing to GitHub Pages

From an up-to-date `main` checkout with write access to `origin`, run `npm ci`, `npm test`, then `npm run deploy`. This builds the static app and publishes `dist/` (including `.nojekyll` and license files) to the `gh-pages` branch. In repository **Settings → Pages**, the publishing source is **Deploy from a branch → gh-pages → / (root)**. Only the built site is published there; source and tests remain on `main`.

The homepage and field guide both include readable HTML without JavaScript. Their [sitemap](https://cosine-software.github.io/shef/sitemap.xml) can be submitted to Google Search Console or Bing Webmaster Tools for the published site. If the Pages URL changes, update the canonical URLs, preview-image URLs, structured data, sitemap, and associated tests.

## Editing

Choose **Load .shef file** to open a local report, or paste its contents directly into the editor. Opening a file replaces the current text; undo restores the previous draft. Files are read locally, not uploaded.

The full-width [CodeMirror 6](https://codemirror.net/) editor colors SHEF headers, station IDs, dates, controls, parameters, values, missing codes and comments. Line numbers, undo/redo, find/replace (Ctrl/⌘ F), and inline diagnostic underlines are available locally. Syntax checks appear directly beneath the editor only when the analyzer finds a problem. The checks, chart, map and reading index use the same plain text as the download. Selecting a notice, reading or chart point focuses and selects its source in the editor.

## Supported reports

Paste a single report or a bulletin containing several SHEF messages. The parser handles `.A` station observations, `.B` station roundups (including packed rows), `.E` regularly spaced series, revisions and numbered continuations. For example:

```text
.A  AMIT2  850305 /HP 1099.21/QS 2.33/LA 50.75/LS 2353.73
.B CHI 1020 /HG/PP
GUNI2 1.9/.20,RVRI2 3.5/.35
.END
.E KIDW1 1012 Z DH0300/HGIRG/DIH1/17.2/17.4/17.6
```

- Dates may be `MMDD`, `YYMMDD` or `YYYYMMDD`. An omitted zone means UTC, defaulting to noon; a local zone defaults to the end of the day. Short dates use the decoding date (§4.1.4). For historical replay call `analyzeShef(source, referenceDate)` rather than relying on today's date.
- Observations carry their reported local date/time and zone, UTC instant, transmitted and expanded parameter codes, units, qualifier and revision flag. `DU` selects units; values are **not** all converted to English. For example, `QS 2.33` in English units is 2.33 **kcfs**, not 2.33 cfs. Null slots do not produce observations; missing-value codes do. Encoded categorical and paired/vector data are preserved, not unpacked into database measurements.
- A `.B` header defines the columns, not the reporting stations. Each body station starts with the header defaults. `.END` is required. A `.E` message needs one parameter and a `DI` interval; null values consume a time slot. Observation time, relative date, creation date, duration, units and qualifier controls are supported.
- The first blocking diagnostic withholds the affected message, not subsequent messages. Select a diagnostic or reading to jump to its original text.

This is an editor and parser, not a SHEFOUT writer or a database poster. It uses the 2012 manual's built-in parameter definitions, not site-specific SHEFPARM files. Station registration, hydrological quality control, deduplication and replacement of posted data are not checked.

## Visual inspection

The editor opens with an [illustrative Great Lakes field report](src/examples/great-lakes.shef) containing two complete hourly stage series, a spot temperature and a precipitation roundup. **Reading trends** plots observations by UTC instant, regardless of whether they came from `.A`, `.B` or `.E`. Use the selector at the upper right of the chart to change station or parameter. The chart keeps unlike units, variable durations and forecast runs separate. The chart panel only appears for at least two comparable finite measurements at different times; encoded categories and vectors are left in the index. Explicit missing readings and skipped slots in a `.E` series are not interpolated. Click a point (or focus it and press Enter) to select the original value in the editor. Large series and observation lists are paged; the entire report is still parsed in memory.

**Observation units:** Below the editor, choose **Original** (as reported, default), **Metric (SI)**, or **U.S. customary** for the chart, station details, observation table and CSV. Metric mode uses each physical element’s metric unit from SHEF Table 1: for example, 1 ft of stage is 0.3048 m, 1 kcfs of flow is 28.316847 m³/s, and 68 °F is 20 °C. Conversions operate on decoded values, after precipitation scaling and trace handling. U.S. customary uses the SHEF English unit for each element (e.g., 1 m of stage becomes 3.2808399 ft and 20 °C becomes 68 °F). Values already in the selected system keep their precision; coded and missing values are not converted. Converted numbers are shown to at most eight significant digits. Switching back restores the original decoded precision. The editor and `.shef` download always retain the source text, including `DUS`/`DUE` controls.

**Station locations:** most IDs, including `AMIT2`, are lookup keys and carry no coordinates in the message. SHEF §4.1.2 also allows IDs of the form W/X/Y/Z + seven digits, with latitude and longitude encoded in tenths of degrees. The index shows coordinates for these IDs (e.g., `X3230986` → 32.3° N, 98.6° W). The **Station map** section appears when at least one decoded station has valid coordinates. Select a numbered marker or use the station menu to inspect its latest reading and jump to the source. Drag to pan; use the on-map +/− buttons, pinch, or scroll to zoom. With keyboard focus on the map, use the arrow keys to pan, +/− to zoom, and Home to fit the stations. **Station area** and **World** restore the preset views. Ordinary IDs stay in the index but are not guessed onto the map.

The station map automatically loads [OpenFreeMap](https://openfreemap.org/)'s Liberty style with [MapLibre GL JS](https://maplibre.org/). No account or API key is required. OpenFreeMap receives tile requests for the area being viewed, not report text, station IDs or readings. The map requires internet access and WebGL. If it cannot load, you can retry; station details, the editor, charts and CSV export remain available. Stations outside the tiled latitude range (about 85° north or south) retain their coordinates and readings but do not get a pin.

**CSV export:** Choose **Export CSV** in Decoded observations to save `observations.csv`, `observations-metric.csv`, or `observations-customary.csv` according to the selected units. The UTF-8 CSV includes every decoded row in report order, regardless of the active chart, station or table page. It includes station and coordinates (if encoded), reported date/time/zone, UTC instant, transmitted and expanded parameter codes, label, decoded value and unit, qualifier, revision flag and optional metadata. Missing values are `Missing`; null slots have no row. Formula-like retained comments are prefixed with an apostrophe for spreadsheet import. **Download .shef** still saves the report text itself.

## Tests and references

The [Tests workflow](https://github.com/cosine-software/shef/actions/workflows/tests.yml) runs on pushes to `main` and pull requests targeting `main`, using Node 24.

`npm test` runs the offline [worked-example corpus](src/test/manual/README.md), focused parser/validator boundary tests, and editor selection tests. The corpus keeps printed errata as negative cases, with separate tests for their corrected forms.

[NWS SHEF Code Manual (2012)](https://www.weather.gov/media/mdl/SHEF_CodeManual_5July2012.pdf); [HEC’s shef-parser](https://shef-processing.readthedocs.io/en/latest/).

## License

SHEF Inspector’s original code is available under the [PolyForm Noncommercial License 1.0.0](./LICENSE) (`PolyForm-Noncommercial-1.0.0`). Uses outside the license’s permitted purposes require separate permission from the applicable rights holders.

Third-party code and data retain their own terms.
