"use strict";
// 录制列表解析状态（v0.28）：给每一帧标出解析是否正常，方便快速找异常。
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

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    RECORDING_STATUS_LABELS,
    recordingFrameStatus,
    recordingStatusLabel,
    summarizeRecordingStatuses,
  };
}
