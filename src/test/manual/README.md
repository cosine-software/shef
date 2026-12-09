# Manual corpus

Source: [NWS SHEF Code Manual, July 5, 2012](https://www.weather.gov/media/mdl/SHEF_CodeManual_5July2012.pdf) (PDF SHA-256 `6408d8ac607f141cf75088b2abec8ad49ed39ca2618f2815b53034101b4b641c`). Each `.shef` file is a complete worked **message example**, named by section and example number. Sections 5.4 and 7 include all the numbered examples; the corpus also includes both messages in §5.2.6 and the complete message in Table 22. Schematic syntax diagrams, individual code definitions and SHEFPARM/SHEFOUT records are not input messages.

PDF layout indentation is removed so dots are in column 1. Multiple messages belonging to the same example stay together, including continuation lines, `.END` and colon comments. `index.json` records expected observation counts (missing counts, null does not) and a hand-selected expected reading for each valid fixture. Tests pin the reference date for short dates; the pre-1987 DST examples use 1982, when the printed dates were the change dates.

Three messages are tested both as printed (expected diagnostic, no partial message) and with these corrections:

- **7.1.2-3**: `NG O/QS O` and `DHO214`/`DHO430` use the letter O instead of the digit 0.
- **7.4.3-1**: `DD032701` assigns hour 27; `DM032701` expresses March 27 at 01:00.
- **7.4.6-1**: the dot is missing from `A AMIT2`.

No PDF download, external parser, or network access is required to run the tests.
