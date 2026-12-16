"use strict";
// 回放速度可调（v0.25）：录制回放可选 0.5 / 1 / 2 倍速，或按录制时的原始时间间隔回放。
// 纯函数，不改动录制数据本身；浏览器与 Node 共用（与 recording.js 同一套写法）。
//
// 固定倍速以原来的回放节奏为基准：1 倍速每帧等 500ms（与旧版一致），
// 0.5 倍速等 1000ms，2 倍速等 250ms；第一帧也按这个间隔等，行为与旧版相同。
// 原始间隔：第一帧立即播，之后每帧等它与上一帧的时间戳差；
// 时间戳缺失/无效/倒退时回落到 500ms，间隔太长（比如录制中途停了很久）最多等 5 秒，免得干等。

const REPLAY_BASE_INTERVAL_MS = 500;
const REPLAY_ORIGINAL_MAX_GAP_MS = 5000;
const REPLAY_SPEED_ORIGINAL = "original";
const REPLAY_FIXED_SPEEDS = [0.5, 1, 2];

// 把下拉框的值（字符串）或数字归一化成 0.5 / 1 / 2 / "original"；
// 没传（null / undefined / 空串）时默认 1 倍速，不支持的值直接抛错，不悄悄猜。
function normalizeReplaySpeed(value) {
  if (value === null || value === undefined) return 1;
  if (typeof value === "string") {
    const s = value.trim();
    if (!s) return 1;
    if (s === REPLAY_SPEED_ORIGINAL) return REPLAY_SPEED_ORIGINAL;
    const n = Number(s);
    if (REPLAY_FIXED_SPEEDS.includes(n)) return n;
    throw new Error(`不支持的回放速度：${value}（可选 0.5 / 1 / 2 倍速或原始间隔）`);
  }
  if (typeof value === "number" && REPLAY_FIXED_SPEEDS.includes(value)) return value;
  throw new Error(`不支持的回放速度：${value}（可选 0.5 / 1 / 2 倍速或原始间隔）`);
}

// 速度的中文说法，给页面状态区用：如 "0.5 倍速" / "原始间隔"。
function replaySpeedLabel(value) {
  const speed = normalizeReplaySpeed(value);
  return speed === REPLAY_SPEED_ORIGINAL ? "原始间隔" : `${speed} 倍速`;
}

function replayTimestamp(record) {
  const at = record && record.at;
  return typeof at === "number" && Number.isFinite(at) && at >= 0 ? at : null;
}

// 播第 index 帧之前要等多少毫秒。records 是 [{bytes, at}] 形状的录制记录。
function replayDelayMs(records, index, speed) {
  if (!Array.isArray(records)) throw new Error("录制记录不是一个数组，无法计算回放间隔");
  if (!Number.isInteger(index) || index < 0 || index >= records.length) {
    throw new Error(`回放帧号超出范围：${index}（共 ${records.length} 帧）`);
  }
  const normalized = normalizeReplaySpeed(speed);
  if (normalized !== REPLAY_SPEED_ORIGINAL) return REPLAY_BASE_INTERVAL_MS / normalized;
  if (index === 0) return 0;
  const prev = replayTimestamp(records[index - 1]);
  const curr = replayTimestamp(records[index]);
  if (prev === null || curr === null) return REPLAY_BASE_INTERVAL_MS;
  const gap = curr - prev;
  if (gap < 0) return REPLAY_BASE_INTERVAL_MS;
  return Math.min(gap, REPLAY_ORIGINAL_MAX_GAP_MS);
}

// 每一帧播出前的等待毫秒数，顺序与 records 一一对应；空录制返回空数组。
function replayDelays(records, speed) {
  if (!Array.isArray(records)) throw new Error("录制记录不是一个数组，无法计算回放间隔");
  return records.map((_, index) => replayDelayMs(records, index, speed));
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    REPLAY_BASE_INTERVAL_MS, REPLAY_ORIGINAL_MAX_GAP_MS, REPLAY_SPEED_ORIGINAL, REPLAY_FIXED_SPEEDS,
    normalizeReplaySpeed, replaySpeedLabel, replayDelayMs, replayDelays,
  };
}
