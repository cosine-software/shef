# SHEF observation editor

A browser-based editor for hydrological station reports in the Standard Hydrometeorological Exchange Format (SHEF). Edit a report, inspect decoded observations, and click a reading or diagnostic to select its source. Processing is local to the browser; download your draft before closing the tab.

## Run locally

With Node.js 24 and npm:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm test` for the analyzer and editor tests, or `npm run build` to produce a static site in `dist/`.

## Supported profile

One standalone `.A` report per line, with an eight-digit date, explicit UTC `Z`, `HG` (river stage) and `TA` (air temperature). The editor understands `DH` observation times, `DUS`/`DUE` unit switches, and missing readings. Try **Append error example**, click the minute diagnostic, and replace `60` with `30` to see the preview update.

```text
.A TEST1 20260715 Z DH1200/HG 3.42/TA 72
```

This is not a full SHEF conformance checker. Other message types, comments, continuations, short dates, qualifiers, and other fields are outside its scope.

References: [NWS SHEF Code Manual (2012)](https://www.weather.gov/media/mdl/SHEF_CodeManual_5July2012.pdf), chapters 3–5 and Table 1; [HEC’s shef-parser](https://shef-processing.readthedocs.io/en/latest/).

See [LICENSE](./LICENSE) for the license terms and original attribution.
