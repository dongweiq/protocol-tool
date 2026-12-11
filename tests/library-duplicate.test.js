"use strict";
// v0.20 新功能测试（协议库条目复制一份）
const { duplicateLibraryEntry } = require("../src/library-duplicate.js");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function throws(name, fn, part) {
  try { fn(); check(name + "（应抛错却没抛）", false); }
  catch (e) { check(name, !part || e.message.includes(part)); }
}
function entry(name, extra) {
  return {
    name,
    ver: "v1",
    savedAt: "旧时间",
    config: { name, nested: { enabled: true }, frame: {}, commands: {} },
    custom: "保留字段",
    ...(extra || {}),
  };
}

const lib = [entry("机器人主控"), entry("温湿度传感器"), entry("旧名字")];
const duplicated = duplicateLibraryEntry(lib, 1, "新时间");
check("副本紧跟原条目后面且名字带（副本）", duplicated[1] === lib[1] && duplicated[2].name === "温湿度传感器（副本）");
check("其他条目顺序不变", duplicated[0] === lib[0] && duplicated[3] === lib[2]);
check("副本保留 ver 与其他自定义字段", duplicated[2].ver === "v1" && duplicated[2].custom === "保留字段");
check("传入 savedAt 时使用新值", duplicated[2].savedAt === "新时间");
check("不传 savedAt 时沿用旧值", duplicateLibraryEntry(lib, 0)[1].savedAt === "旧时间");
check("空 savedAt 时沿用旧值", duplicateLibraryEntry(lib, 0, "")[1].savedAt === "旧时间");
check("非空白 savedAt 原样使用", duplicateLibraryEntry(lib, 0, "   ")[1].savedAt === "   ");
check("config 深拷贝且不是同一对象", duplicated[2].config !== lib[1].config && duplicated[2].config.nested !== lib[1].config.nested);
duplicated[2].config.nested.enabled = false;
check("修改副本嵌套 config 不影响原条目", lib[1].config.nested.enabled === true);
check("返回新数组且原库长度与内容不变", duplicated !== lib && lib.length === 3 && lib[1].name === "温湿度传感器");
check("原条目对象不改动", duplicated[1] === lib[1] && duplicated[2] !== lib[1]);
check("已有（副本）时生成（副本 2）", duplicateLibraryEntry([entry("传感器"), entry("传感器（副本）")], 0)[1].name === "传感器（副本 2）");
check("已有副本和副本 2 时生成（副本 3）", duplicateLibraryEntry([entry("传感器"), entry("传感器（副本）"), entry("传感器（副本 2）")], 0)[1].name === "传感器（副本 3）");
check("原名首尾空白时副本名基于 trim 后的名字", duplicateLibraryEntry([entry("  带空白  ")], 0)[1].name === "带空白（副本）");
check("中文名可以复制", duplicateLibraryEntry([entry("温度传感器")], 0)[1].name === "温度传感器（副本）");
check("没有 config 时副本也没有 config", (() => { const r = duplicateLibraryEntry([{ name: "无配置" }], 0); return !Object.prototype.hasOwnProperty.call(r[1], "config"); })());

throws("库不是数组抛错", () => duplicateLibraryEntry(null, 0), "不是一个数组");
throws("空库抛错", () => duplicateLibraryEntry([], 0), "没有第 1 条");
throws("下标越界抛错", () => duplicateLibraryEntry([entry("a")], 1), "没有第 2 条");
throws("下标为负抛错", () => duplicateLibraryEntry([entry("a")], -1), "没有第 0 条");
throws("下标非整数抛错", () => duplicateLibraryEntry([entry("a")], 0.5), "没有第");
throws("条目非对象抛错", () => duplicateLibraryEntry([null], 0), "不是一个条目");
throws("条目缺失名字抛错", () => duplicateLibraryEntry([{}], 0), "没有名字");
throws("条目名字为空抛错", () => duplicateLibraryEntry([{ name: "" }], 0), "没有名字");
throws("条目名字全空白抛错", () => duplicateLibraryEntry([{ name: "   " }], 0), "没有名字");
throws("条目名字非字符串抛错", () => duplicateLibraryEntry([{ name: 123 }], 0), "没有名字");

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
