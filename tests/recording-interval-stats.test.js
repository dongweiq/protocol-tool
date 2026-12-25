"use strict";
const { isDeepStrictEqual } = require("util");
const { recordingIntervalStats, formatDurationMs, formatRecordingIntervalStats } = require("../src/recording.js");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

function statsFor(...times) {
  return recordingIntervalStats(times.map(at => ({ at })));
}

const empty = statsFor();
check("空录制各项计数为零，时长和间隔为空", isDeepStrictEqual(empty, {
  frameCount: 0, timedCount: 0, intervalCount: 0, skippedCount: 0,
  durationMs: null, minMs: null, maxMs: null, avgMs: null, medianMs: null,
}));
check("单帧无时长和间隔", isDeepStrictEqual(statsFor(10), { ...empty, frameCount: 1, timedCount: 1 }));
check("无时间帧只计帧数", isDeepStrictEqual(statsFor(null, undefined), { ...empty, frameCount: 2 }));
const regular = statsFor(0, 100, 110, 150);
check("零时间戳有效", regular.timedCount === 4 && regular.intervalCount === 3);
check("最小和最大间隔", regular.minMs === 10 && regular.maxMs === 100);
check("平均间隔与录制时长", regular.avgMs === 50 && regular.durationMs === 150);
check("奇数个间隔按数值排序取中位", regular.medianMs === 40);
check("偶数个间隔取中间两数平均", statsFor(0, 100, 102, 111, 115).medianMs === 6.5);
const same = statsFor(5, 5, 10);
check("相同时间产生零间隔", same.intervalCount === 2 && same.minMs === 0 && same.avgMs === 2.5);
const backwards = statsFor(100, 300, 50, 150);
check("倒退不计入间隔，下一对照常统计", backwards.skippedCount === 1 && backwards.intervalCount === 2 && backwards.avgMs === 150);
check("时长按最晚减最早", backwards.durationMs === 250);
check("全部倒退时没有有效间隔", isDeepStrictEqual(statsFor(9, 6, 2),
  { ...empty, frameCount: 3, timedCount: 3, skippedCount: 2, durationMs: 7 }));
check("无时间帧隔断相邻对但不影响时长", isDeepStrictEqual(statsFor(30, null, 10, undefined, 60),
  { ...empty, frameCount: 5, timedCount: 3, durationMs: 50 }));
check("非法时间戳不计", isDeepStrictEqual(statsFor(NaN, Infinity, -1, "10"), { ...empty, frameCount: 4 }));
let threw = false;
try { recordingIntervalStats({}); } catch (error) { threw = error instanceof TypeError; }
check("非数组抛错", threw);
const frozen = Object.freeze([20, 10, 50].map(at => Object.freeze({ at, bytes: Object.freeze([1]) })));
check("深冻结录制可用且顺序不变", isDeepStrictEqual(recordingIntervalStats(frozen), statsFor(20, 10, 50))
  && isDeepStrictEqual(frozen.map(record => record.at), [20, 10, 50]));

check("毫秒四舍五入", formatDurationMs(12.5) === "13 毫秒" && formatDurationMs(0) === "0 毫秒");
check("秒保留一位小数", formatDurationMs(1250) === "1.3 秒");
check("整秒去掉尾随零", formatDurationMs(1000) === "1 秒");
check("整分钟省略秒数", formatDurationMs(60000) === "1 分钟");
check("剩余秒四舍五入", formatDurationMs(125600) === "2 分 6 秒");
check("满 60 秒进位", formatDurationMs(119500) === "2 分钟");
check("非法时长显示破折号", [NaN, Infinity, -1, null, "5"].every(ms => formatDurationMs(ms) === "—"));

check("缺失统计或空录制文案", formatRecordingIntervalStats() === "暂无录制帧" && formatRecordingIntervalStats(empty) === "暂无录制帧");
check("没有间隔时提示", formatRecordingIntervalStats(statsFor(10)) === "共 1 帧 · 帧间隔暂无法统计（需要至少两帧带时间）");
check("完整统计文案", formatRecordingIntervalStats(regular) === "共 4 帧 · 时长 150 毫秒 · 帧间隔 平均 50 毫秒 / 中位 40 毫秒 / 最小 10 毫秒 / 最大 100 毫秒");
check("追加倒退间隔数", formatRecordingIntervalStats(backwards) === "共 4 帧 · 时长 250 毫秒 · 帧间隔 平均 150 毫秒 / 中位 150 毫秒 / 最小 100 毫秒 / 最大 200 毫秒 · 1 个间隔因时间倒退未计");

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
