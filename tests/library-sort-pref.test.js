"use strict";
// v0.16 排序选择记忆测试：上次选的排序方式存到本机，下次打开沿用；
// 没存过、存的值非法、存储不可用时一律回落到默认 "saved"，页面不崩。
const { loadSortPref, saveSortPref, LIB_SORT_PREF_KEY } = require("../src/library-sort.js");

function fakeStorage(initial) {
  const data = Object.assign({}, initial);
  return {
    getItem(k) { return k in data ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    _data: data,
  };
}

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

check("偏好 key 是独立的命名空间", LIB_SORT_PREF_KEY === "protocolToolLibrarySortV1");
check("没存过偏好时读出默认 saved", loadSortPref(fakeStorage({})) === "saved");
check("存过 name 时读出 name", loadSortPref(fakeStorage({ [LIB_SORT_PREF_KEY]: "name" })) === "name");
check("存过 saved 时读出 saved", loadSortPref(fakeStorage({ [LIB_SORT_PREF_KEY]: "saved" })) === "saved");
check("存的值非法时回落到 saved", loadSortPref(fakeStorage({ [LIB_SORT_PREF_KEY]: "time" })) === "saved");
check("存的值为空字符串时回落到 saved", loadSortPref(fakeStorage({ [LIB_SORT_PREF_KEY]: "" })) === "saved");
check("storage 为 null 时回落到 saved 且不崩", loadSortPref(null) === "saved");
check("storage 为 undefined 时回落到 saved 且不崩", loadSortPref(undefined) === "saved");
check("storage 没有 getItem 时回落到 saved 且不崩", loadSortPref({}) === "saved");
check("读取抛错时回落到 saved 且不崩", loadSortPref({ getItem() { throw new Error("denied"); } }) === "saved");
check("保存 name 后能读回 name", (() => {
  const s = fakeStorage({});
  return saveSortPref(s, "name") === true && loadSortPref(s) === "name";
})());
check("保存 saved 后能读回 saved", (() => {
  const s = fakeStorage({ [LIB_SORT_PREF_KEY]: "name" });
  return saveSortPref(s, "saved") === true && loadSortPref(s) === "saved";
})());
check("保存后原 storage 里确实写了该 key", (() => {
  const s = fakeStorage({});
  saveSortPref(s, "name");
  return s._data[LIB_SORT_PREF_KEY] === "name";
})());
check("保存未知排序方式抛错", (() => { try { saveSortPref(fakeStorage({}), "time"); return false; } catch (e) { return /未知的排序方式/.test(e.message); } })());
check("保存 null 排序方式抛错", (() => { try { saveSortPref(fakeStorage({}), null); return false; } catch (e) { return /未知的排序方式/.test(e.message); } })());
check("storage 为 null 时保存返回 false 且不崩", saveSortPref(null, "name") === false);
check("写入抛错时保存返回 false 且不崩", saveSortPref({ setItem() { throw new Error("denied"); } }, "name") === false);
check("保存失败不影响读出默认 saved", (() => {
  const s = { setItem() { throw new Error("denied"); }, getItem() { return null; } };
  return saveSortPref(s, "name") === false && loadSortPref(s) === "saved";
})());

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
