"use strict";
// 录制列表解析状态（v0.28 徽标、v0.31 按状态过滤）：给每一帧标出解析是否正常，方便快速找异常。
// 纯函数，不改动配置或录制数据；浏览器与 Node 共用。

const RECORDING_STATUS_LABELS = Object.freeze({
  ok: "正常",
  checksum: "校验失败",
  "undefined-command": "未定义命令",
  unrecognized: "无法识别",
  error: "解析异常",
});

const recordingStatusFilterApi = typeof recordingCommandKey === "function"
  ? { recordingCommandKey }
  : require("./recording-filter.js");
const recordingStatusParserApi = typeof parseFrame === "function"
  ? { parseFrame }
  : require("./parser.js");
const recordingStatusAsciiApi = typeof parseAsciiBytes === "function" && typeof isAsciiConfig === "function"
  ? { parseAsciiBytes, isAsciiConfig }
  : require("./ascii.js");

function recordingStatusBytesReason(config, bytes) {
  if (!config || typeof config !== "object" || Array.isArray(config)) return "配置不是对象";
  if (!Array.isArray(bytes) || bytes.length === 0) return "帧字节不是非空数组";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (!Number.isInteger(b) || b < 0 || b > 255) {
      return `第 ${i + 1} 个字节不是 0-255 的整数：${b}`;
    }
  }
  return "";
}

function recordingFrameStatus(config, bytes) {
  const reason = recordingStatusBytesReason(config, bytes);
  if (reason) return { status: "unrecognized", label: RECORDING_STATUS_LABELS.unrecognized, detail: reason };
  try {
    const command = recordingStatusFilterApi.recordingCommandKey(config, [...bytes]);
    if (command === null || command === undefined) {
      return { status: "unrecognized", label: RECORDING_STATUS_LABELS.unrecognized, detail: "无法提取命令标识" };
    }
    const parsed = recordingStatusAsciiApi.isAsciiConfig(config)
      ? recordingStatusAsciiApi.parseAsciiBytes(config, [...bytes])
      : recordingStatusParserApi.parseFrame(config, [...bytes]);
    const errors = Array.isArray(parsed && parsed.errors) ? parsed.errors : [];
    const firstError = errors.length ? String(errors[0]) : "";
    if (parsed && parsed.checksumOk === false
      || errors.some((e) => /缺少 NMEA 校验|NMEA 校验格式不对/.test(String(e)))) {
      return { status: "checksum", label: RECORDING_STATUS_LABELS.checksum, detail: firstError };
    }
    if (errors.some((e) => /未定义的命令/.test(String(e)))) {
      return { status: "undefined-command", label: RECORDING_STATUS_LABELS["undefined-command"], detail: firstError };
    }
    if (errors.some((e) => /帧头不匹配|行首前缀不符|行太短，没有命令标识|行里没有 .*命令标识/.test(String(e)))) {
      return { status: "unrecognized", label: RECORDING_STATUS_LABELS.unrecognized, detail: firstError };
    }
    if (parsed && parsed.ok === true && errors.length === 0) {
      return { status: "ok", label: RECORDING_STATUS_LABELS.ok, detail: "" };
    }
    return { status: "error", label: RECORDING_STATUS_LABELS.error, detail: firstError || "解析结果无效" };
  } catch (e) {
    const detail = e && e.message ? String(e.message) : String(e);
    return { status: "error", label: RECORDING_STATUS_LABELS.error, detail };
  }
}

function recordingStatusLabel(status) {
  return Object.prototype.hasOwnProperty.call(RECORDING_STATUS_LABELS, status)
    ? RECORDING_STATUS_LABELS[status] : RECORDING_STATUS_LABELS.unrecognized;
}

function summarizeRecordingStatuses(config, records) {
  if (!Array.isArray(records)) throw new Error("录制记录不是一个数组，无法统计解析状态");
  const counts = { ok: 0, checksum: 0, "undefined-command": 0, unrecognized: 0, error: 0 };
  for (const record of records) {
    const result = recordingFrameStatus(config, record && record.bytes);
    counts[result.status] = (counts[result.status] || 0) + 1;
  }
  const total = records.length;
  return { total, counts, abnormal: total - counts.ok };
}

// ---------- 按状态过滤（v0.31） ----------
// 过滤值：all 全部、abnormal 只看异常（非 ok 的四种）、或某一种具体状态。
const RECORDING_STATUS_FILTER_ALL = "all";
const RECORDING_STATUS_FILTER_ABNORMAL = "abnormal";

function normalizeRecordingStatusFilter(filter) {
  if (filter === null || filter === undefined) return RECORDING_STATUS_FILTER_ALL;
  const wanted = String(filter).trim();
  if (!wanted || wanted === RECORDING_STATUS_FILTER_ALL) return RECORDING_STATUS_FILTER_ALL;
  if (wanted === RECORDING_STATUS_FILTER_ABNORMAL) return RECORDING_STATUS_FILTER_ABNORMAL;
  if (Object.prototype.hasOwnProperty.call(RECORDING_STATUS_LABELS, wanted)) return wanted;
  throw new Error("未知录制状态过滤：" + filter);
}

// 状态结果可能是 recordingFrameStatus 的对象，也可能是状态字符串；
// 缺失/未知一律按 unrecognized 算，免得坏帧在“只看异常”时被藏起来。
function recordingStatusOfResult(result) {
  const status = typeof result === "string" ? result : (result && result.status);
  return Object.prototype.hasOwnProperty.call(RECORDING_STATUS_LABELS, status) ? status : "unrecognized";
}

function isAbnormalRecordingStatus(result) {
  return recordingStatusOfResult(result) !== "ok";
}

// 对已标注条目（命令过滤的输出等）按状态再过滤，保持原顺序与原下标，不改动条目：
// statusOf(item) 返回状态对象或字符串，页面传缓存版、测试传 recordingFrameStatus。
function filterRecordingItemsByStatus(items, filter, statusOf) {
  if (!Array.isArray(items)) throw new Error("录制条目不是一个数组，无法按状态过滤");
  const wanted = normalizeRecordingStatusFilter(filter);
  if (wanted === RECORDING_STATUS_FILTER_ALL) return [...items];
  if (typeof statusOf !== "function") throw new Error("按状态过滤需要提供状态判定函数");
  return items.filter((item) => {
    const status = recordingStatusOfResult(statusOf(item));
    return wanted === RECORDING_STATUS_FILTER_ABNORMAL ? status !== "ok" : status === wanted;
  });
}

// 状态下拉选项（带帧数）：全部状态、只看异常、正常，再加实际出现过的异常类别；
// counts 缺项/坏值按 0 算，选项顺序固定，页面与测试共用。
function listRecordingStatusFilterOptions(counts) {
  const safe = {};
  for (const key of Object.keys(RECORDING_STATUS_LABELS)) {
    const n = counts && counts[key];
    safe[key] = Number.isInteger(n) && n > 0 ? n : 0;
  }
  const total = Object.values(safe).reduce((a, b) => a + b, 0);
  const options = [
    { value: RECORDING_STATUS_FILTER_ALL, label: "按状态过滤：全部状态", count: total },
    { value: RECORDING_STATUS_FILTER_ABNORMAL, label: "只看异常", count: total - safe.ok },
    { value: "ok", label: RECORDING_STATUS_LABELS.ok, count: safe.ok },
  ];
  for (const key of ["checksum", "undefined-command", "unrecognized", "error"]) {
    if (safe[key] > 0) options.push({ value: key, label: RECORDING_STATUS_LABELS[key], count: safe[key] });
  }
  return options;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    RECORDING_STATUS_LABELS,
    RECORDING_STATUS_FILTER_ALL,
    RECORDING_STATUS_FILTER_ABNORMAL,
    recordingFrameStatus,
    recordingStatusLabel,
    summarizeRecordingStatuses,
    normalizeRecordingStatusFilter,
    recordingStatusOfResult,
    isAbnormalRecordingStatus,
    filterRecordingItemsByStatus,
    listRecordingStatusFilterOptions,
  };
}
