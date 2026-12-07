"use strict";
// 协议库按名称搜索过滤（v0.14）：条目多时输入关键字，只显示名称匹配的条目。
// 纯前端过滤函数，不改动库内容；浏览器与 Node 共用（与 library-backup.js 同一套写法）。

// 按名称过滤协议库条目：
// - keyword 为空或全空白时返回全部条目（新数组，原数组不动）；
// - 否则只保留名称包含关键字的条目，匹配不区分大小写、忽略关键字首尾空白；
// - 只按名称匹配，版本备注（ver）不参与匹配；
// - 返回新数组且保持原顺序，输入不是数组时抛错。
function filterLibraryByName(list, keyword) {
  if (!Array.isArray(list)) throw new Error("协议库不是一个数组，无法按名称过滤");
  const kw = String(keyword == null ? "" : keyword).trim().toLowerCase();
  if (!kw) return list.slice();
  return list.filter((item) => {
    const name = item && typeof item.name === "string" ? item.name : "";
    return name.toLowerCase().indexOf(kw) !== -1;
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { filterLibraryByName };
}
