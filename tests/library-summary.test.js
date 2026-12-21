"use strict";
const { summarizeLibraryEntry, formatLibrarySummary } = require("../src/library-summary.js");
const robot = require("../examples/robot-status.json");
const gps = require("../examples/gpgga.json");
const sensor = require("../examples/kv-sensor.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function counts(config, commands, fields) {
  const summary = summarizeLibraryEntry({ config });
  return summary.commandCount === commands && summary.fieldCount === fields;
}
function label(frame) {
  return summarizeLibraryEntry({ config: { frame } }).frameLabel;
}
function deepFreeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

check("机器人多命令字段求和", counts(robot, 2, 6));
check("GPGGA 字段数", counts(gps, 1, 14));
check("键值传感器字段数", counts(sensor, 2, 5));
check("未指定 kind 的二进制帧", label(robot.frame) === "二进制帧");
check("非 ascii 的 kind", label({ kind: "binary" }) === "二进制帧");
check("ASCII 分隔符模式", label(gps.frame) === "ASCII 行协议（分隔符）");
check("ASCII 键值模式", label(sensor.frame) === "ASCII 行协议（key=value）");
check("ASCII 缺少模式", label({ kind: "ascii" }) === "ASCII 行协议");
check("ASCII 未知模式", label({ kind: "ascii", mode: "other" }) === "ASCII 行协议");
check("缺少帧定义", label(undefined) === "帧类型未知");
check("非法帧定义", [null, [], "ascii", 1].every(frame => label(frame) === "帧类型未知"));
check("空命令表", counts({ commands: {} }, 0, 0));
check("缺少 fields 不影响其它命令", counts({ commands: { first: {}, second: { fields: [{}] } } }, 2, 1));
check("非数组 fields 不计字段", counts({ commands: { first: { fields: "abc" } } }, 1, 0));
check("非对象命令仍计入命令数", counts({ commands: { first: null, second: 1, third: "abc" } }, 3, 0));
check("数组命令表归零", counts({ commands: [{ fields: [{}] }] }, 0, 0));
check("非普通对象命令表归零", counts({ commands: Object.assign(new Date(), { first: {} }) }, 0, 0));
check("缺少命令表归零", counts({}, 0, 0));
check("版本备注去首尾空白", summarizeLibraryEntry({ ver: "  v3 温度改除以10  " }).versionNote === "v3 温度改除以10");
check("缺少备注不使用配置版本", summarizeLibraryEntry({ config: robot }).versionNote === "");
check("空白备注", summarizeLibraryEntry({ ver: " \t\n" }).versionNote === "");
check("非字符串备注", summarizeLibraryEntry({ ver: 3 }).versionNote === "");

const emptyText = "帧类型未知 · 0 个命令 · 0 个字段 · 无版本备注";
check("坏条目不抛错", [null, undefined, false, 42, "bad", []].every(item => formatLibrarySummary(item) === emptyText));
check("缺失或非法配置不抛错", [undefined, null, [], "bad"].every(config => formatLibrarySummary({ config }) === emptyText));
check("有备注的完整文案", formatLibrarySummary({ config: robot, ver: " v3 温度改除以10 " }) === "二进制帧 · 2 个命令 · 6 个字段 · 版本备注：v3 温度改除以10");
check("无备注的完整文案", formatLibrarySummary({ config: gps }) === "ASCII 行协议（分隔符） · 1 个命令 · 14 个字段 · 无版本备注");
const frozen = deepFreeze({ config: sensor, ver: " v2 " });
const before = JSON.stringify(frozen);
check("深冻结入参不变", summarizeLibraryEntry(frozen).fieldCount === 5 &&
  formatLibrarySummary(frozen).endsWith("版本备注：v2") && JSON.stringify(frozen) === before);

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
