# Protocol Tool

**Try it online: https://dongweiq.github.io/protocol-tool/** (open and use, no download needed)

[README.md (Chinese version)](README.md)

A config-driven parser for proprietary serial / Bluetooth protocols, built for hardware teams debugging together.

## What problem does it solve?

Every hardware vendor defines its own serial and Bluetooth protocol: different frame formats, different meanings for each byte. App, firmware, and test teams often end up writing the parser three times, and every protocol change breaks the three copies out of sync — most of the bring-up time goes to arguing about whose parsing is right.

The idea of this tool is: **don't standardize the protocol contents, standardize the way a protocol is described.** A protocol is defined once, in a single config file, and everything else is generated from it:

- Live parsing: raw frames are split into named fields with units, and checksum failures or bad headers are flagged on the spot
- Field range warnings: numeric fields accept min/max for physical values after scale/offset (inclusive bounds); out-of-range rows turn red without making the frame invalid or blocking frame building/sending, with matching CSV/xlsx import and code/document generation support
- One config, many outputs: the same config generates **JS / Python / C parser code** and a **Markdown protocol document** — regenerate after a protocol change and all three stay in sync (verified by automated three-way consistency tests)
- Protocol library: save a tuned config with a name and version note, and teammates can switch to the same protocol with one click; duplicate an entry to create a variant to edit; the whole library can be exported as one backup JSON file and restored on another computer (merge or replace, validated entry by entry, a broken file is rejected as a whole); compare two configs for command and field additions, removals, and changes
- Record / replay: the whole bring-up session is recorded and can be replayed later to reproduce a problem. Compare the mean, median, minimum and maximum frame intervals across the full recording to see how consistently the device reports. The recording list can be filtered by command to view only one command's frames (filtering only affects viewing — replay and export still cover all frames), and clicking any frame parses just that frame in the result area (the selected row is highlighted, without re-recording it or feeding the trend chart), and below the filter bar each command's frame-count share is shown (which frame type dominates at a glance, unaffected by filtering); replay speed can be 0.5x / 1x / 2x or the original recorded timing (capped at a 5-second wait), so long recordings no longer mean long waits
- Frame builder: the inverse of parsing — fill in field values in the tool and it assembles a complete frame (length and checksum computed automatically), ready to send to the device over serial / Bluetooth without hand-computing bytes
- Command presets & timed sending: save frequently used commands as one-click buttons, and send them repeatedly on an interval (watchdog / polling scenarios) — minimum interval 100 ms, sends once immediately on start, and stops automatically with a message if sending fails
- Protocol table import: pick an existing Excel protocol table (.xlsx file) directly, or paste it as CSV, and get a draft protocol config in one click — no need to hand-write a config from scratch
- Config validation: configs are checked automatically before being applied (duplicate field names, unsupported types, out-of-range bit definitions, …), catching basic mistakes before bring-up
- Built-in protocol example library: four real protocol presets — Modbus RTU read holding registers, a BLE temperature/humidity sensor, GPS $GPGGA, and key=value temperature-humidity lines — load with one click and parse example frames; any config in the protocol library or the example library can be exported as an example JSON file, and a config JSON file received from a colleague can be imported as a new preset
- ASCII line protocols: config format v1.1 supports newline-terminated text lines, such as GPS NMEA $GPGGA sentences and key=value lines; NMEA XOR checksum, empty fields, and line-based splitting are handled, and the example library has two ready-made ASCII configs ($GPGGA / key=value temperature-humidity sensor)
- Numeric field trend chart: pick a numeric field and watch a live line chart of the last 30 / 60 / 120 frames with current / average / min / max and a dotted average line for the current window; optionally add a second field on the same chart (e.g. temperature vs humidity) — same unit shares one scale, different units scale independently with a note — configured min/max bounds appear as labeled dashed range lines even before data arrives, so sensor tuning doesn't need a second tool
- Simulated device: with no hardware at hand, the tool generates data frames from the current config to exercise the whole flow

All data is processed locally in the browser and never passes through any server, which suits proprietary protocols.

## Quick start

No installation, no server:

1. Open the online version at https://dongweiq.github.io/protocol-tool/ directly, or open the local `dist/protocol-tool.html` (single file, all features included) in desktop Chrome
2. The page automatically parses one demo frame and labels it as an example in section 3 (not recorded, not fed into the trend chart; the label disappears once you edit the input or parse manually); click "Start simulated device sending" to watch live parsing
3. Paste or edit the protocol config (JSON) in section 5 and click "Apply config" — it takes effect immediately
4. Generate the code or document you need in section 6 and download it
5. For real hardware debugging: click "Connect serial" or "Connect Bluetooth BLE" (Chrome will ask you to pick a device)

## Config format

See [docs/config-format-v1.md](docs/config-format-v1.md).
The field model borrows signal definitions from cantools (endianness, scale, offset, units, enums, bit definitions), and command-based branching borrows the switch-on idea from Kaitai Struct; the engine itself is an original implementation.

Example config: [examples/robot-status.json](examples/robot-status.json); the built-in example library also has [examples/modbus-rtu-read-registers.json](examples/modbus-rtu-read-registers.json) (Modbus RTU read holding registers response) and [examples/ble-sensor.json](examples/ble-sensor.json) (BLE temperature/humidity sensor), plus the v1.1 ASCII line protocol examples [examples/gpgga.json](examples/gpgga.json) (GPS NMEA $GPGGA sentence) and [examples/kv-sensor.json](examples/kv-sensor.json) (key=value temperature-humidity lines)

## Development & testing

```bash
# Parser engine tests (6 cases)
node tests/parser.test.js

# Code generation three-way consistency tests (JS / Python / C parse the same frame to the same result)
node tests/codegen.test.js

# v0.3 feature tests (frame encoder / framing / config validation / CSV import)
node tests/v03.test.js

# v0.4 feature tests (Excel .xlsx direct import)
node tests/xlsx.test.js

# v0.7 feature tests (communication log export / import)
node tests/recording.test.js

# v0.8 feature tests (numeric field trend chart)
node tests/trend.test.js

# v0.6 feature tests (built-in protocol example library / framing without a length field)
node tests/presets.test.js

# v0.9 feature tests (English README, kept in sync with the Chinese README)
node tests/readme.test.js

# v0.10 feature tests (command presets & timed sending)
node tests/cmdpreset.test.js

# v0.11 feature tests (ASCII line protocols v1.1: $GPGGA / key=value lines)
node tests/ascii.test.js

# v0.18 feature tests (rename protocol library entries)
node tests/library-rename.test.js

# v0.23 feature tests (config diff)
node tests/config-diff.test.js

# v0.42 feature tests (recording command-share summary)
node tests/recording-command-shares.test.js

# v0.41 feature tests (copy parsed results as plain text)
node tests/parse-text.test.js

# v0.40 feature tests (hex input accepts continuous no-space form)
node tests/hex-input.test.js

# v0.39 feature tests (auto-parse demo frame on page open, labelled as example)
node tests/demo-frame.test.js

# v0.38 feature tests (hex match highlighting in recording list)
node tests/recording-hex-highlight.test.js

# v0.37 feature tests (trend chart average line)
node tests/trend-average.test.js

# v0.36 feature tests (hex substring search in recording list)
node tests/recording-hex-search.test.js

# v0.35 feature tests (parsed CSV export)
node tests/parsed-csv.test.js

# v0.34 feature tests (recording frame interval statistics)
node tests/recording-interval-stats.test.js

# v0.33 feature tests (one-click anomaly export)
node tests/anomaly-export.test.js

# v0.32 feature tests (trend chart out-of-range point markers)
node tests/trend-out-of-range.test.js

# v0.31 feature tests (filter recordings by parse status)
node tests/recording-status-filter.test.js

# v0.30 feature tests (protocol library entry summaries)
node tests/library-summary.test.js

# v0.29 feature tests (trend chart point readout)
node tests/trend-readout.test.js

# v0.28 feature tests (recording-list parse-status badges)
node tests/recording-status.test.js

# v0.26 feature tests (trend range reference lines)
node tests/trend-reference.test.js

# v0.25 feature tests (adjustable replay speed)
node tests/replay-speed.test.js

# v0.24 feature tests (field range warnings)
node tests/field-range.test.js

# v0.22 feature tests (two-field trend comparison)
node tests/trend-compare.test.js

# v0.21 feature tests (filter recordings by command)
node tests/recording-filter.test.js

# v0.20 feature tests (duplicate protocol library entries)
node tests/library-duplicate.test.js

# v0.17 feature tests (trend data CSV export)
node tests/trend-csv.test.js

# v0.16 feature tests (remember sort choice locally)
node tests/library-sort-pref.test.js

# v0.15 feature tests (protocol library sort toggle)
node tests/library-sort.test.js

# v0.14 feature tests (protocol library search by name)
node tests/library-search.test.js

# v0.13 feature tests (protocol library full backup: export a backup JSON / restore from a backup)
node tests/library-backup.test.js

# v0.12 feature tests (example library expansion: export example JSON / import a new preset from a file)
node tests/preset-io.test.js

# Release regression tests (syntax and integrity of the packaged single file)
node tests/dist.test.js

# Rebuild the single-file web version
python3 build.py   # output: dist/protocol-tool.html
```

## Directory structure

- `src/hex-input.js` hex input parsing (space/comma-separated and continuous no-space AA550721... forms can be mixed, odd-length continuous runs report a clear error; shared by manual parsing and the demo frame, pure functions shared by browser and Node)
- `src/demo-frame.js` auto-parse demo frame on page open (prefilled hex parsing, example-label state transitions, render options that neither record nor feed the trend chart; pure functions shared by browser and Node)
- `src/field-range.js` physical field range evaluation and formatting (zero dependencies, shared by browser and Node)
- `src/ascii.js` ASCII line protocols (config format v1.1: parsing, line building, and line splitting for NMEA $GPGGA / key=value lines, shared by browser and Node)
- `src/parser.js` protocol parsing engine (shared by browser and Node)
- `src/encoder.js` frame encoder (the inverse of parsing)
- `src/recording.js` communication log export/import (hex text / JSON, auto-detects format) and frame interval statistics
- `src/recording-filter.js` filter recordings by command and summarize command shares (extracts the command key per current config, ASCII line protocols included; pure functions shared by browser and Node)
- `src/recording-inspect.js` click a recording frame to parse it alone (selected-index normalization, copied single-frame extraction, render options that neither re-record nor feed the trend chart; pure functions shared by browser and Node)
- `src/recording-status.js` classify and summarize recording-frame parse status (pure functions shared by browser and Node)
- `src/replay-speed.js` replay speed (wait-time calculation for 0.5x / 1x / 2x and original timing; pure functions shared by browser and Node)
- `src/trend.js` numeric field trend (last N frames, statistics and average line, SVG line coordinates, shared/independent scales for two-field comparison, range reference lines, shared by browser and Node)
- `src/cmdpreset.js` command presets & timed sending (preset validation, frame building, loop scheduler, list serialization, shared by browser and Node)
- `src/library-search.js` protocol library search by name (pure front-end filter: keyword matches names only, case-insensitive, shared by browser and Node)
- `src/library-backup.js` protocol library full backup (export a backup JSON / restore from a backup: merge or replace, validated entry by entry, shared by browser and Node)
- `src/config-diff.js` config diff (command and field additions/removals, property changes and reordering; pure functions shared by browser and Node)
- `src/presets.js` built-in protocol example library (Modbus RTU / BLE temperature/humidity sensor presets) and example JSON export/import (shared by browser and Node)
- `src/framing.js` streaming frame splitter (handles sticky / partial frames and stray bytes; configs without a length field also work)
- `src/importer.js` CSV protocol table importer (rows -> config, shared by CSV and xlsx)
- `src/xlsx.js` Excel (.xlsx) direct importer (zip unpacking + sheet parsing, zero external dependencies)
- `src/validate.js` config validator
- `src/codegen.js` code and document generator (JS / Python / C / Markdown)
- `web/template.html` web UI template
- `examples/` example protocol configs
- `tests/` automated tests
- `dist/` packaged single-file build

## Versions

- v0.42: Recording command-share summary — below the section 4 filter bar, each command in the full recording is listed by frame count with its share (for example 0x21 status report 80%); percentages use the largest-remainder method so they add up to exactly 100%, tiny shares show as <0.1%, and unrecognized frames form their own group; shares always cover the whole recording and do not change with command/status/hex filtering (see CHANGELOG.md)
- v0.41: Copy parsed results as plain text from section 3, including the command, raw frame, checksum status, fields and errors for binary and ASCII frames (see CHANGELOG.md)
- v0.40: Hex input accepts the continuous no-space form — pasting AA550721... into section 2 is split into bytes automatically, two characters per byte, so frames copied from logs or capture tools need no manual spaces; space/comma-separated and continuous runs can be mixed, an odd-length continuous run reports a clear error naming the offending run, and manual parsing and the demo frame share the same parser (see CHANGELOG.md)
- v0.39: Auto-parse demo frame on page open — the prefilled frame in section 2 is parsed into section 3 as soon as the page opens and labelled as an example (not recorded, not fed into the trend chart), so the parsing result is visible at first glance without clicking parse first; the example label disappears once you edit the input or parse manually (see CHANGELOG.md)
- v0.38: Hex match highlighting in the recording list — when a hex search matches, the matched span is highlighted in the frame's hex text (every occurrence, odd-length matches highlight only the matched nibbles; ASCII frames highlight the corresponding text characters), so the byte sequence's position is visible at a glance (see CHANGELOG.md)
- v0.37: Trend chart average line — section 11 plots a dotted average line with an "average" label on the trend chart (one per field, primary and comparison, positioned on the same shared/independent scale as the lines), and the stats line now shows the average too, so deviation is visible at a glance when values fluctuate; nothing is drawn for an empty series (see CHANGELOG.md)
- v0.36: Hex substring search in the recording list — section 4 adds a hex search box that filters by raw-byte hex substrings and combines with the command and status filters (see CHANGELOG.md)
- v0.35: Parsed CSV export — section 4 parses the full recording with the current configuration, with one row per frame and one column per field. Abnormal frames are included regardless of list filters (see CHANGELOG.md)
- v0.34: Recording frame interval statistics — section 4 shows the full recording duration and the mean, median, minimum and maximum intervals between adjacent frames. Pairs with missing timestamps are ignored, and intervals skipped because time went backward are counted separately (see CHANGELOG.md)
- v0.33: One-click anomaly export — export only abnormal frames from the full recording as hex or JSON, regardless of command and status filters. Import the file directly for replay (see CHANGELOG.md)
- v0.32: Trend chart out-of-range markers — when a field has min/max configured, data points outside the range are marked as red dots on the line (both primary and comparison fields; values exactly on a bound are in range), the stats line reports how many points are out of range, and the hover readout says whether a point is above the max or below the min (see CHANGELOG.md)
- v0.31: Filter recordings by parse status — section 4 gains a status dropdown next to the command dropdown: show only abnormal frames (checksum failure, undefined command, unrecognized, parse error), only normal frames, or one specific status, with frame counts, combined with the command filter; when everything is normal, "abnormal only" says so explicitly, and filtering only affects viewing — replay and export still cover all frames (see CHANGELOG.md)
- v0.30: Protocol library entry summaries — compare configurations before loading them. Section 7 shows the frame type, command and field counts, and version note below each entry's name and save time (see CHANGELOG.md).
- v0.29: Trend chart point readout — hover or click (touch press works too) near the line in section 11 to see the nearest data point's index and value, marked with a vertical guide line and dots on the chart; with two-field comparison both lines' nearest points are shown, moving the pointer away hides the readout, and incoming data refreshes it at the pointer's position (see CHANGELOG.md)
- v0.28: Recording-list parse-status badges — every frame shows a badge for normal, checksum failure, undefined command, unrecognized input, or another parse error; the title includes status detail and the filter line summarizes all recorded statuses, with per-record caching during recording (see CHANGELOG.md)
- v0.27: Click a recording frame to parse it alone — every row in the section 4 recording list is clickable (keyboard Enter works too); section 3 shows just that frame's fields with the selected row highlighted and the original frame number and recorded time in the heading; command filtering still selects by original index, binary and ASCII line protocols both work, inspecting neither re-records the frame nor feeds the trend chart, and clicking during replay stops the replay first (see CHANGELOG.md)
- v0.26: Trend range reference lines — configured min/max bounds on primary and comparison fields appear as dashed lines with values and units; independent/shared scales include both data and bounds, empty series still show their limits, and statistics list the range values (see CHANGELOG.md)
- v0.25: Adjustable replay speed — section 4 gains a replay-speed dropdown with 0.5x / 1x / 2x (1x is the original 0.5 seconds per frame) or replay at the original recorded timing (frames without timestamps wait 0.5 seconds, long gaps wait at most 5 seconds); changing speed mid-replay takes effect on the next frame and the status line shows the current speed (see CHANGELOG.md)
- v0.24: Field range warnings — numeric fields accept min/max (physical values, inclusive bounds); out-of-range rows turn red without making the frame invalid; includes config validation, CSV/xlsx range columns, JS/Python parser warnings, Markdown range columns, and C field comments (see CHANGELOG.md)
- v0.23: Config diff — section 7 compares two library configs for metadata, frame structure, command-field settings, command and field additions/removals, property changes, and field reordering; fields match by name and hexadecimal command keys ignore case and leading zeros, without modifying either config (see CHANGELOG.md)
- v0.22: Two-field trend comparison — section 11 gains a compare-field dropdown (off by default) to plot a second numeric field on the same chart as the primary (blue/orange lines with a legend, fields may come from different commands); same unit shares one scale, different units each scale to their own min-max with a note to compare synchrony only; per-field stats are shown on separate lines, switching/clearing/window/replay stay in sync, and CSV export still covers the primary field only (see CHANGELOG.md)
- v0.21: Filter recordings by command — section 4 gains a command dropdown and a recording list; the dropdown filters by commands actually present in the recording (with frame counts and command names, unrecognized frames grouped separately), and the list keeps original frame numbers and times; command keys are extracted per the current config for both binary and ASCII line protocols, and filtering only affects viewing — replay and export still cover all frames (see CHANGELOG.md)
- v0.20: Duplicate protocol library entries — every row gains a "Duplicate" button that inserts a copy immediately after the original, with an automatically numbered copy name when needed; config is deep-copied while the version note and custom fields are kept; also fixes rename/delete lookups that failed after reloading the library as new objects (see CHANGELOG.md)
- v0.19: Config version stamps — generated JS / Python / C code and Markdown protocol docs include the config version, config hash, and tool version; object key order does not affect the hash, and a missing version is clearly marked so teams can verify generated artifacts (see CHANGELOG.md)
- v0.18: Rename protocol library entries — every row in section 7 gains a "Rename" button: type a new name and the entry is renamed in place (no need to delete and re-save); renaming only changes the name, leaving the version note, save time, and config untouched; the new name must be non-empty and must not duplicate another entry's name, and a failed rename reports the reason (see CHANGELOG.md)
- v0.17: Trend data CSV export — section 11 gains an "Export CSV" button to export the current series in collection order (indices start at 1, values use their original string representation, and the header includes the selected field's unit); filenames include the field name and timestamp, and an empty series shows a hint without downloading a file (see CHANGELOG.md)
- v0.16: Remember sort choice locally — the section 7 sort dropdown choice is saved to localStorage, so the tool reuses the last sort order (by save time, newest first, or by name A to Z) next time it opens; when nothing was saved, the saved value is invalid, or the browser blocks storage, it falls back to the default newest-first order without affecting normal use (see CHANGELOG.md)
- v0.15: Protocol library sort toggle — section 7 gains a sort dropdown next to the search box: by save time, newest first (default), or by name A to Z (Chinese entries first in pinyin order, then English entries alphabetically, case-insensitive); sorting only changes the display order, never the library contents, and combines with the name search filter (see CHANGELOG.md)
- v0.14: Protocol library search by name — section 7 gains a search box: typing a keyword shows only entries whose name matches (case-insensitive, leading/trailing spaces ignored; names only, version notes are not matched; the counter on the right shows "N / M shown"); searching only filters the display and never changes the library; when nothing matches, a hint suggests another keyword; also fixed a latent bug where deleting an entry while filtered could delete the wrong one (delete now locates the entry itself instead of using the filtered index) (see CHANGELOG.md)
- v0.13: Protocol library full backup — the whole local protocol library can be exported as one JSON backup file (with a format marker and version, containing every config's name, version note, and config body) and restored on another computer; restore offers merge (same name overwritten, the rest kept) or replace-the-whole-library, with a confirmation dialog before replacing; each entry is validated before restoring, and a file that is not a backup, has an unsupported version, or contains any invalid config is rejected as a whole without touching the current library (see CHANGELOG.md)
- v0.12: Example library expansion — any config in the protocol library or the example library can be exported as an example JSON file to share with colleagues, and a config JSON file received from a colleague can be imported as a new preset (validated first, invalid configs are rejected; imported presets are stored in the local browser, can be deleted, and replace an older preset with the same name; imported presets have no example frame, loading one only switches the config) (see CHANGELOG.md)
- v0.11: ASCII line protocols (config format v1.1) — newline-terminated text lines can now be parsed: GPS NMEA $GPGGA sentences (comma-separated, $ prefix, *HH XOR checksum) and key=value lines; empty fields parse as null, serial byte streams are split into lines automatically; two ASCII presets added to the example library; three-platform code generation does not support ASCII configs yet and says so instead of generating wrong code, while Markdown documents generate normally (see CHANGELOG.md)
- v0.10: Command presets & timed sending — save frequently used commands as one-click buttons, and send them repeatedly on an interval (watchdog / polling), minimum interval 100 ms, auto-stop on send failure; presets are stored locally, and presets that no longer match the current config are flagged (see CHANGELOG.md)
- v0.9: English README — the full README is now available in English (README_EN.md), cross-linked with the Chinese README, and a test keeps the two versions' version lists in sync (see CHANGELOG.md)
- v0.8: Numeric field trend chart — pick a numeric field and draw a line chart of the last 30 / 60 / 120 frames, showing current / min / max (see CHANGELOG.md)
- v0.7: Communication log export/import — recorded frames can be exported as hex text or JSON files to send to colleagues, who import and replay them to reproduce the issue; broken files report errors with line numbers (see CHANGELOG.md)
- v0.6: Built-in real protocol example library — Modbus RTU read holding registers and BLE temperature/humidity sensor, load with one click and parse example frames; simulated sending now generates frames from the current config (see CHANGELOG.md)
- v0.5: GitHub Pages online version — open the link and try it, no download needed; each release syncs the online version with `scripts/publish-pages.sh` (see CHANGELOG.md)
- v0.4: Excel (.xlsx) protocol table direct import, no need to save as CSV first; CSV import logic factored out into rows -> config, shared with xlsx (see CHANGELOG.md)
- v0.3: Frame sending (encoder + serial/Bluetooth sending), CSV protocol table import, config validation, modular streaming frame splitter; fixed a same-name declaration hazard from the v0.2 single-file packaging that broke the whole page script, and added release regression tests to prevent recurrence (see CHANGELOG.md)
- v0.2 Team edition: one config generates three-platform code + protocol document; protocol library (save / switch / version notes for multiple configs)
- v0.1 Personal edition: config-driven parsing, simulated sending, record/replay, Web Serial / Web Bluetooth connections

## License

MIT
