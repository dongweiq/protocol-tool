"use strict";
// v0.14 协议库按名称搜索过滤测试：关键字只按名称匹配、大小写不敏感、
// 空关键字返回全部、原库不改动、过滤后顺序不变。
const { filterLibraryByName } = require("../src/library-search.js");

const lib = [
  { name: "机器人主控协议", ver: "v3", savedAt: "2026/12/01", config: {} },
  { name: "Modbus RTU 读寄存器", ver: "", savedAt: "2026/12/02", config: {} },
  { name: "BLE 温湿度传感器", ver: "v1", savedAt: "2026/12/03", config: {} },
  { name: "机器人从机协议", ver: "modbus 相关", savedAt: "2026/12/04", config: {} },
];

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function names(list) { return list.map((i) => i.name); }

check("空关键字返回全部条目", JSON.stringify(names(filterLibraryByName(lib, ""))) === JSON.stringify(names(lib)));
check("null / undefined 关键字返回全部条目", filterLibraryByName(lib, null).length === 4 && filterLibraryByName(lib, undefined).length === 4);
check("全空白关键字返回全部条目", filterLibraryByName(lib, "   ").length === 4);
check("中文子串匹配名称", JSON.stringify(names(filterLibraryByName(lib, "机器人"))) === JSON.stringify(["机器人主控协议", "机器人从机协议"]));
check("关键字首尾空白被忽略", names(filterLibraryByName(lib, "  机器人  ")).length === 2);
check("英文匹配不区分大小写", JSON.stringify(names(filterLibraryByName(lib, "modbus"))) === JSON.stringify(["Modbus RTU 读寄存器"]));
check("英文大写关键字同样匹配", JSON.stringify(names(filterLibraryByName(lib, "BLE"))) === JSON.stringify(["BLE 温湿度传感器"]));
check("大小写混合关键字匹配", names(filterLibraryByName(lib, "bLe")).length === 1);
check("无匹配返回空数组", filterLibraryByName(lib, "不存在的协议").length === 0);
check("只按名称匹配，版本备注含关键字也不算", JSON.stringify(names(filterLibraryByName(lib, "modbus 相关"))) === JSON.stringify([]));
check("过滤后保持原顺序", JSON.stringify(names(filterLibraryByName(lib, "协议"))) === JSON.stringify(["机器人主控协议", "机器人从机协议"]));
check("返回新数组，原库不改动", (() => {
  const before = JSON.stringify(lib);
  const out = filterLibraryByName(lib, "机器人");
  out.pop();
  return out !== lib && JSON.stringify(lib) === before && lib.length === 4;
})());
check("空库过滤返回空数组", filterLibraryByName([], "机器人").length === 0);
check("名称缺失的条目不崩溃且不匹配", filterLibraryByName([{ ver: "v1" }, { name: "机器人协议" }], "机器人").length === 1);
check("非数组输入抛错", (() => { try { filterLibraryByName(null, ""); return false; } catch (e) { return /不是一个数组/.test(e.message); } })());

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
