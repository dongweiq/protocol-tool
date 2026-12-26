"use strict";
// 通信记录导出 / 导入：把录制的帧存成文件，发给同事就能在他那边回放复现。
// 记录格式就是网页里 recorded 的样子：[{bytes:[...], at: 毫秒时间戳}]，at 可为 null（无时间信息）。
//
// 两种文件格式：
//  hex 文本（.txt）：每行一帧，可读可改，行格式是 "<ISO 时间> <十六进制字节…>"，时间可省略，# 开头是注释行
//  JSON（.json）：{format:"protocol-tool-recording", version:1, exportedAt, configName, frames:[{at, hex}]}
//
// 导出与导入走同一份代码：网页工具（build.py 打包进单文件）与 Node 测试共用，导出的文件一定能再导回来。

const RECORDING_FORMAT = "protocol-tool-recording";
const RECORDING_VERSION = 1;

function recordingIntervalStats(records) {
  if (!Array.isArray(records)) throw new TypeError("记录必须是数组");
  const intervals = [];
  let timedCount = 0, skippedCount = 0, total = 0;
  let earliest = Infinity, latest = -Infinity, previous = null;
  for (const record of records) {
    const at = record?.at;
    if (!Number.isFinite(at) || at < 0) {
      previous = null;
      continue;
    }
    timedCount++;
    earliest = Math.min(earliest, at);
    latest = Math.max(latest, at);
    if (previous !== null) {
      if (at < previous) skippedCount++;
      else {
        intervals.push(at - previous);
        total += at - previous;
      }
    }
    previous = at;
  }
  intervals.sort((left, right) => left - right);
  const intervalCount = intervals.length;
  const middle = Math.floor(intervalCount / 2);
  let medianMs = null;
  if (intervalCount) {
    medianMs = intervalCount % 2 ? intervals[middle] : (intervals[middle - 1] + intervals[middle]) / 2;
  }
  return {
    frameCount: records.length, timedCount, intervalCount, skippedCount,
    durationMs: timedCount >= 2 ? latest - earliest : null,
    minMs: intervalCount ? intervals[0] : null,
    maxMs: intervalCount ? intervals[intervalCount - 1] : null,
    avgMs: intervalCount ? total / intervalCount : null,
    medianMs,
  };
}

function formatDurationMs(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} 毫秒`;
  if (ms < 60000) return `${Math.round(ms / 100) / 10} 秒`;
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return seconds % 60 ? `${minutes} 分 ${seconds % 60} 秒` : `${minutes} 分钟`;
}

function formatRecordingIntervalStats(stats) {
  if (!stats || !stats.frameCount) return "暂无录制帧";
  const prefix = `共 ${stats.frameCount} 帧`;
  if (!stats.intervalCount) return `${prefix} · 帧间隔暂无法统计（需要至少两帧带时间）`;
  return `${prefix} · 时长 ${formatDurationMs(stats.durationMs)} · 帧间隔 平均 ${formatDurationMs(stats.avgMs)}`
    + ` / 中位 ${formatDurationMs(stats.medianMs)} / 最小 ${formatDurationMs(stats.minMs)} / 最大 ${formatDurationMs(stats.maxMs)}`
    + (stats.skippedCount > 0 ? ` · ${stats.skippedCount} 个间隔因时间倒退未计` : "");
}

function filterAnomalyRecords(records, config) {
  // 单文件成品里 recording-status.js 排在本文件之后，加载时还不存在，
  // 必须在调用时再解析，不能在文件顶部求值。
  const api = typeof filterRecordingItemsByStatus === "function"
    ? { filterRecordingItemsByStatus, recordingFrameStatus }
    : require("./recording-status.js");
  return api.filterRecordingItemsByStatus(records, "abnormal",
    record => api.recordingFrameStatus(config, record && record.bytes));
}

function parsedCsvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function parsedRecordsToCsv(records, config) {
  const analyze = typeof recordingFrameAnalysis === "function"
    ? recordingFrameAnalysis : require("./recording-status.js").recordingFrameAnalysis;
  const columns = new Map();
  for (const command of Object.values(config?.commands || {})) {
    for (const field of command.fields || []) {
      if (!columns.has(field.name)) {
        columns.set(field.name, field.unit ? `${field.name}（${field.unit}）` : field.name);
      }
    }
  }
  const names = [...columns.keys()];
  const header = ["帧号", "时间", "命令", "状态", ...columns.values()];
  const lines = [header.map(parsedCsvCell).join(",")];
  for (const [index, record] of records.entries()) {
    const { command, parsed, result } = analyze(config, record?.bytes);
    const time = Number.isFinite(record?.at) && record.at >= 0 ? new Date(record.at).toJSON() : "";
    const values = new Map();
    for (const { name, value } of parsed?.fields || []) {
      values.set(name, Array.isArray(value) ? value.join("|") : value);
    }
    const row = [index + 1, time, parsed?.commandName || parsed?.command || command, result.label,
      ...names.map(name => values.get(name))];
    lines.push(row.map(parsedCsvCell).join(","));
  }
  return "\uFEFF" + lines.join("\n") + "\n";
}

function recordingBytesToHex(bytes) {
  return bytes.map(b => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");
}

// 校验一组记录，返回问题列表（空数组 = 没问题）。导入时先过这一关再交给回放。
function validateRecords(records) {
  const errs = [];
  if (!Array.isArray(records)) return ["记录必须是数组"];
  records.forEach((rec, i) => {
    const tag = `第 ${i + 1} 条记录`;
    if (!rec || typeof rec !== "object") { errs.push(`${tag}不是对象`); return; }
    if (!Array.isArray(rec.bytes) || rec.bytes.length === 0) { errs.push(`${tag}没有帧字节`); return; }
    rec.bytes.forEach((b, j) => {
      if (!Number.isInteger(b) || b < 0 || b > 255) errs.push(`${tag}第 ${j + 1} 个字节不是 0-255 的整数：${b}`);
    });
    if (rec.at !== null && rec.at !== undefined && (!Number.isFinite(rec.at) || rec.at < 0)) {
      errs.push(`${tag}时间戳无效：${rec.at}`);
    }
  });
  return errs;
}

// 一行 hex 文本 -> {bytes, at}；at 为 null 表示该行没写时间。
// 允许的分隔符是空格或逗号；时间必须是 ISO 格式（带 T），写在行首。
function parseHexLine(line, lineNo) {
  const tokens = line.trim().split(/[\s,]+/).filter(Boolean);
  if (!tokens.length) return null;
  let at = null;
  let hexTokens = tokens;
  const first = tokens[0];
  if (/^\d{4}-\d{2}-\d{2}T/.test(first)) {
    const ms = Date.parse(first);
    if (Number.isNaN(ms)) throw new Error(`第 ${lineNo} 行时间无法识别：${first}`);
    at = ms;
    hexTokens = tokens.slice(1);
  }
  if (!hexTokens.length) throw new Error(`第 ${lineNo} 行只有时间、没有帧数据`);
  const bytes = hexTokens.map(t => {
    if (!/^[0-9a-fA-F]{2}$/.test(t)) throw new Error(`第 ${lineNo} 行有无法识别的字节：${t}`);
    return parseInt(t, 16);
  });
  return { bytes, at };
}

function exportHex(records) {
  const errs = validateRecords(records);
  if (errs.length) throw new Error("记录有问题，无法导出：" + errs.join("；"));
  const lines = [
    `# ${RECORDING_FORMAT} v${RECORDING_VERSION}`,
    `# exported ${new Date().toISOString()}`,
    `# 每行一帧：<ISO 时间> <十六进制字节…>，时间可省略；# 开头是注释`,
  ];
  for (const rec of records) {
    const hex = recordingBytesToHex(rec.bytes);
    lines.push(rec.at ? `${new Date(rec.at).toISOString()} ${hex}` : hex);
  }
  return lines.join("\n") + "\n";
}

function parseHex(text) {
  if (typeof text !== "string") throw new Error("hex 文本必须是字符串");
  const records = [];
  text.split(/\r?\n/).forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const rec = parseHexLine(trimmed, idx + 1);
    if (rec) records.push(rec);
  });
  return records;
}

function exportJson(records, meta) {
  const errs = validateRecords(records);
  if (errs.length) throw new Error("记录有问题，无法导出：" + errs.join("；"));
  const doc = {
    format: RECORDING_FORMAT,
    version: RECORDING_VERSION,
    exportedAt: new Date().toISOString(),
    configName: (meta && meta.configName) || null,
    count: records.length,
    frames: records.map(rec => ({
      at: rec.at ? new Date(rec.at).toISOString() : null,
      hex: recordingBytesToHex(rec.bytes),
    })),
  };
  return JSON.stringify(doc, null, 2) + "\n";
}

function parseJson(text) {
  let doc;
  try { doc = JSON.parse(text); }
  catch (e) { throw new Error("JSON 解析失败：" + e.message); }
  if (!doc || typeof doc !== "object") throw new Error("JSON 顶层必须是对象");
  if (doc.format !== RECORDING_FORMAT) throw new Error(`不是协议工具的记录文件（format 应为 ${RECORDING_FORMAT}，实际是 ${doc.format}）`);
  if (doc.version !== RECORDING_VERSION) throw new Error(`记录文件版本不受支持：v${doc.version}（当前支持 v${RECORDING_VERSION}）`);
  if (!Array.isArray(doc.frames)) throw new Error("记录文件缺少 frames 数组");
  const records = doc.frames.map((f, i) => {
    if (!f || typeof f.hex !== "string") throw new Error(`第 ${i + 1} 帧缺少 hex 字段`);
    const rec = parseHexLine(f.hex, i + 1);
    if (f.at !== null && f.at !== undefined) {
      const ms = typeof f.at === "number" ? f.at : Date.parse(f.at);
      if (!Number.isFinite(ms)) throw new Error(`第 ${i + 1} 帧时间无法识别：${f.at}`);
      rec.at = ms;
    }
    return rec;
  });
  const errs = validateRecords(records);
  if (errs.length) throw new Error("记录文件内容有问题：" + errs.join("；"));
  return records;
}

// 自动识别：以 { 开头当 JSON，否则当 hex 文本。
function parseRecording(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("记录文件是空的");
  return text.trimStart().startsWith("{") ? parseJson(text) : parseHex(text);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    RECORDING_FORMAT, RECORDING_VERSION,
    recordingIntervalStats, formatDurationMs, formatRecordingIntervalStats,
    filterAnomalyRecords, parsedRecordsToCsv, validateRecords, exportHex, parseHex, exportJson, parseJson, parseRecording,
  };
}
