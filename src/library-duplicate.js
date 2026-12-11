"use strict";
// 协议库条目复制一份（v0.20）：在已有配置上快速生成一个可继续修改的变体。
// 纯函数：不改原库或原条目，副本插在原条目后面，配置本体做深拷贝。

function duplicateLibraryEntry(library, index, savedAt) {
  if (!Array.isArray(library)) throw new Error("协议库不是一个数组");
  if (!Number.isInteger(index) || index < 0 || index >= library.length) throw new Error(`协议库里没有第 ${index + 1} 条`);
  const item = library[index];
  if (!item || typeof item !== "object") throw new Error(`协议库第 ${index + 1} 条不是一个条目`);
  if (typeof item.name !== "string" || !item.name.trim()) throw new Error(`协议库第 ${index + 1} 条没有名字`);

  const baseName = item.name.trim();
  let name = baseName + "（副本）";
  let suffix = 2;
  while (library.some(entry => entry && typeof entry === "object" && entry.name === name)) {
    name = `${baseName}（副本 ${suffix}）`;
    suffix++;
  }

  const copy = { ...item, name };
  if (typeof savedAt === "string" && savedAt.length > 0) copy.savedAt = savedAt;
  if (Object.prototype.hasOwnProperty.call(item, "config") && item.config !== undefined) {
    copy.config = JSON.parse(JSON.stringify(item.config));
  }

  const next = library.slice();
  next.splice(index + 1, 0, copy);
  return next;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { duplicateLibraryEntry };
}
