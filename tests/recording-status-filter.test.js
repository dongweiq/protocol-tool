"use strict";
// v0.31 录制列表按状态过滤测试：只看异常、单状态、与命令过滤叠加、选项清单与输入保护。
const {
  RECORDING_STATUS_FILTER_ALL, RECORDING_STATUS_FILTER_ABNORMAL,
  recordingFrameStatus, normalizeRecordingStatusFilter, recordingStatusOfResult,
  isAbnormalRecordingStatus, filterRecordingItemsByStatus, listRecordingStatusFilterOptions,
} = require("../src/recording-status.js");
const { filterRecordingsByCommand } = require("../src/recording-filter.js");
const { encodeFrame } = require("../src/encoder.js");
const robot = require("../examples/robot-status.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

const frameOk = encodeFrame(robot, "0x21", { "电机转速": 1500, "温度": 36.5, "电量": 87, "状态位": ["运行"] });
const frameBadChecksum = [...frameOk]; frameBadChecksum[frameBadChecksum.length - 1] ^= 0xFF;
const robotWithUnknown = JSON.parse(JSON.stringify(robot));
robotWithUnknown.commands["0x99"] = robotWithUnknown.commands["0x21"];
const frameUnknown = encodeFrame(robotWithUnknown, "0x99", { "电机转速": 1500, "温度": 36.5, "电量": 87, "状态位": ["运行"] });
const frameHeader = [...frameOk]; frameHeader[0] = 0;
const records = [
  { bytes: frameOk }, { bytes: frameBadChecksum }, { bytes: frameOk },
  { bytes: frameUnknown }, { bytes: frameHeader },
];
const statusOf = (item) => recordingFrameStatus(robot, item.record.bytes);
const items = filterRecordingsByCommand(robot, records, "all");
const indexes = (list) => list.map((i) => i.index).join(",");

check("过滤常量", RECORDING_STATUS_FILTER_ALL === "all" && RECORDING_STATUS_FILTER_ABNORMAL === "abnormal");
check("空值归一为 all", normalizeRecordingStatusFilter(null) === "all"
  && normalizeRecordingStatusFilter(undefined) === "all" && normalizeRecordingStatusFilter("  ") === "all");
check("abnormal 与具体状态原样通过", normalizeRecordingStatusFilter("abnormal") === "abnormal"
  && normalizeRecordingStatusFilter(" checksum ") === "checksum" && normalizeRecordingStatusFilter("ok") === "ok");
check("未知过滤值抛错", (() => { try { normalizeRecordingStatusFilter("wat"); return false; } catch (e) { return /未知录制状态过滤/.test(e.message); } })());
check("状态结果归一：对象/字符串/未知", recordingStatusOfResult({ status: "error" }) === "error"
  && recordingStatusOfResult("ok") === "ok" && recordingStatusOfResult(null) === "unrecognized"
  && recordingStatusOfResult({ status: "wat" }) === "unrecognized");
check("异常判定：ok 不异常、其余与未知都异常", !isAbnormalRecordingStatus("ok")
  && isAbnormalRecordingStatus({ status: "checksum" }) && isAbnormalRecordingStatus(null));

check("all 返回全部且是新数组", indexes(filterRecordingItemsByStatus(items, "all", statusOf)) === "0,1,2,3,4"
  && filterRecordingItemsByStatus(items, "all", statusOf) !== items);
check("空过滤返回全部", filterRecordingItemsByStatus(items, null, statusOf).length === 5);
check("只看异常保留原下标", indexes(filterRecordingItemsByStatus(items, "abnormal", statusOf)) === "1,3,4");
check("只看正常", indexes(filterRecordingItemsByStatus(items, "ok", statusOf)) === "0,2");
check("只看校验失败", indexes(filterRecordingItemsByStatus(items, "checksum", statusOf)) === "1");
check("只看未定义命令", indexes(filterRecordingItemsByStatus(items, "undefined-command", statusOf)) === "3");
check("只看无法识别", indexes(filterRecordingItemsByStatus(items, "unrecognized", statusOf)) === "4");
check("没有该状态时为空", filterRecordingItemsByStatus(items, "error", statusOf).length === 0);
check("全正常时只看异常为空", filterRecordingItemsByStatus(
  filterRecordingsByCommand(robot, [{ bytes: frameOk }], "all"), "abnormal", statusOf).length === 0);
check("与命令过滤叠加", indexes(filterRecordingItemsByStatus(
  filterRecordingsByCommand(robot, records, "0x21"), "abnormal", statusOf)) === "1,4");
check("statusOf 返回字符串也能过滤", indexes(filterRecordingItemsByStatus(
  items, "abnormal", (item) => statusOf(item).status)) === "1,3,4");
check("statusOf 返回坏值按无法识别算异常", filterRecordingItemsByStatus(items, "abnormal", () => null).length === 5);
check("非数组条目抛错", (() => { try { filterRecordingItemsByStatus(null, "abnormal", statusOf); return false; } catch (e) { return /不是一个数组/.test(e.message); } })());
check("缺状态判定函数抛错（all 除外）", (() => {
  try { filterRecordingItemsByStatus(items, "abnormal"); return false; } catch (e) { return /状态判定函数/.test(e.message); }
})() && filterRecordingItemsByStatus(items, "all").length === 5);
check("深冻结条目不被改动", (() => {
  const frozen = Object.freeze(items.map((i) => Object.freeze({ ...i })));
  const before = JSON.stringify(frozen.map((i) => i.index));
  return indexes(filterRecordingItemsByStatus(frozen, "abnormal", statusOf)) === "1,3,4"
    && JSON.stringify(frozen.map((i) => i.index)) === before;
})());

const opts = listRecordingStatusFilterOptions({ ok: 2, checksum: 1, "undefined-command": 1, unrecognized: 1, error: 0 });
check("选项含全部/异常/正常与出现过的异常类别", opts.map((o) => o.value).join(",")
  === "all,abnormal,ok,checksum,undefined-command,unrecognized");
check("选项帧数正确", opts[0].count === 5 && opts[1].count === 3 && opts[2].count === 2 && opts[3].count === 1);
check("选项文案", opts[0].label === "按状态过滤：全部状态" && opts[1].label === "只看异常" && opts[3].label === "校验失败");
check("空计数只有三项且帧数为零", (() => {
  const o = listRecordingStatusFilterOptions(null);
  return o.length === 3 && o.every((x) => x.count === 0);
})());
check("坏计数按零算", listRecordingStatusFilterOptions({ ok: -1, checksum: "x", error: 2 })[1].count === 2);

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
