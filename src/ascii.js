"use strict";
// ASCII 行协议（配置格式 v1.1）：以换行结尾的文本行，不用按字节数拼帧。
// 两种行模式：
// - delimited：分隔符切 token，如 NMEA $GPGGA,123519,4807.038,N,...*47（逗号分隔、$ 开头、* 后两位是异或校验）
// - keyvalue：每段是 key=value，如 TYPE=STATUS,TEMP=23.5,HUM=53.3（TYPE 的值选命令）
// 字段类型只有三种：number（十进制数，可配 scale/offset/unit）、string（原文）、enum（文本对照）。
// 浏览器（build.py 打包进单文件）与 Node 测试共用同一份代码。

const ASCII_FIELD_TYPES = ["number", "string", "enum"];
const ASCII_MODES = ["delimited", "keyvalue"];
const asciiEvaluateRange = typeof evaluateFieldRange === "function" ? evaluateFieldRange : require("./field-range.js").evaluateFieldRange;

function isAsciiConfig(config) {
  return !!(config && config.frame && config.frame.kind === "ascii");
}

function asciiMode(config) {
  const m = config && config.frame && config.frame.mode;
  return ASCII_MODES.includes(m) ? m : "delimited";
}

function asciiTerminator(config) {
  const t = config && config.frame && config.frame.terminator;
  return t === "\r\n" ? "\r\n" : "\n";
}

function asciiDelimiter(config) {
  const d = config && config.frame && config.frame.delimiter;
  return typeof d === "string" && d ? d : ",";
}

function asciiPrefix(config) {
  const p = config && config.frame && config.frame.prefix;
  return typeof p === "string" ? p : "";
}

function asciiChecksumType(config) {
  const cs = config && config.frame && config.frame.checksum;
  return (cs && cs.type) || "none";
}

// NMEA 校验：$ 与 * 之间全部字符按字节异或，结果两位大写十六进制。
// 标准例句 $GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47 的校验就是 47。
function nmeaChecksum(text) {
  let x = 0;
  for (let i = 0; i < text.length; i++) x ^= text.charCodeAt(i) & 0xFF;
  return x.toString(16).toUpperCase().padStart(2, "0");
}

function asciiBytesToText(bytes) {
  return new TextDecoder().decode(new Uint8Array(bytes || []));
}

function asciiTextToBytes(text) {
  return [...new TextEncoder().encode(text)];
}

// 解析一行文本（不含行尾换行）。返回与 parseFrame 同形的 { ok, errors, fields, command, commandName, raw, checksumOk }，
// 其中 raw 是行文本，fields 里每项的 offset 是该字段所在的 token 序号。
function parseAsciiLine(config, line) {
  const out = { ok: false, errors: [], fields: [], raw: line };
  if (typeof line !== "string") { out.errors.push("行不是文本"); return out; }
  let text = line;
  const prefix = asciiPrefix(config);
  if (prefix) {
    if (!text.startsWith(prefix)) { out.errors.push(`行首前缀不符：应以 ${prefix} 开头`); return out; }
    text = text.slice(prefix.length);
  }
  // 校验（目前 ASCII 只支持 nmea / none）
  const csType = asciiChecksumType(config);
  if (csType === "nmea") {
    const star = text.lastIndexOf("*");
    if (star === -1) { out.errors.push("缺少 NMEA 校验 *HH（行尾应为 * 加两位十六进制）"); return out; }
    const recv = text.slice(star + 1);
    if (!/^[0-9a-fA-F]{2}$/.test(recv)) { out.errors.push(`NMEA 校验格式不对：* 后应为两位十六进制，收到 ${recv}`); return out; }
    const calc = nmeaChecksum(text.slice(0, star));
    out.checksumOk = calc === recv.toUpperCase();
    if (!out.checksumOk) out.errors.push(`校验失败：算出 *${calc}，行内 *${recv.toUpperCase()}`);
    text = text.slice(0, star);
  } else {
    out.checksumOk = true;
  }
  const mode = asciiMode(config);
  const delimiter = asciiDelimiter(config);
  const tokens = text.split(delimiter);
  let cmdKey = null;
  let fieldTokens = null; // delimited 模式：字段按顺序取的 token 数组；keyvalue 模式：不用
  let pairs = null;       // keyvalue 模式：{ key: value }
  if (mode === "delimited") {
    const cf = (config && config.commandField) || {};
    const idx = Number.isInteger(cf.token) ? cf.token : 0;
    if (idx >= tokens.length) { out.errors.push("行太短，没有命令标识"); return out; }
    cmdKey = tokens[idx];
    fieldTokens = tokens.slice(idx + 1);
  } else {
    const cf = (config && config.commandField) || {};
    pairs = {};
    for (const tok of tokens) {
      const sep = (config.frame && config.frame.kvSeparator) || "=";
      const at = tok.indexOf(sep);
      if (at === -1) continue;
      const k = tok.slice(0, at);
      if (!(k in pairs)) pairs[k] = tok.slice(at + sep.length);
    }
    if (!cf.key || !(cf.key in pairs)) { out.errors.push(`行里没有 ${cf.key || "命令标识"} 这样的命令标识（应为 ${cf.key || "?"}=<命令>）`); return out; }
    cmdKey = pairs[cf.key];
  }
  const cmd = (config.commands || {})[cmdKey];
  out.command = cmdKey;
  if (!cmd) { out.errors.push(`未定义的命令 ${cmdKey}`); return out; }
  out.commandName = cmd.name;
  const fields = cmd.fields || [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    let token;
    let offset;
    if (mode === "delimited") {
      offset = ((config.commandField && config.commandField.token) || 0) + 1 + i;
      token = fieldTokens[i];
      if (token === undefined) { out.errors.push(`字段 ${f.name} 缺少数据（行里没有第 ${offset + 1} 个 token）`); break; }
    } else {
      const key = f.key || f.name;
      offset = tokens.findIndex(t => t.startsWith(key + ((config.frame && config.frame.kvSeparator) || "=")));
      token = pairs[key];
      if (token === undefined) { out.errors.push(`字段 ${f.name} 缺少数据（行里没有 ${key}=…）`); break; }
    }
    const item = { name: f.name, offset, size: 1, raw: token };
    if (token === "") {
      // 空 token（如 NMEA 里没定位时留空）：值记 null，不算错。
      item.value = null;
    } else if (f.type === "number") {
      const num = Number(token);
      if (!Number.isFinite(num)) { out.errors.push(`字段 ${f.name} 不是数字：${token}`); break; }
      item.raw = num;
      item.value = num * (f.scale ?? 1) + (f.offset ?? 0);
      const result = asciiEvaluateRange(f, item.value);
      if (result) {
        item.outOfRange = result.outOfRange;
        item.range = { min: result.min, max: result.max };
        if (result.outOfRange) item.rangeWarning = result.warning;
      }
    } else if (f.type === "enum") {
      item.value = (f.choices || {})[token] ?? token;
    } else {
      // string：原文
      item.value = token;
    }
    if (f.unit) item.unit = f.unit;
    out.fields.push(item);
  }
  out.ok = out.errors.length === 0;
  return out;
}

// 解析一帧字节（行文本的 UTF-8 编码，不含行尾换行）：先解码再按行解析。
function parseAsciiBytes(config, bytes) {
  let line = asciiBytesToText(bytes);
  line = line.replace(/\r?\n$/, "");
  const r = parseAsciiLine(config, line);
  r.raw = [...(bytes || [])];
  return r;
}

function asciiFieldText(field, value) {
  if (value === undefined || value === null) return "";
  if (field.type === "enum" && field.choices) {
    const hit = Object.entries(field.choices).find(([, label]) => label === value);
    if (hit) return hit[0];
    return String(value);
  }
  if (field.type === "number") return String(Number(value));
  return String(value);
}

// 拼一行文本（含行尾换行），返回字节数组（与 encodeFrame 同形，方便串口/蓝牙直接发）。
function encodeAsciiText(config, cmdKey, values) {
  const cmd = (config.commands || {})[cmdKey];
  if (!cmd) throw new Error("未定义的命令 " + cmdKey);
  const mode = asciiMode(config);
  const delimiter = asciiDelimiter(config);
  const prefix = asciiPrefix(config);
  let body;
  if (mode === "delimited") {
    const tokens = [cmdKey];
    for (const f of cmd.fields || []) {
      tokens.push(asciiFieldText(f, values ? values[f.name] : undefined));
    }
    body = prefix + tokens.join(delimiter);
  } else {
    const cf = (config && config.commandField) || {};
    const sep = (config.frame && config.frame.kvSeparator) || "=";
    const parts = [(cf.key || "TYPE") + sep + cmdKey];
    for (const f of cmd.fields || []) {
      parts.push((f.key || f.name) + sep + asciiFieldText(f, values ? values[f.name] : undefined));
    }
    body = prefix + parts.join(delimiter);
  }
  if (asciiChecksumType(config) === "nmea") {
    const covered = prefix ? body.slice(prefix.length) : body;
    body += "*" + nmeaChecksum(covered);
  }
  return body + asciiTerminator(config);
}

function encodeAsciiLine(config, cmdKey, values) {
  return asciiTextToBytes(encodeAsciiText(config, cmdKey, values));
}

// 流式行拆帧：字节流按换行切行（\n 与 \r\n 都认），每出一行回调一次行字节（不含行尾）。
// 空行跳过；一行超过 4096 字节还等不到换行时丢掉旧内容重新对齐。
function createAsciiSplitter(configOrFn, onFrame) {
  const getConfig = typeof configOrFn === "function" ? configOrFn : () => configOrFn;
  const decoder = new TextDecoder();
  let text = "";
  function feed(chunk) {
    text += decoder.decode(new Uint8Array(chunk || []), { stream: true });
    let idx;
    while ((idx = text.indexOf("\n")) !== -1) {
      let line = text.slice(0, idx);
      text = text.slice(idx + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      if (line.length === 0) continue;
      onFrame(asciiTextToBytes(line));
    }
    if (text.length > 4096) text = text.slice(-512);
  }
  return { feed, pending: () => text };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    ASCII_FIELD_TYPES, ASCII_MODES,
    isAsciiConfig, asciiMode, asciiTerminator, asciiDelimiter, asciiPrefix, asciiChecksumType,
    nmeaChecksum, asciiBytesToText, asciiTextToBytes,
    parseAsciiLine, parseAsciiBytes, encodeAsciiText, encodeAsciiLine, createAsciiSplitter,
  };
}
