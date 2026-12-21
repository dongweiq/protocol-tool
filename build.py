import json, pathlib

root = pathlib.Path(__file__).parent
tpl = (root / "web" / "template.html").read_text(encoding="utf-8")
parser = (root / "src" / "parser.js").read_text(encoding="utf-8")
field_range = (root / "src" / "field-range.js").read_text(encoding="utf-8")
ascii = (root / "src" / "ascii.js").read_text(encoding="utf-8")
cfg = json.loads((root / "examples" / "robot-status.json").read_text(encoding="utf-8"))

codegen = (root / "src" / "codegen.js").read_text(encoding="utf-8")
encoder = (root / "src" / "encoder.js").read_text(encoding="utf-8")
importer = (root / "src" / "importer.js").read_text(encoding="utf-8")
xlsx = (root / "src" / "xlsx.js").read_text(encoding="utf-8")
validate = (root / "src" / "validate.js").read_text(encoding="utf-8")
framing = (root / "src" / "framing.js").read_text(encoding="utf-8")
presets = (root / "src" / "presets.js").read_text(encoding="utf-8")
recording = (root / "src" / "recording.js").read_text(encoding="utf-8")
recfilter = (root / "src" / "recording-filter.js").read_text(encoding="utf-8")
recinspect = (root / "src" / "recording-inspect.js").read_text(encoding="utf-8")
recstatus = (root / "src" / "recording-status.js").read_text(encoding="utf-8")
replayspeed = (root / "src" / "replay-speed.js").read_text(encoding="utf-8")
trend = (root / "src" / "trend.js").read_text(encoding="utf-8")
cmdpreset = (root / "src" / "cmdpreset.js").read_text(encoding="utf-8")
libbackup = (root / "src" / "library-backup.js").read_text(encoding="utf-8")
libsearch = (root / "src" / "library-search.js").read_text(encoding="utf-8")
libsort = (root / "src" / "library-sort.js").read_text(encoding="utf-8")
librename = (root / "src" / "library-rename.js").read_text(encoding="utf-8")
libduplicate = (root / "src" / "library-duplicate.js").read_text(encoding="utf-8")
libsummary = (root / "src" / "library-summary.js").read_text(encoding="utf-8")
config_diff = (root / "src" / "config-diff.js").read_text(encoding="utf-8")
preset_configs = {
    "modbus-rtu": json.loads((root / "examples" / "modbus-rtu-read-registers.json").read_text(encoding="utf-8")),
    "ble-sensor": json.loads((root / "examples" / "ble-sensor.json").read_text(encoding="utf-8")),
    "gpgga": json.loads((root / "examples" / "gpgga.json").read_text(encoding="utf-8")),
    "kv-sensor": json.loads((root / "examples" / "kv-sensor.json").read_text(encoding="utf-8")),
}
out = tpl.replace("/*__PARSER__*/", parser)
out = out.replace("/*__FIELD_RANGE__*/", field_range)
out = out.replace("/*__ASCII__*/", ascii)
out = out.replace("/*__CODEGEN__*/", codegen)
out = out.replace("/*__ENCODER__*/", encoder)
out = out.replace("/*__IMPORTER__*/", importer)
out = out.replace("/*__XLSX__*/", xlsx)
out = out.replace("/*__VALIDATE__*/", validate)
out = out.replace("/*__FRAMING__*/", framing)
out = out.replace("/*__PRESETS__*/", presets)
out = out.replace("/*__RECORDING__*/", recording)
out = out.replace("/*__RECORDING_FILTER__*/", recfilter)
out = out.replace("/*__RECORDING_INSPECT__*/", recinspect)
out = out.replace("/*__RECORDING_STATUS__*/", recstatus)
out = out.replace("/*__REPLAY_SPEED__*/", replayspeed)
out = out.replace("/*__TREND__*/", trend)
out = out.replace("/*__CMDPRESET__*/", cmdpreset)
out = out.replace("/*__LIBBACKUP__*/", libbackup)
out = out.replace("/*__LIBSEARCH__*/", libsearch)
out = out.replace("/*__LIBSORT__*/", libsort)
out = out.replace("/*__LIBRENAME__*/", librename)
out = out.replace("/*__LIBDUPLICATE__*/", libduplicate)
out = out.replace("/*__LIBSUMMARY__*/", libsummary)
out = out.replace("/*__CONFIG_DIFF__*/", config_diff)
out = out.replace("/*__PRESET_CONFIGS__*/", "const PRESET_CONFIGS = " + json.dumps(preset_configs, ensure_ascii=False, indent=2) + ";")
out = out.replace("/*__CONFIG__*/", "const DEFAULT_CONFIG = " + json.dumps(cfg, ensure_ascii=False, indent=2) + ";")

dist = root / "dist"
dist.mkdir(exist_ok=True)
target = dist / "protocol-tool.html"
target.write_text(out, encoding="utf-8")
print("built", target, len(out), "bytes")
