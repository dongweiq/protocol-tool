"use strict";

function summarizeLibraryEntry(item) {
  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  const entry = isObject(item) ? item : {};
  const config = isObject(entry.config) ? entry.config : {};
  const commands = config.commands;
  let commandCount = 0, fieldCount = 0;
  if (isObject(commands)) {
    const prototype = Object.getPrototypeOf(commands);
    if (prototype === Object.prototype || prototype === null) {
      for (const command of Object.values(commands)) {
        commandCount++;
        if (isObject(command) && Array.isArray(command.fields)) fieldCount += command.fields.length;
      }
    }
  }

  const frame = config.frame;
  let frameLabel = "帧类型未知";
  if (isObject(frame)) {
    if (frame.kind !== "ascii") frameLabel = "二进制帧";
    else if (frame.mode === "delimited") frameLabel = "ASCII 行协议（分隔符）";
    else if (frame.mode === "keyvalue") frameLabel = "ASCII 行协议（key=value）";
    else frameLabel = "ASCII 行协议";
  }
  const versionNote = typeof entry.ver === "string" ? entry.ver.trim() : "";
  return { commandCount, fieldCount, frameLabel, versionNote };
}

function formatLibrarySummary(item) {
  const { commandCount, fieldCount, frameLabel, versionNote } = summarizeLibraryEntry(item);
  const note = versionNote ? `版本备注：${versionNote}` : "无版本备注";
  return `${frameLabel} · ${commandCount} 个命令 · ${fieldCount} 个字段 · ${note}`;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { summarizeLibraryEntry, formatLibrarySummary };
}
