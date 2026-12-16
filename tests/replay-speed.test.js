"use strict";
// v0.25 回放速度可调测试：0.5 / 1 / 2 倍速以旧版 500ms/帧为基准，
// 原始间隔按录制时间戳差等待（缺时间回落 500ms、太长最多等 5 秒）。
const {
  REPLAY_BASE_INTERVAL_MS, REPLAY_ORIGINAL_MAX_GAP_MS, REPLAY_SPEED_ORIGINAL,
  normalizeReplaySpeed, replaySpeedLabel, replayDelayMs, replayDelays,
} = require("../src/replay-speed.js");

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }
function throws(name, fn, part) {
  try { fn(); fail++; console.log("  ✗ " + name + "（本应报错却没报）"); }
  catch (e) { check(name, !part || e.message.includes(part)); }
}
function eq(name, actual, expected) {
  check(name, JSON.stringify(actual) === JSON.stringify(expected));
}

const REC = [
  { bytes: [1], at: 10000 },
  { bytes: [2], at: 10300 },
  { bytes: [3], at: 10300 },
  { bytes: [4], at: 22300 },
];

// ---- 常量与归一化 ----
check("基准间隔是旧版的 500ms", REPLAY_BASE_INTERVAL_MS === 500);
check("原始间隔最长等 5 秒", REPLAY_ORIGINAL_MAX_GAP_MS === 5000);
check("数字速度原样归一化", normalizeReplaySpeed(0.5) === 0.5 && normalizeReplaySpeed(1) === 1 && normalizeReplaySpeed(2) === 2);
check("下拉框字符串速度归一化", normalizeReplaySpeed("0.5") === 0.5 && normalizeReplaySpeed("2") === 2);
check("字符串首尾空白被忽略", normalizeReplaySpeed(" 1 ") === 1);
check("original 归一化为原始间隔标记", normalizeReplaySpeed("original") === REPLAY_SPEED_ORIGINAL);
check("没传速度默认 1 倍速", normalizeReplaySpeed() === 1 && normalizeReplaySpeed(null) === 1 && normalizeReplaySpeed("") === 1);
throws("不支持的倍速抛错", () => normalizeReplaySpeed(3), "不支持的回放速度");
throws("不支持的字符串速度抛错", () => normalizeReplaySpeed("fast"), "不支持的回放速度");
throws("布尔值速度抛错", () => normalizeReplaySpeed(true), "不支持的回放速度");
throws("NaN 速度抛错", () => normalizeReplaySpeed(NaN), "不支持的回放速度");

// ---- 标签 ----
eq("速度标签", [replaySpeedLabel(0.5), replaySpeedLabel(1), replaySpeedLabel("2"), replaySpeedLabel("original")],
  ["0.5 倍速", "1 倍速", "2 倍速", "原始间隔"]);

// ---- 固定倍速 ----
eq("1 倍速每帧等 500ms（与旧版一致）", replayDelays(REC, 1), [500, 500, 500, 500]);
eq("0.5 倍速每帧等 1000ms", replayDelays(REC, "0.5"), [1000, 1000, 1000, 1000]);
eq("2 倍速每帧等 250ms", replayDelays(REC, 2), [250, 250, 250, 250]);
check("固定倍速不看时间戳，无时间也照常", replayDelayMs([{ bytes: [1], at: null }], 0, 2) === 250);
check("省略速度按 1 倍速算", replayDelayMs(REC, 0) === 500);

// ---- 原始间隔 ----
eq("原始间隔：首帧立即、之后按时间戳差、太长封顶 5 秒",
  replayDelays(REC, "original"), [0, 300, 0, 5000]);
check("原始间隔恰好 5 秒不封顶", replayDelayMs([{ at: 0 }, { at: 5000 }], 1, "original") === 5000);
check("当前帧缺时间戳回落 500ms", replayDelayMs([{ at: 1000 }, { at: null }], 1, "original") === 500);
check("上一帧缺时间戳回落 500ms", replayDelayMs([{ at: null }, { at: 1000 }], 1, "original") === 500);
check("时间戳无效（字符串/负数）回落 500ms",
  replayDelayMs([{ at: "1000" }, { at: 2000 }], 1, "original") === 500 &&
  replayDelayMs([{ at: -5 }, { at: 2000 }], 1, "original") === 500);
check("时间戳倒退回落 500ms", replayDelayMs([{ at: 2000 }, { at: 1000 }], 1, "original") === 500);
check("记录本身缺失也不崩溃", replayDelayMs([{ at: 1000 }, null], 1, "original") === 500);

// ---- 边界与不变性 ----
eq("空录制间隔为空数组", replayDelays([], 2), []);
throws("录制不是数组抛错", () => replayDelays("nope", 1), "不是一个数组");
throws("单帧计算时录制不是数组抛错", () => replayDelayMs(null, 0, 1), "不是一个数组");
throws("帧号越界抛错", () => replayDelayMs(REC, 4, 1), "超出范围");
throws("帧号为负抛错", () => replayDelayMs(REC, -1, 1), "超出范围");
throws("帧号非整数抛错", () => replayDelayMs(REC, 1.5, 1), "超出范围");
const frozen = Object.freeze(REC.map(r => Object.freeze({ ...r })));
eq("深冻结的录制也能算且不改动", replayDelays(frozen, "original"), [0, 300, 0, 5000]);

console.log(fail ? `\n结果：${pass} 通过，${fail} 失败` : `\n结果：${pass} 通过，0 失败`);
process.exit(fail ? 1 : 0);
