"use strict";
// 录制记录按命令过滤查看（v0.21）、hex 子串搜索（v0.36）、命中高亮（v0.38）
// 与命令占比小结（v0.42）：录制列表太长时，按命令字或原始字节 hex 子串筛出
// 只看目标帧，并标出命中位置；占比小结一眼看出整段录制里哪类帧占大头。
// 纯函数，不改动录制数据本身；浏览器与 Node 共用（与 recording.js 同一套写法）。
// 命令字按当前配置提取：二进制协议读 commandField 的 offset/size 字节，
// ASCII 行协议读 delimited 的命令 token 或 keyvalue 的命令键值；提取不到记为 null（无法识别）。

const RECORDING_FILTER_ALL = "all";
const RECORDING_FILTER_UNKNOWN = "__unknown__";

// 从一帧字节里按配置提取命令键（如 "0x21" / "GPGGA" / "STATUS"），提取不到返回 null。
function recordingCommandKey(config, bytes) {
  if (!config || typeof config !== "object") return null;
  if (!Array.isArray(bytes) || bytes.length === 0) return null;
  const frame = config.frame || {};
  const cf = config.commandField || {};
  if (frame.kind === "ascii") {
    let text;
    try { text = new TextDecoder().decode(new Uint8Array(bytes)); }
    catch (e) { return null; }
    text = text.replace(/[\r\n]+$/, "");
    const prefix = typeof frame.prefix === "string" ? frame.prefix : "";
    if (prefix) {
      if (!text.startsWith(prefix)) return null;
      text = text.slice(prefix.length);
    }
    if (frame.checksum && frame.checksum.type === "nmea") {
      const star = text.lastIndexOf("*");
      if (star !== -1) text = text.slice(0, star);
    }
    const delimiter = typeof frame.delimiter === "string" && frame.delimiter ? frame.delimiter : ",";
    const tokens = text.split(delimiter);
    if (frame.mode === "keyvalue") {
      if (!cf.key) return null;
      const sep = typeof frame.kvSeparator === "string" && frame.kvSeparator ? frame.kvSeparator : "=";
      for (const tok of tokens) {
        const at = tok.indexOf(sep);
        if (at !== -1 && tok.slice(0, at) === cf.key) {
          const v = tok.slice(at + sep.length);
          return v === "" ? null : v;
        }
      }
      return null;
    }
    const idx = Number.isInteger(cf.token) && cf.token >= 0 ? cf.token : 0;
    const v = tokens[idx];
    return v === undefined || v === "" ? null : v;
  }
  const offset = cf.offset;
  const size = cf.size;
  if (!Number.isInteger(offset) || offset < 0) return null;
  if (!Number.isInteger(size) || size <= 0) return null;
  if (bytes.length < offset + size) return null;
  let val = 0;
  for (let i = 0; i < size; i++) {
    const b = bytes[offset + i];
    if (!Number.isInteger(b) || b < 0 || b > 255) return null;
    val = val * 256 + b;
  }
  return "0x" + val.toString(16).toUpperCase().padStart(Math.max(2, size * 2), "0");
}

// 给每条录制记录标注命令：返回 [{index, record, command, commandName}]，
// index 是在原录制里的位置（过滤后仍能对上第几帧），command 提取不到为 null，
// commandName 取配置里该命令的名字，未定义/无法识别时为空串。
function annotateRecordings(config, records) {
  if (!Array.isArray(records)) throw new Error("录制记录不是一个数组，无法按命令过滤");
  const commands = (config && config.commands) || {};
  return records.map((record, index) => {
    const command = recordingCommandKey(config, record && record.bytes);
    const def = command ? commands[command] : null;
    return { index, record, command, commandName: def && typeof def.name === "string" ? def.name : "" };
  });
}

// 录制里出现过的命令清单（按首次出现顺序）：[{command, commandName, count}]，
// 无法识别的帧归到 command 为 null 的一项，方便下拉框里也能单独看它们。
function listRecordingCommands(config, records) {
  const out = [];
  const seen = new Map();
  for (const item of annotateRecordings(config, records)) {
    const key = item.command === null ? RECORDING_FILTER_UNKNOWN : item.command;
    if (!seen.has(key)) {
      const entry = { command: item.command, commandName: item.commandName, count: 0 };
      seen.set(key, entry);
      out.push(entry);
    }
    seen.get(key).count++;
  }
  return out;
}

// 十六进制命令键归一化：0x21 / 0X21 / 0x0021 视为同一命令；非十六进制原样返回。
function normalizeRecordingCommand(command) {
  const s = String(command).trim();
  const m = /^0[xX]([0-9a-fA-F]+)$/.exec(s);
  if (!m) return s;
  return "0x" + parseInt(m[1], 16).toString(16).toUpperCase().padStart(2, "0");
}

// 按命令过滤录制记录，返回 annotateRecordings 形状的标注条目（保持原顺序、原下标）：
// - command 为空 / null / undefined / "all" 时返回全部；
// - command 为 "__unknown__" 时只返回无法识别命令的帧；
// - 否则只返回命令键相同的帧，十六进制命令不区分大小写与前导零；
// - 不改动原录制数组，输入不是数组时抛错。
function filterRecordingsByCommand(config, records, command) {
  const annotated = annotateRecordings(config, records);
  if (command === null || command === undefined) return annotated;
  const wanted = String(command).trim();
  if (!wanted || wanted === RECORDING_FILTER_ALL) return annotated;
  if (wanted === RECORDING_FILTER_UNKNOWN) return annotated.filter((item) => item.command === null);
  const target = normalizeRecordingCommand(wanted);
  return annotated.filter((item) => item.command !== null && normalizeRecordingCommand(item.command) === target);
}

// 归一化录制列表的 hex 搜索输入：去掉空白、逗号、冒号与 0x 前缀，统一为大写连续 hex。
function normalizeHexSearchQuery(input) {
  if (input === null || input === undefined) return "";
  let text = String(input).trim();
  if (!text) return "";
  text = text.replace(/[\s,:]/g, "").replace(/0[xX]/g, "");
  if (!text) return "";
  if (!/^[0-9a-fA-F]+$/.test(text)) {
    throw new Error("hex 搜索只能输入十六进制（可带空格、冒号或 0x）");
  }
  return text.toUpperCase();
}

// 字节数组转连续大写 hex（如 [0xAA,0x55] -> "AA55"）；坏字节/空数组返回 null。
function continuousHexOfBytes(bytes) {
  if (!Array.isArray(bytes) || bytes.length === 0
    || bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)) return null;
  return bytes.map((byte) => byte.toString(16).toUpperCase().padStart(2, "0")).join("");
}

// 判断字节数组转成的连续 hex 是否包含搜索子串；坏字节输入只在有搜索词时判为不命中。
function recordingMatchesHex(bytes, query) {
  const wanted = normalizeHexSearchQuery(query);
  if (!wanted) return true;
  const hex = continuousHexOfBytes(bytes);
  return hex !== null && hex.includes(wanted);
}

// 按原始字节 hex 子串过滤已标注的录制条目，保持原顺序与原下标。
function filterRecordingItemsByHex(items, query) {
  if (!Array.isArray(items)) throw new Error("录制条目不是一个数组，无法按 hex 搜索");
  const wanted = normalizeHexSearchQuery(query);
  if (!wanted) return items.slice();
  return items.filter((item) => recordingMatchesHex(item && item.record && item.record.bytes, wanted));
}

// hex 搜索在连续 hex 里的全部命中区间 [{start, end}]（end 不含，按连续 hex 字符计，
// 奇数长度搜索可跨半字节）：重叠或紧挨着的命中合并成一段；空搜索、无命中、
// 坏字节都返回空数组，搜索词非法仍抛错（与 normalizeHexSearchQuery 一致）。
function hexMatchRanges(bytes, query) {
  const wanted = normalizeHexSearchQuery(query);
  if (!wanted) return [];
  const hex = continuousHexOfBytes(bytes);
  if (hex === null) return [];
  const ranges = [];
  for (let at = hex.indexOf(wanted); at !== -1; at = hex.indexOf(wanted, at + 1)) {
    const end = at + wanted.length;
    const last = ranges[ranges.length - 1];
    if (last && at <= last.end) last.end = Math.max(last.end, end);
    else ranges.push({ start: at, end });
  }
  return ranges;
}

// 把逐字标记合并成段：相邻同为命中/未命中的合并，空文本段丢弃。
function mergeHighlightTokens(tokens) {
  const segments = [];
  for (const token of tokens) {
    if (!token.text) continue;
    const last = segments[segments.length - 1];
    if (last && last.highlighted === token.highlighted) last.text += token.text;
    else segments.push({ text: token.text, highlighted: token.highlighted });
  }
  return segments;
}

// 带空格的 hex 显示文本（如 "AA 55 07"）按命中切成段 [{text, highlighted}]，
// 段文本拼起来与原显示一致；字节间的空格只有两侧都命中时才算命中段，
// 高亮背景不断开。空搜索/无命中时整段未命中，坏字节返回空数组。
function hexHighlightSegments(bytes, query) {
  const ranges = hexMatchRanges(bytes, query);
  const hex = continuousHexOfBytes(bytes);
  if (hex === null) return [];
  const hit = new Array(hex.length).fill(false);
  for (const range of ranges) for (let i = range.start; i < range.end; i++) hit[i] = true;
  const tokens = [];
  for (let i = 0; i < hex.length; i++) {
    if (i > 0 && i % 2 === 0) tokens.push({ text: " ", highlighted: hit[i - 1] && hit[i] });
    tokens.push({ text: hex[i], highlighted: hit[i] });
  }
  return mergeHighlightTokens(tokens);
}

// ASCII 帧列表里显示的是文本行而不是 hex：把 hex 命中对应回文本字符切段，
// 任一字节被命中（含只命中半个字节）就标出整个字符。文本长度与字节数对不上
// （如多字节字符）时不猜对应关系，整段未命中返回；空文本返回空数组。
function textHighlightSegmentsForHex(text, bytes, query) {
  const ranges = hexMatchRanges(bytes, query);
  const shown = text === null || text === undefined ? "" : String(text);
  if (!shown) return [];
  if (!Array.isArray(bytes) || shown.length !== bytes.length || ranges.length === 0) {
    return [{ text: shown, highlighted: false }];
  }
  const hit = new Array(bytes.length).fill(false);
  for (const range of ranges) {
    for (let b = Math.floor(range.start / 2); b < Math.ceil(range.end / 2); b++) hit[b] = true;
  }
  return mergeHighlightTokens([...shown].map((ch, i) => ({ text: ch, highlighted: hit[i] })));
}

// 百分比文案：整数不带小数（"80%"），否则一位小数（"33.3%"）；
// 占比小到一位小数显示为 0 时写 "<0.1%"，免得看起来像没有这一类帧。
function formatCommandSharePercent(percent, count) {
  if (!Number.isFinite(percent)) return "";
  if (percent === 0 && count > 0) return "<0.1%";
  return (Number.isInteger(percent) ? String(percent) : percent.toFixed(1)) + "%";
}

// 命令占比：入参是 listRecordingCommands 的结果 [{command, commandName, count}]，
// total 省略时用 count 之和。返回按帧数降序（同数保持原出现顺序）的新数组
// [{command, commandName, count, percent, percentText}]，不改动入参。
// percent 精确到 0.1%，用最大余数法分配余数，total 与 count 之和一致时
// 各项 percent 之和恰为 100，不会出现 33.3+33.3+33.3=99.9 的对不上。
// count 非正整数的条目跳过；空/全坏返回 []；非数组入参抛错。
function commandSharesFromList(commands, total) {
  if (!Array.isArray(commands)) throw new Error("命令清单不是一个数组，无法统计命令占比");
  const entries = [];
  commands.forEach((item, order) => {
    if (!item || typeof item !== "object") return;
    if (!Number.isInteger(item.count) || item.count <= 0) return;
    entries.push({
      command: item.command === undefined ? null : item.command,
      commandName: typeof item.commandName === "string" ? item.commandName : "",
      count: item.count,
      order,
    });
  });
  if (!entries.length) return [];
  const sum = entries.reduce((acc, e) => acc + e.count, 0);
  const denom = Number.isInteger(total) && total > 0 ? total : sum;
  // 先按 0.1% 为单位向下取整，再把差额按余数从大到小逐个补 0.1%。
  let assigned = 0;
  for (const e of entries) {
    const exact = (e.count * 1000) / denom;
    e.tenths = Math.floor(exact);
    e.remainder = exact - e.tenths;
    assigned += e.tenths;
  }
  const target = Math.round((sum * 1000) / denom);
  const byRemainder = entries.slice().sort((a, b) =>
    b.remainder - a.remainder || b.count - a.count || a.order - b.order);
  for (let i = 0; assigned < target && i < byRemainder.length; i++, assigned++) {
    byRemainder[i].tenths++;
  }
  return entries
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .map((e) => {
      const percent = e.tenths / 10;
      return {
        command: e.command,
        commandName: e.commandName,
        count: e.count,
        percent,
        percentText: formatCommandSharePercent(percent, e.count),
      };
    });
}

// 整段录制的命令占比：始终按全部帧算，与命令/状态/hex 过滤互不影响。
function recordingCommandShares(config, records) {
  return commandSharesFromList(listRecordingCommands(config, records),
    Array.isArray(records) ? records.length : undefined);
}

// 占比小结文案，如 "命令占比：0x21 状态上报 8 帧（80%） · 无法识别命令 2 帧（20%）"；
// 空数组/非数组返回 ""，坏条目跳过不崩。
function formatRecordingCommandShares(shares) {
  if (!Array.isArray(shares)) return "";
  const parts = [];
  for (const s of shares) {
    if (!s || typeof s !== "object") continue;
    if (!Number.isInteger(s.count) || s.count <= 0) continue;
    const label = s.command === null || s.command === undefined
      ? "无法识别命令"
      : String(s.command) + (typeof s.commandName === "string" && s.commandName ? " " + s.commandName : "");
    const percentText = typeof s.percentText === "string" && s.percentText
      ? s.percentText
      : formatCommandSharePercent(s.percent, s.count);
    parts.push(`${label} ${s.count} 帧${percentText ? `（${percentText}）` : ""}`);
  }
  return parts.length ? "命令占比：" + parts.join(" · ") : "";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    RECORDING_FILTER_ALL, RECORDING_FILTER_UNKNOWN,
    recordingCommandKey, annotateRecordings, listRecordingCommands, filterRecordingsByCommand,
    normalizeHexSearchQuery, recordingMatchesHex, filterRecordingItemsByHex,
    hexMatchRanges, hexHighlightSegments, textHighlightSegmentsForHex,
    commandSharesFromList, recordingCommandShares, formatRecordingCommandShares,
  };
}
