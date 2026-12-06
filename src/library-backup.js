"use strict";
// 协议库整库备份（v0.13）：把本机协议库一次导出为一个 JSON 备份文件，
// 或从备份文件恢复（换电脑不丢配置）。备份文件自带格式标记与版本号，
// 恢复时整条校验：不是备份文件、版本不支持、任一条配置坏了都整份拒绝，
// 不会把半份坏数据写进协议库。
// validateConfig 来自 src/validate.js：Node 下 require，浏览器里 build.py 把它拼进
// 同一个 <script>，顶层函数直接可用（与 presets.js 同一套写法）。

const LIBRARY_BACKUP_FORMAT = "protocol-tool-library-backup";
const LIBRARY_BACKUP_VERSION = 1;

function getBackupValidateConfig() {
  if (typeof require === "function") return require("./validate.js").validateConfig;
  return validateConfig;
}

function cloneJson(v) { return JSON.parse(JSON.stringify(v)); }

// 校验一条备份条目，返回错误字符串（无错返回 null）。
// 条目形状与协议库本地存储一致：{ name, ver, savedAt, config }。
function validateBackupItem(item, index) {
  const label = "第 " + (index + 1) + " 条";
  if (!item || typeof item !== "object" || Array.isArray(item)) return label + "不是一个对象";
  if (typeof item.name !== "string" || !item.name.trim()) return label + "没有配置名称";
  const errs = getBackupValidateConfig()(item.config);
  if (errs.length) return label + "（" + item.name + "）配置校验不通过：" + errs.join("；");
  return null;
}

// 导出：整库序列化为带缩进的 JSON 文本（末尾换行），导出前逐条校验，坏配置直接抛错。
// 空库也能导出（items 为空数组），恢复空备份就是清空协议库。
function serializeLibraryBackup(list) {
  if (!Array.isArray(list)) throw new Error("协议库不是一个数组，无法导出备份");
  const items = [];
  for (let i = 0; i < list.length; i++) {
    const err = validateBackupItem(list[i], i);
    if (err) throw new Error("备份导出失败：" + err);
    const item = list[i];
    items.push({ name: item.name, ver: item.ver || "", savedAt: item.savedAt || "", config: cloneJson(item.config) });
  }
  const backup = {
    format: LIBRARY_BACKUP_FORMAT,
    version: LIBRARY_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    count: items.length,
    items,
  };
  return JSON.stringify(backup, null, 2) + "\n";
}

// 恢复：解析一段备份文件文本，合法且逐条校验通过才返回条目；否则返回 ok:false 与原因。
// 兼容两种输入：带 format 标记的标准备份文件；或直接是一组条目的纯数组（手写/旧格式）。
function parseLibraryBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { return { ok: false, error: "不是合法的 JSON：" + e.message }; }
  let items;
  if (Array.isArray(data)) {
    items = data;
  } else if (data && typeof data === "object") {
    if (data.format !== LIBRARY_BACKUP_FORMAT) return { ok: false, error: "不是协议库备份文件（缺少格式标记 " + LIBRARY_BACKUP_FORMAT + "）" };
    if (data.version !== LIBRARY_BACKUP_VERSION) return { ok: false, error: "不支持的备份版本：" + data.version + "（本工具只认版本 " + LIBRARY_BACKUP_VERSION + "）" };
    if (!Array.isArray(data.items)) return { ok: false, error: "备份文件里没有 items 条目数组" };
    items = data.items;
  } else {
    return { ok: false, error: "备份文件顶层应为对象或条目数组" };
  }
  const errors = [];
  for (let i = 0; i < items.length; i++) {
    const err = validateBackupItem(items[i], i);
    if (err) errors.push(err);
  }
  if (errors.length) return { ok: false, error: "备份文件校验不通过：" + errors.join("；") };
  return {
    ok: true,
    items: items.map(item => ({ name: item.name, ver: item.ver || "", savedAt: item.savedAt || "", config: cloneJson(item.config) })),
  };
}

// 合并恢复：按名称合并，同名条目替换旧的（位置不变），新名字追加到末尾；不改动原数组。
function mergeLibraryBackup(existing, imported) {
  const out = (existing || []).map(item => ({ ...item, config: cloneJson(item.config) }));
  for (const item of (imported || [])) {
    const idx = out.findIndex(e => e.name === item.name);
    const copy = { name: item.name, ver: item.ver || "", savedAt: item.savedAt || "", config: cloneJson(item.config) };
    if (idx >= 0) out[idx] = copy; else out.push(copy);
  }
  return out;
}

// 替换恢复：整库换成备份里的条目（深拷贝，调用方拿到的是独立副本）。
function replaceLibraryBackup(imported) {
  return (imported || []).map(item => ({ name: item.name, ver: item.ver || "", savedAt: item.savedAt || "", config: cloneJson(item.config) }));
}

// 备份文件名：protocol-library-backup-YYYY-MM-DD.json（本地日期，便于按天区分）。
function backupFileName(date) {
  const d = date || new Date();
  const pad = n => String(n).padStart(2, "0");
  return "protocol-library-backup-" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + ".json";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    LIBRARY_BACKUP_FORMAT,
    LIBRARY_BACKUP_VERSION,
    serializeLibraryBackup,
    parseLibraryBackup,
    mergeLibraryBackup,
    replaceLibraryBackup,
    backupFileName,
    validateBackupItem,
  };
}
