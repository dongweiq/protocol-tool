"use strict";
// 协议库条目改名（v0.18）：存进协议库的配置名起错了、或版本迭代后想换个名字，
// 不用删了重存，直接在原条目上改名。纯函数：只改名字，不动版本备注、保存时间与配置本体。
// 按下标定位（与搜索过滤后删除同一思路：列表被过滤/排序后，下标可能对不上整库，
// 调用方先用 indexOf(item) 在整库里找到条目本身的位置再传进来）。

function renameLibraryEntry(library, index, newName) {
  if (!Array.isArray(library)) throw new Error("协议库不是一个数组");
  if (!Number.isInteger(index) || index < 0 || index >= library.length) throw new Error(`协议库里没有第 ${index + 1} 条`);
  const name = typeof newName === "string" ? newName.trim() : "";
  if (!name) throw new Error("新名字不能为空");
  const item = library[index];
  if (!item || typeof item !== "object") throw new Error(`协议库第 ${index + 1} 条不是一个条目`);
  if (item.name === name) return library.slice();
  if (library.some((e, i) => i !== index && e && e.name === name)) throw new Error(`协议库里已经有「${name}」了，换个名字`);
  const next = library.slice();
  next[index] = { ...item, name };
  return next;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { renameLibraryEntry };
}
