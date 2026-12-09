"use strict";
// 协议库排序切换（v0.15）：条目多时按保存时间倒序（默认）或按名称 A→Z 排序显示。
// 纯前端排序函数，不改动库内容；浏览器与 Node 共用（与 library-search.js 同一套写法）。

// 对协议库条目排序，返回新数组，原数组不动：
// - mode 为 "saved"（默认，null / undefined 也按此处理）：按 savedAt 保存时间倒序，
//   最新保存的在最上面；savedAt 解析不出时间的条目视为时间相等，保持原有相对顺序
//   （本机保存时新条目 unshift 到最前面，所以存量顺序本身就是保存时间倒序）；
// - mode 为 "name"：按名称 A→Z 升序，中文条目按拼音排在前面，英文条目按字母 A→Z
//   排在后面（localeCompare "zh-Hans-CN"），英文不区分大小写，名称缺失的条目按空字符串排在最前面；同名条目保持原有相对顺序；
// - list 不是数组、mode 不是 "saved" / "name" 时抛错。
function sortLibrary(list, mode) {
  if (!Array.isArray(list)) throw new Error("协议库不是一个数组，无法排序");
  const m = mode == null ? "saved" : mode;
  if (m !== "saved" && m !== "name") throw new Error("未知的排序方式：" + m + "（应为 saved 或 name）");
  const out = list.slice();
  if (m === "saved") {
    out.sort((a, b) => {
      const ta = Date.parse(a && a.savedAt ? String(a.savedAt) : "");
      const tb = Date.parse(b && b.savedAt ? String(b.savedAt) : "");
      if (isNaN(ta) || isNaN(tb)) return 0;
      return tb - ta;
    });
  } else {
    out.sort((a, b) => {
      const na = a && typeof a.name === "string" ? a.name : "";
      const nb = b && typeof b.name === "string" ? b.name : "";
      return na.localeCompare(nb, "zh-Hans-CN");
    });
  }
  return out;
}

// ---------- 排序选择记忆（v0.16） ----------
// 协议库的排序下拉选择存在本机 localStorage，下次打开沿用上次的选择。
// storage 参数即 localStorage（浏览器里直接传 localStorage）；写成可注入参数是
// 为了让 Node 测试能用假 storage 验证，浏览器与 Node 共用同一份代码。
const LIB_SORT_PREF_KEY = "protocolToolLibrarySortV1";

// 读出上次保存的排序方式：
// - 没存过、存的值不是 "saved" / "name"、storage 不可用或读取抛错，一律回落到
//   默认 "saved"（按保存时间倒序），绝不因为偏好读不到就让页面崩掉。
function loadSortPref(storage) {
  try {
    if (!storage || typeof storage.getItem !== "function") return "saved";
    const v = storage.getItem(LIB_SORT_PREF_KEY);
    return v === "saved" || v === "name" ? v : "saved";
  } catch (e) {
    return "saved";
  }
}

// 保存排序选择：mode 不是 "saved" / "name" 时抛错（与 sortLibrary 的校验一致）；
// storage 不可用或写入抛错（如隐私模式禁写）时返回 false、不抛错，调用方无需处理。
function saveSortPref(storage, mode) {
  if (mode !== "saved" && mode !== "name") throw new Error("未知的排序方式：" + mode + "（应为 saved 或 name）");
  try {
    if (!storage || typeof storage.setItem !== "function") return false;
    storage.setItem(LIB_SORT_PREF_KEY, mode);
    return true;
  } catch (e) {
    return false;
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { sortLibrary, loadSortPref, saveSortPref, LIB_SORT_PREF_KEY };
}
