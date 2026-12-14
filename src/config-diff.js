"use strict";
// 协议配置差异比较（v0.23）：以旧配置 a、新配置 b 为基准，纯函数且不改动入参。

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function assertConfig(value, label) {
  if (!isPlainObject(value)) throw new Error(`${label}不是一个普通对象`);
}

function equalValue(before, after) {
  if (before === after) return true;
  if (typeof before !== typeof after || before === null || after === null) return false;
  if (Array.isArray(before) || Array.isArray(after)) {
    if (!Array.isArray(before) || !Array.isArray(after) || before.length !== after.length) return false;
    return before.every((item, index) => equalValue(item, after[index]));
  }
  if (typeof before === "object") {
    const beforeKeys = Object.keys(before).sort();
    const afterKeys = Object.keys(after).sort();
    return beforeKeys.length === afterKeys.length && beforeKeys.every((key, index) => key === afterKeys[index] && equalValue(before[key], after[key]));
  }
  return false;
}

function leafChanges(from, to, path, out) {
  const fromObj = isPlainObject(from);
  const toObj = isPlainObject(to);
  if (fromObj && toObj) {
    const keys = Array.from(new Set(Object.keys(from).concat(Object.keys(to)))).sort();
    if (!keys.length && !equalValue(from, to)) out.push({ path, from, to });
    keys.forEach(key => leafChanges(from[key], to[key], path ? `${path}.${key}` : key, out));
    return;
  }
  if (fromObj && to === undefined) {
    const keys = Object.keys(from).sort();
    if (!keys.length) out.push({ path, from, to });
    keys.forEach(key => leafChanges(from[key], undefined, path ? `${path}.${key}` : key, out));
    return;
  }
  if (toObj && from === undefined) {
    const keys = Object.keys(to).sort();
    if (!keys.length) out.push({ path, from, to });
    keys.forEach(key => leafChanges(undefined, to[key], path ? `${path}.${key}` : key, out));
    return;
  }
  if (!equalValue(from, to)) out.push({ path, from, to });
}

function objectChanges(from, to) {
  const out = [];
  const before = isPlainObject(from) ? from : {};
  const after = isPlainObject(to) ? to : {};
  const keys = Array.from(new Set(Object.keys(before).concat(Object.keys(after)))).sort();
  keys.forEach(key => leafChanges(before[key], after[key], key, out));
  return out;
}

function normalizeCommandKey(key) {
  const text = String(key);
  const match = /^0[xX]([0-9a-fA-F]+)$/.exec(text);
  return match ? `0x${match[1].replace(/^0+/, "").toUpperCase() || "0"}` : text;
}

function commandMap(commands) {
  const map = new Map();
  Object.keys(isPlainObject(commands) ? commands : {}).forEach(rawKey => {
    map.set(normalizeCommandKey(rawKey), { rawKey, value: commands[rawKey] || {} });
  });
  return map;
}

function fieldMap(fields) {
  const map = new Map();
  (Array.isArray(fields) ? fields : []).forEach(field => {
    if (field && typeof field === "object" && typeof field.name === "string") map.set(field.name, field);
  });
  return map;
}

function diffConfigs(a, b) {
  assertConfig(a, "旧配置");
  assertConfig(b, "新配置");
  const metaChanges = [];
  ["name", "version"].forEach(prop => {
    if (!equalValue(a[prop], b[prop])) metaChanges.push({ prop, from: a[prop], to: b[prop] });
  });
  const frameChanges = objectChanges(a.frame, b.frame);
  const commandFieldChanges = objectChanges(a.commandField, b.commandField);
  const oldCommands = commandMap(a.commands);
  const newCommands = commandMap(b.commands);
  const addedCommands = [];
  const removedCommands = [];
  const changedCommands = [];
  newCommands.forEach((entry, key) => {
    if (!oldCommands.has(key)) {
      const fields = Array.isArray(entry.value.fields) ? entry.value.fields : [];
      addedCommands.push({ key: entry.rawKey, name: typeof entry.value.name === "string" ? entry.value.name : "", fieldCount: fields.length });
    }
  });
  oldCommands.forEach((entry, key) => {
    if (!newCommands.has(key)) {
      const fields = Array.isArray(entry.value.fields) ? entry.value.fields : [];
      removedCommands.push({ key: entry.rawKey, name: typeof entry.value.name === "string" ? entry.value.name : "", fieldCount: fields.length });
    }
  });
  newCommands.forEach((newEntry, key) => {
    const oldEntry = oldCommands.get(key);
    if (!oldEntry) return;
    const oldFields = Array.isArray(oldEntry.value.fields) ? oldEntry.value.fields : [];
    const newFields = Array.isArray(newEntry.value.fields) ? newEntry.value.fields : [];
    const oldFieldMap = fieldMap(oldFields);
    const newFieldMap = fieldMap(newFields);
    const addedFields = newFields.filter(field => field && typeof field.name === "string" && !oldFieldMap.has(field.name)).map(field => field.name);
    const removedFields = oldFields.filter(field => field && typeof field.name === "string" && !newFieldMap.has(field.name)).map(field => field.name);
    const changedFields = [];
    newFields.forEach(field => {
      if (!field || typeof field.name !== "string" || !oldFieldMap.has(field.name)) return;
      const before = oldFieldMap.get(field.name);
      const props = Array.from(new Set(Object.keys(before).concat(Object.keys(field))))
        .filter(prop => prop !== "name").sort();
      const changes = props.filter(prop => !equalValue(before[prop], field[prop]))
        .map(prop => ({ prop, from: before[prop], to: field[prop] }));
      if (changes.length) changedFields.push({ name: field.name, changes });
    });
    const commonOld = oldFields.filter(field => field && typeof field.name === "string" && newFieldMap.has(field.name)).map(field => field.name);
    const commonNew = newFields.filter(field => field && typeof field.name === "string" && oldFieldMap.has(field.name)).map(field => field.name);
    const reordered = commonOld.some((name, index) => name !== commonNew[index]);
    const nameFrom = typeof oldEntry.value.name === "string" ? oldEntry.value.name : "";
    const nameTo = typeof newEntry.value.name === "string" ? newEntry.value.name : "";
    if (nameFrom !== nameTo || addedFields.length || removedFields.length || changedFields.length || reordered) {
      changedCommands.push({ key: newEntry.rawKey, nameFrom, nameTo, addedFields, removedFields, changedFields, reordered });
    }
  });
  const summary = {
    addedCommands: addedCommands.length,
    removedCommands: removedCommands.length,
    changedCommands: changedCommands.length,
    addedFields: changedCommands.reduce((count, command) => count + command.addedFields.length, 0),
    removedFields: changedCommands.reduce((count, command) => count + command.removedFields.length, 0),
    changedFields: changedCommands.reduce((count, command) => count + command.changedFields.length, 0),
  };
  const identical = !metaChanges.length && !frameChanges.length && !commandFieldChanges.length &&
    !addedCommands.length && !removedCommands.length && !changedCommands.length;
  return { identical, metaChanges, frameChanges, commandFieldChanges, addedCommands, removedCommands, changedCommands, summary };
}

function formatDiffValue(value) {
  if (value === undefined) return "（无）";
  if (value === null) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function formatConfigDiff(diff, nameA, nameB) {
  const labelA = nameA || "未命名配置";
  const labelB = nameB || "未命名配置";
  const lines = [`对比：「${labelA}」→「${labelB}」`];
  if (diff.identical) return lines.concat("两份配置完全一致，没有差异。").join("\n");
  if (diff.metaChanges.length) {
    lines.push("基本信息：");
    diff.metaChanges.forEach(change => lines.push(`  ${change.prop === "name" ? "名称" : "版本"}：${formatDiffValue(change.from)} → ${formatDiffValue(change.to)}`));
  }
  if (diff.frameChanges.length) {
    lines.push("帧结构 frame：");
    diff.frameChanges.forEach(change => lines.push(`  ${change.path}：${formatDiffValue(change.from)} → ${formatDiffValue(change.to)}`));
  }
  if (diff.commandFieldChanges.length) {
    lines.push("命令字段 commandField：");
    diff.commandFieldChanges.forEach(change => lines.push(`  ${change.path}：${formatDiffValue(change.from)} → ${formatDiffValue(change.to)}`));
  }
  if (diff.addedCommands.length) {
    lines.push(`新增命令（${diff.addedCommands.length} 条）：`);
    diff.addedCommands.forEach(command => lines.push(`  + ${command.key}${command.name ? ` ${command.name}` : ""}（${command.fieldCount} 个字段）`));
  }
  if (diff.removedCommands.length) {
    lines.push(`删除命令（${diff.removedCommands.length} 条）：`);
    diff.removedCommands.forEach(command => lines.push(`  - ${command.key}${command.name ? ` ${command.name}` : ""}（${command.fieldCount} 个字段）`));
  }
  if (diff.changedCommands.length) {
    lines.push(`改动命令（${diff.changedCommands.length} 条）：`);
    diff.changedCommands.forEach(command => {
      lines.push(`  ${command.key} ${command.nameFrom === command.nameTo ? command.nameTo : `${command.nameFrom} → ${command.nameTo}`}`.trimEnd());
      command.addedFields.forEach(name => lines.push(`    + 字段 ${name}`));
      command.removedFields.forEach(name => lines.push(`    - 字段 ${name}`));
      command.changedFields.forEach(field => field.changes.forEach(change => lines.push(`    字段 ${field.name}：${change.prop} ${formatDiffValue(change.from)} → ${formatDiffValue(change.to)}`)));
      if (command.reordered) lines.push("    字段顺序有变化（共有字段的相对顺序不同）");
    });
  }
  const summary = diff.summary;
  lines.push(`汇总：新增命令 ${summary.addedCommands} 条、删除命令 ${summary.removedCommands} 条、改动命令 ${summary.changedCommands} 条；新增字段 ${summary.addedFields} 个、删除字段 ${summary.removedFields} 个、改动字段 ${summary.changedFields} 个。`);
  return lines.join("\n");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { diffConfigs, formatConfigDiff, formatDiffValue };
}
