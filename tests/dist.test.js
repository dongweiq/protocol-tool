"use strict";
// 成品回归测试：打包后的单文件网页必须能通过语法检查（防止多个源码文件拼到一个 <script> 后出现同名声明冲突）
// 历史教训：v0.2 时 parser.js 与 codegen.js 都声明了顶层 const TYPE_SIZE，单文件在浏览器里会整页报错，而模块级测试发现不了。
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const stdio = ["ignore", "pipe", "pipe"];
execSync("python3 build.py", { cwd: path.join(__dirname, ".."), stdio });
const html = fs.readFileSync(path.join(__dirname, "..", "dist", "protocol-tool.html"), "utf-8");
let failed = 0;
function check(name, cond) { if (cond) console.log("  ✓ " + name); else { failed++; console.log("  ✗ " + name); } }

check("构建占位符已全部替换", !/__FIELD_RANGE__|__PARSER__|__ASCII__|__CODEGEN__|__ENCODER__|__IMPORTER__|__XLSX__|__VALIDATE__|__CONFIG__|__FRAMING__|__PRESETS__|__RECORDING__|__RECORDING_FILTER__|__RECORDING_INSPECT__|__RECORDING_STATUS__|__REPLAY_SPEED__|__TREND__|__CMDPRESET__|__LIBBACKUP__|__LIBSEARCH__|__LIBSORT__|__LIBRENAME__|__LIBDUPLICATE__|__LIBSUMMARY__|__CONFIG_DIFF__|__DEMO_FRAME__|__HEX_INPUT__|__PRESET_CONFIGS__/.test(html));
const m = html.match(/<script>([\s\S]*)<\/script>/);
check("能提取出内联脚本", !!m);
const tmp = "/tmp/protocol-tool-dist-check.js";
fs.writeFileSync(tmp, m[1]);
try { execSync(`node --check ${tmp}`, { stdio }); check("内联脚本语法检查通过（无同名声明冲突）", true); }
catch (e) { check("内联脚本语法检查通过（无同名声明冲突）：" + e.stderr.toString().split("\n")[0], false); }
check("页面包含 v0.42 全部功能块", ["btnCsvImport", "btnXlsxImport", "xlsxFile", "btnBuild", "btnSendSerial", "btnSendBle", "sendCmd", "presetList", "btnExportHex", "btnExportJson", "btnExportParsedCsv", "btnExportAnomalyHex", "btnExportAnomalyJson", "recFile", "btnImportRec", "recCmdFilter", "recCmdShares", "recStatusFilter", "recHexSearch", "recFilterStatus", "recInspectStatus", "recStats", "recList", "parseSection", "replaySpeed", "trendField", "trendField2", "trendWindow", "trendSvg", "trendPath", "trendPath2", "trendDot2", "trendLegend", "trendStats", "trendReadout", "trendReadoutLine", "trendReadoutDot", "trendReadoutDot2", "trendOutDots", "trendOutDots2", "trendAvg", "trendAvgLabel", "trendAvg2", "trendAvg2Label", "btnTrendClear", "trendExportCsv", "presetName", "presetCmd", "presetVals", "presetInterval", "btnPresetSave", "cmdPresetList", "presetFile", "btnPresetImport", "presetImportStatus", "btnLibBackupExport", "libBackupFile", "libBackupMode", "btnLibBackupRestore", "libBackupStatus", "libSearch", "libSearchStatus", "libSort", "diffA", "diffB", "btnDiff", "diffResult", "demoLabel"].every(id => html.includes(id)));
check("页面标题与页眉已是 v0.42", html.includes("<title>协议解析工具 v0.42") && html.includes("<header>协议解析工具 <small>v0.42"));
check("页面包含录制命令占比函数、元素与文案", ["function commandSharesFromList(", "function recordingCommandShares(", "function formatRecordingCommandShares(", 'id="recCmdShares"', "formatRecordingCommandShares(commandSharesFromList(cmds, recorded.length))", "各命令的帧数占比"].every(text => html.includes(text)));
check("解析结果可复制为文本", ["btnCopyResult", "formatParseResultText", "navigator.clipboard.writeText", "解析结果已复制", "先解析一帧再复制"].every(text => html.includes(text)));
check("页面包含解析 CSV 导出函数、按钮及文件名", ["function parsedRecordsToCsv(", 'id="btnExportParsedCsv">导出解析 CSV', 'exportRecording("csv")', "protocol-parsed-${recordingFileStamp()}.csv"].every(text => html.includes(text)));
check("页面包含录制帧间隔统计函数、元素与文案", ["function recordingIntervalStats(", "function formatRecordingIntervalStats(", 'id="recStats"', "formatRecordingIntervalStats(recordingIntervalStats(recorded))", "帧间隔 平均"].every(text => html.includes(text)));
check("页面包含异常帧导出函数、按钮及空状态", ["function filterAnomalyRecords(", "导出异常帧（hex）", "导出异常帧（JSON）", "没有异常帧可导出", "-anomalies"].every(text => html.includes(text)));
check("页面包含值域判断函数", html.includes("function evaluateFieldRange("));
check("页面包含值域说明文案", html.includes('数值字段可加 "min"/"max"') && html.includes("解析超限标红提示但不算帧错误"));
check("页面包含配置对比函数与文案", html.includes("diffConfigs") && html.includes("formatConfigDiff") && html.includes("对比两份配置"));
check("页面包含协议库按名称搜索函数", html.includes("filterLibraryByName"));
check("页面包含协议库排序函数", html.includes("sortLibrary"));
check("页面包含协议库条目改名函数与按钮", html.includes("renameLibraryEntry") && html.includes("改名"));
check("页面包含协议库条目复制函数与按钮", html.includes("duplicateLibraryEntry") && html.includes("复制一份"));
check("页面包含协议库摘要函数与预览文案", ["function summarizeLibraryEntry", "function formatLibrarySummary", "lib-summary", "summary.textContent = formatLibrarySummary(item)", "无版本备注"].every(text => html.includes(text)));
check("页面包含排序选择记忆函数", html.includes("loadSortPref") && html.includes("saveSortPref") && html.includes("LIB_SORT_PREF_KEY") && html.includes("protocolToolLibrarySortV1"));
check("页面包含协议库整库备份函数", html.includes("serializeLibraryBackup") && html.includes("parseLibraryBackup") && html.includes("mergeLibraryBackup") && html.includes("replaceLibraryBackup") && html.includes("backupFileName") && html.includes("LIBRARY_BACKUP_FORMAT"));
check("页面包含示例库导出/导入函数", html.includes("serializePresetConfig") && html.includes("parseImportedPreset") && html.includes("combinePresets") && html.includes("presetHasDemo") && html.includes("USER_PRESET_KEY"));
check("页面包含记录导出/导入函数", html.includes("exportHex") && html.includes("parseRecording") && html.includes("exportJson"));
check("页面包含录制按命令过滤函数与下拉", html.includes("filterRecordingsByCommand") && html.includes("listRecordingCommands") && html.includes("renderRecordingList") && html.includes("按命令过滤"));
check("页面包含回放速度函数与下拉", html.includes("normalizeReplaySpeed") && html.includes("replayDelayMs") && html.includes("replaySpeedLabel") && html.includes("按原始间隔"));
check("页面包含录制单帧解析函数与可点击行", ["function inspectRecordingFrame(", "function getRecordingFrame(", "function recordingInspectRenderOptions(", "function inspectRecordedFrame(", "rec-frame", "aria-current", "点击单独解析", "正在查看"].every(text => html.includes(text)));
check("页面包含录制状态函数与徽标文案", ["function recordingFrameStatus(", "rec-badge", "校验失败", "未定义命令"].every(text => html.includes(text)));
check("页面包含录制按状态过滤函数与下拉文案", ["function filterRecordingItemsByStatus(", "function listRecordingStatusFilterOptions(", "function normalizeRecordingStatusFilter(", 'id="recStatusFilter"', "按状态过滤：全部状态", "只看异常", "没有异常帧，全部正常"].every(text => html.includes(text)));
check("页面包含 hex 搜索函数、输入框与提示文案", ["function normalizeHexSearchQuery(", "function filterRecordingItemsByHex(", 'id="recHexSearch"', "按 hex 搜索", "没有包含这段 hex 的帧", "hex 搜索格式不对"].every(text => html.includes(text)));
check("页面包含 hex 命中高亮函数、标记与文案", ["function hexMatchRanges(", "function hexHighlightSegments(", "function textHighlightSegmentsForHex(", 'class="hex-hit"', ".hex-hit {", "命中的那一段会在帧里高亮标出"].every(text => html.includes(text)));
check("页面包含趋势函数与 CSV 导出函数", html.includes("listNumericFields") && html.includes("trendSvgPath") && html.includes("pushTrend") && html.includes("trendToCsv"));
check("页面包含趋势值域参考线函数与虚线元素", ["function trendFieldBounds(", "function trendPlotScale(", "function trendReferenceLines(", 'id="trendRefMin"', 'id="trendRefMax"', 'id="trendRef2Min"', 'id="trendRef2Max"', 'id="trendRefMinLabel"', 'id="trendRefMaxLabel"', 'id="trendRef2MinLabel"', 'id="trendRef2MaxLabel"', 'stroke-dasharray="4 3"'].every(text => html.includes(text)));
check("页面包含趋势数据点读数函数与文案", ["function nearestTrendPoint(", "function trendReadoutAt(", "function trendReadoutText(", "function showTrendReadout(", "悬停或点击折线附近"].every(text => html.includes(text)));
check("页面包含趋势超限点标记函数与红点元素", ["function trendOutOfRangeKind(", "function trendOutOfRangePoints(", 'id="trendOutDots"', 'id="trendOutDots2"', "#dc2626", "超出值域的数据点会在折线上标成红点", "超限 ${outCount} 个点（红点）"].every(text => html.includes(text)));
check("页面包含趋势平均线函数、点线元素与文案", ["function trendAverageLine(", "function formatTrendAverage(", 'id="trendAvg"', 'id="trendAvg2"', 'id="trendAvgLabel"', 'id="trendAvg2Label"', 'stroke-dasharray="2 3"', "平均 ${formatTrendAverage(avg.value)}", "当前窗口的平均值"].every(text => html.includes(text)));
check("页面包含趋势双字段对比函数与文案", html.includes("resolveCompareField") && html.includes("trendComparePaths") && html.includes("trendScaleNote") && html.includes("不对比（只看一条线）"));
check("页面包含命令预置函数", html.includes("validatePreset") && html.includes("createScheduler") && html.includes("buildPresetFrame") && html.includes("renderCmdPresets"));
check("页面包含 ASCII 行协议函数", html.includes("parseAsciiLine") && html.includes("encodeAsciiLine") && html.includes("isAsciiConfig") && html.includes("createAsciiSplitter") && html.includes("nmeaChecksum"));
check("页面内置四个预置配置（Modbus / BLE / GPGGA / key=value）", html.includes("modbus-rtu") && html.includes("ble-sensor") && html.includes("gpgga") && html.includes("kv-sensor") && html.includes("Modbus RTU") && html.includes("GPGGA"));
check("页面包含自动解析演示帧函数、标注元素与文案", ["function parseDemoFrameInput(", "function autoDemoFrame(", "function demoLabelVisibleAfter(", 'id="demoLabel"', "示例演示帧", "改输入或手动解析后此标注消失", 'autoDemoFrame($("hexIn").value)', "record: false, trend: false"].every(text => html.includes(text)));
check("页面包含连续 hex 输入解析函数与文案", ["function parseHexBytes(", 'parseHexBytes($("hexIn").value)', "连续无空格写法（AA550721…）", "长度为奇数时会明确报错", "demoParseHexBytes"].every(text => html.includes(text)));
const readme = fs.readFileSync(path.join(__dirname, "..", "README.md"), "utf-8");
check("README 包含在线版入口链接", readme.includes("https://dongweiq.github.io/protocol-tool/"));

console.log(failed ? `\n结果：${failed} 失败` : "\n全部 dist 测试通过");
process.exit(failed ? 1 : 0);
