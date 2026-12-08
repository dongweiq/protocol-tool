"use strict";
// v0.15 协议库排序切换测试：默认按保存时间倒序、按名称 A→Z（中文按拼音、
// 英文不区分大小写）、原库不改动、排序与搜索过滤可叠加。
const { sortLibrary } = require("../src/library-sort.js");
const { filterLibraryByName } = require("../src/library-search.js");

const lib = [
  { name: "机器人主控协议", ver: "v3", savedAt: "2026/12/01 10:00:00", config: {} },
  { name: "Modbus RTU 读寄存器", ver: "", savedAt: "2026/12/03 09:00:00", config: {} },
  { name: "BLE 温湿度传感器", ver: "v1", savedAt: "2026/12/02 12:00:00", config: {} },
  { name: "机器人从机协议", ver: "", savedAt: "2026/12/04 08:00:00", config: {} },
];

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function names(list) { return list.map((i) => i.name); }

check("默认（saved）按保存时间倒序", JSON.stringify(names(sortLibrary(lib, "saved"))) === JSON.stringify(["机器人从机协议", "Modbus RTU 读寄存器", "BLE 温湿度传感器", "机器人主控协议"]));
check("mode 省略时默认按保存时间倒序", JSON.stringify(names(sortLibrary(lib))) === JSON.stringify(["机器人从机协议", "Modbus RTU 读寄存器", "BLE 温湿度传感器", "机器人主控协议"]));
check("mode 为 null / undefined 时默认按保存时间倒序", sortLibrary(lib, null)[0].name === "机器人从机协议" && sortLibrary(lib, undefined)[0].name === "机器人从机协议");
check("保存时间已是倒序时顺序不变", JSON.stringify(names(sortLibrary([
  { name: "新", savedAt: "2026/12/04" },
  { name: "旧", savedAt: "2026/12/01" },
], "saved"))) === JSON.stringify(["新", "旧"]));
check("保存时间解析不出的条目保持原有相对顺序", JSON.stringify(names(sortLibrary([
  { name: "甲", savedAt: "未知时间" },
  { name: "乙", savedAt: "2026/12/04" },
  { name: "丙", savedAt: "也不是时间" },
], "saved"))) === JSON.stringify(["甲", "乙", "丙"]));
check("保存时间缺失的条目不崩溃且保持相对顺序", JSON.stringify(names(sortLibrary([
  { name: "甲" },
  { name: "乙", savedAt: "2026/12/04" },
], "saved"))) === JSON.stringify(["甲", "乙"]));
check("按名称 A→Z：中文按拼音在前、英文按字母在后", JSON.stringify(names(sortLibrary(lib, "name"))) === JSON.stringify(["机器人从机协议", "机器人主控协议", "BLE 温湿度传感器", "Modbus RTU 读寄存器"]));
check("按名称排序：中文按拼音（从机在主控前）", names(sortLibrary(lib, "name")).indexOf("机器人从机协议") < names(sortLibrary(lib, "name")).indexOf("机器人主控协议"));
check("按名称排序：大小写混合英文按字母排", JSON.stringify(names(sortLibrary([
  { name: "zebra" }, { name: "Apple" }, { name: "modbus" },
], "name"))) === JSON.stringify(["Apple", "modbus", "zebra"]));
check("按名称排序：同名条目保持原有相对顺序", JSON.stringify(sortLibrary([
  { name: "同名", savedAt: "2026/12/01" },
  { name: "同名", savedAt: "2026/12/04" },
], "name").map((i) => i.savedAt)) === JSON.stringify(["2026/12/01", "2026/12/04"]));
check("按名称排序：名称缺失的条目排在最前面且不崩溃", JSON.stringify(names(sortLibrary([
  { name: "乙" }, { ver: "v1" }, { name: "甲" },
], "name"))) === JSON.stringify([undefined, "甲", "乙"]));
check("空库排序返回空数组", sortLibrary([], "saved").length === 0 && sortLibrary([], "name").length === 0);
check("返回新数组，原库不改动", (() => {
  const before = JSON.stringify(lib);
  const out = sortLibrary(lib, "name");
  out.pop();
  return out !== lib && JSON.stringify(lib) === before && lib.length === 4;
})());
check("先搜索过滤再排序可叠加", JSON.stringify(names(sortLibrary(filterLibraryByName(lib, "机器人"), "name"))) === JSON.stringify(["机器人从机协议", "机器人主控协议"]));
check("非数组输入抛错", (() => { try { sortLibrary(null, "saved"); return false; } catch (e) { return /不是一个数组/.test(e.message); } })());
check("未知排序方式抛错", (() => { try { sortLibrary(lib, "time"); return false; } catch (e) { return /未知的排序方式/.test(e.message); } })());

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
