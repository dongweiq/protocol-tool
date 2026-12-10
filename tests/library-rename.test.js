"use strict";
// v0.18 新功能测试（协议库条目改名）
const { renameLibraryEntry } = require("../src/library-rename.js");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function throws(name, fn, part) {
  try { fn(); check(name + "（应抛错却没抛）", false); }
  catch (e) { check(name, !part || e.message.includes(part)); }
}
function entry(name) { return { name, ver: "v1", savedAt: "2026-12-10", config: { name, frame: {}, commands: {} } }; }

const lib = [entry("机器人主控"), entry("温湿度传感器"), entry("旧名字")];

// 基本改名
const renamed = renameLibraryEntry(lib, 2, "新名字");
check("改名后该条名字变了", renamed[2].name === "新名字");
check("改名后其他条目顺序与名字不变", renamed[0].name === "机器人主控" && renamed[1].name === "温湿度传感器");
check("改名后版本备注、保存时间、配置本体都保留", renamed[2].ver === "v1" && renamed[2].savedAt === "2026-12-10" && renamed[2].config.name === "旧名字");
check("返回新数组，原库不改动", renamed !== lib && lib[2].name === "旧名字");
check("原条目对象不改动", lib[2] !== renamed[2]);

// 名字清理与无变化
check("新名字首尾空白被去掉", renameLibraryEntry(lib, 0, "  机器人主控 v2  ")[0].name === "机器人主控 v2");
check("新名字和旧名字一样时内容不变且返回新数组", (() => { const r = renameLibraryEntry(lib, 0, "机器人主控"); return r !== lib && r[0].name === "机器人主控" && r.length === 3; })());
check("中文名字能改名", renameLibraryEntry(lib, 1, "温湿度传感器（新版）")[1].name === "温湿度传感器（新版）");

// 失败情况
throws("新名字为空抛错", () => renameLibraryEntry(lib, 0, ""), "不能为空");
throws("新名字全空白抛错", () => renameLibraryEntry(lib, 0, "   "), "不能为空");
throws("新名字不是字符串抛错", () => renameLibraryEntry(lib, 0, 123), "不能为空");
throws("新名字与库里另一条重名抛错", () => renameLibraryEntry(lib, 0, "温湿度传感器"), "已经有");
throws("下标越界抛错", () => renameLibraryEntry(lib, 3, "x"), "没有第 4 条");
throws("下标为负抛错", () => renameLibraryEntry(lib, -1, "x"), "没有第 0 条");
throws("下标非整数抛错", () => renameLibraryEntry(lib, 0.5, "x"), "没有第");
throws("库不是数组抛错", () => renameLibraryEntry(null, 0, "x"), "不是一个数组");
throws("空库改名抛错", () => renameLibraryEntry([], 0, "x"), "没有第 1 条");
throws("条目不是对象抛错", () => renameLibraryEntry([null], 0, "x"), "不是一个条目");

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
