"use strict";
// v0.36 录制列表按 hex 子串搜索测试：归一化、匹配、组合过滤与输入保护。
const {
  normalizeHexSearchQuery, recordingMatchesHex, filterRecordingItemsByHex,
} = require("../src/recording-filter.js");
const { filterRecordingsByCommand } = require("../src/recording-filter.js");
const { filterRecordingItemsByStatus } = require("../src/recording-status.js");
const { encodeFrame } = require("../src/encoder.js");
const robot = require("../examples/robot-status.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function indexes(list) { return list.map((item) => item.index).join(","); }
function throwsHex(value) {
  try { normalizeHexSearchQuery(value); return false; }
  catch (e) { return /hex 搜索/.test(e.message); }
}

check("空/null/undefined/纯空白归一为空", normalizeHexSearchQuery("") === ""
  && normalizeHexSearchQuery(null) === "" && normalizeHexSearchQuery(undefined) === ""
  && normalizeHexSearchQuery(" \t\n ") === "");
check("常见分隔写法归一", normalizeHexSearchQuery("AA 55") === "AA55"
  && normalizeHexSearchQuery("aabb") === "AABB" && normalizeHexSearchQuery("AA:BB") === "AABB"
  && normalizeHexSearchQuery("AA,BB") === "AABB");
check("0x 前缀写法归一", normalizeHexSearchQuery("0xAA 0xBB") === "AABB"
  && normalizeHexSearchQuery("0Xaa55") === "AA55" && normalizeHexSearchQuery("0x") === "");
check("奇数长度允许", normalizeHexSearchQuery("abc") === "ABC"
  && normalizeHexSearchQuery("A") === "A");
check("非法字符抛出 hex 搜索错误", throwsHex("AA G1") && throwsHex("ZZ") && throwsHex("AA/BB"));

check("中间/帧头/帧尾子串命中", recordingMatchesHex([0x10, 0xAB, 0xCD, 0xEF], "BC")
  && recordingMatchesHex([0xAB, 0xCD], "AB") && recordingMatchesHex([0xAB, 0xCD], "CD")
  && !recordingMatchesHex([0x10, 0xAB, 0xCD], "BE"));
check("大小写不敏感与奇数长度跨半字节", recordingMatchesHex([0xAB, 0xCD], "bc")
  && recordingMatchesHex([0xAB, 0xCD], "BCD") && recordingMatchesHex([0xAB, 0xCD], "bC"));
check("空 query 恒命中", recordingMatchesHex([], "") && recordingMatchesHex(null, "  "));
check("坏 bytes 非空 query 不抛且不命中", !recordingMatchesHex(null, "AA")
  && !recordingMatchesHex([], "AA") && !recordingMatchesHex([256], "AA")
  && !recordingMatchesHex([-1], "AA") && !recordingMatchesHex([1.5], "AA"));

const frame21 = encodeFrame(robot, "0x21", { "电机转速": 1500, "温度": 36.5, "电量": 87, "状态位": ["运行"] });
const frame21Other = [...frame21]; frame21Other[2] ^= 0xFF;
const records = [{ bytes: frame21 }, { bytes: [0x01, 0xAA] }, { bytes: frame21Other }, { bytes: [0xAA, 0x55] }];
const items = filterRecordingsByCommand(robot, records, "all");
check("空 query 返回全部新数组", filterRecordingItemsByHex(items, "") !== items
  && indexes(filterRecordingItemsByHex(items, "")) === "0,1,2,3");
check("命中保留原 index 与顺序", indexes(filterRecordingItemsByHex(items, "AA")) === "0,1,2,3"
  && indexes(filterRecordingItemsByHex(items, "AA55")) === "0,2,3");
check("与命令/状态过滤叠加", (() => {
  const commandItems = filterRecordingsByCommand(robot, records, "0x21");
  const statusItems = filterRecordingItemsByStatus(commandItems, "ok",
    (item) => ({ status: item.index === 0 ? "ok" : "checksum" }));
  return indexes(filterRecordingItemsByHex(statusItems, "AA")) === "0";
})());
check("非数组条目抛出数组错误", (() => {
  try { filterRecordingItemsByHex(null, "AA"); return false; }
  catch (e) { return /不是一个数组/.test(e.message); }
})());
check("非法 query 错误透传", (() => {
  try { filterRecordingItemsByHex(items, "GG"); return false; }
  catch (e) { return /hex 搜索/.test(e.message); }
})());
check("深冻结条目不被改动", (() => {
  const frozen = Object.freeze(items.map((item) => Object.freeze({
    ...item, record: Object.freeze({ ...item.record, bytes: Object.freeze([...item.record.bytes]) }),
  })));
  const before = JSON.stringify(frozen);
  return indexes(filterRecordingItemsByHex(frozen, "AA55")) === "0,2,3" && JSON.stringify(frozen) === before;
})());
check("ASCII 帧按原始字节 hex 命中", filterRecordingItemsByHex([
  { index: 7, record: { bytes: Array.from(Buffer.from("$GPGGA", "ascii")) } },
], "244750") .length === 1);

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
