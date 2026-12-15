"use strict";
// 配置校验：团队里多人改配置时，先校验再使用，把错误拦在联调之前。
// 返回错误字符串数组，空数组表示通过。
// 二进制配置（v1）与 ASCII 行协议配置（v1.1）分开校验：ASCII 行没有帧头/长度字段，
// 命令键是文本（如 GPGGA），字段类型只有 number / string / enum。

const KNOWN_TYPES = ["uint8", "int8", "uint16", "int16", "uint32", "int32", "float32", "enum", "bits", "bytes"];
const KNOWN_CHECKSUMS = ["crc16_modbus", "sum8", "xor8", "none"];
const ASCII_CFG_TYPES = ["number", "string", "enum"];
const ASCII_CFG_CHECKSUMS = ["nmea", "none"];
const ASCII_CFG_MODES = ["delimited", "keyvalue"];

function validateConfig(config) {
  const errors = [];
  if (!config || typeof config !== "object") return ["配置不是一个对象"];
  const fr = config.frame;
  const isAscii = !!(fr && fr.kind === "ascii");
  if (!fr) errors.push("缺少 frame 帧结构定义");
  else if (isAscii) {
    const mode = fr.mode || "delimited";
    if (!ASCII_CFG_MODES.includes(mode)) errors.push(`frame.mode 不支持：${mode}（ASCII 行协议只支持 ${ASCII_CFG_MODES.join("/")}）`);
    if (fr.terminator !== undefined && fr.terminator !== "\n" && fr.terminator !== "\r\n") errors.push("frame.terminator 只能是 \\n 或 \\r\\n");
    if (fr.delimiter !== undefined && (typeof fr.delimiter !== "string" || !fr.delimiter)) errors.push("frame.delimiter 必须是非空字符串");
    if (fr.prefix !== undefined && typeof fr.prefix !== "string") errors.push("frame.prefix 必须是字符串");
    if (fr.checksum && !ASCII_CFG_CHECKSUMS.includes(fr.checksum.type)) errors.push(`ASCII 行协议只支持 ${ASCII_CFG_CHECKSUMS.join("/")} 校验，不支持 ${fr.checksum.type}`);
    if (fr.lengthField) errors.push("ASCII 行协议不需要 lengthField（行以换行结尾）");
    if (fr.header) errors.push("ASCII 行协议不需要 frame.header（行首用 frame.prefix 匹配）");
    if (mode === "keyvalue" && fr.kvSeparator !== undefined && (typeof fr.kvSeparator !== "string" || !fr.kvSeparator)) errors.push("frame.kvSeparator 必须是非空字符串");
  } else {
    if (fr.kind !== undefined && fr.kind !== "binary") errors.push(`不支持的 frame.kind：${fr.kind}（应为 binary 或 ascii）`);
    if (!Array.isArray(fr.header) || fr.header.length === 0) errors.push("frame.header 帧头为空");
    else if (fr.header.some(b => typeof b !== "number" || b < 0 || b > 255)) errors.push("frame.header 里有超出 0-255 的值");
    if (fr.checksum && !KNOWN_CHECKSUMS.includes(fr.checksum.type)) errors.push(`不支持的校验类型：${fr.checksum.type}（v1 支持 ${KNOWN_CHECKSUMS.join("/")}）`);
    if (fr.lengthField && fr.header && fr.lengthField.offset < fr.header.length) errors.push("长度字段位置和帧头重叠了");
  }
  const cf = config.commandField;
  if (!cf) errors.push("缺少 commandField 命令字段定义");
  else if (isAscii) {
    const mode = (fr && fr.mode) || "delimited";
    if (mode === "delimited") {
      if (!Number.isInteger(cf.token) || cf.token < 0) errors.push("delimited 模式下 commandField.token 必须是非负整数（命令所在的 token 序号）");
    } else {
      if (typeof cf.key !== "string" || !cf.key) errors.push("keyvalue 模式下 commandField.key 必须是非空字符串（命令标识的键名，如 TYPE）");
    }
  }
  if (!config.commands || Object.keys(config.commands).length === 0) errors.push("commands 里一条命令都没有");
  for (const [key, cmd] of Object.entries(config.commands || {})) {
    if (isAscii) {
      if (!key || /^0x/i.test(key)) errors.push(`ASCII 命令键应为文本（如 GPGGA），不是十六进制：${key}`);
    } else if (!/^0x[0-9a-fA-F]+$/.test(key)) errors.push(`命令键格式不对：${key}（应为 0x21 这种形式）`);
    if (!cmd.fields || cmd.fields.length === 0) { errors.push(`命令 ${key} 没有字段`); continue; }
    const seen = new Set();
    for (const f of cmd.fields) {
      if (!f.name) errors.push(`命令 ${key} 里有字段没写名字`);
      else if (seen.has(f.name)) errors.push(`命令 ${key} 里字段名重复：${f.name}`);
      seen.add(f.name);
      if ("min" in f || "max" in f) {
        for (const bound of ["min", "max"]) {
          if (bound in f && !Number.isFinite(f[bound])) errors.push(`字段 ${f.name} 的 ${bound} 必须是有限数字`);
        }
        if (Number.isFinite(f.min) && Number.isFinite(f.max) && f.min > f.max) errors.push(`字段 ${f.name} 的 min 不能大于 max`);
        const numeric = isAscii ? f.type === "number" : ["uint8", "int8", "uint16", "int16", "uint32", "int32", "float32"].includes(f.type);
        if (!numeric) errors.push(`字段 ${f.name} 的值域只对数值字段生效`);
      }
      if (isAscii) {
        if (!ASCII_CFG_TYPES.includes(f.type)) errors.push(`字段 ${f.name} 类型不支持：${f.type}（ASCII 行协议只支持 ${ASCII_CFG_TYPES.join("/")}）`);
        if (f.type === "enum" && (!f.choices || Object.keys(f.choices).length === 0)) errors.push(`字段 ${f.name} 是 enum 类型，必须给 choices 枚举对照`);
        if (((fr && fr.mode) || "delimited") === "keyvalue" && f.key !== undefined && typeof f.key !== "string") errors.push(`字段 ${f.name} 的 key 必须是非空字符串`);
      } else {
        if (!KNOWN_TYPES.includes(f.type)) errors.push(`字段 ${f.name} 类型不支持：${f.type}`);
        if (f.type === "bytes" && (!f.size || f.size <= 0)) errors.push(`字段 ${f.name} 是 bytes 类型，必须给正数的 size`);
        if (f.type === "enum" && (!f.choices || Object.keys(f.choices).length === 0)) errors.push(`字段 ${f.name} 是 enum 类型，必须给 choices 枚举对照`);
        if (f.type === "bits") {
          if (!f.bits || Object.keys(f.bits).length === 0) errors.push(`字段 ${f.name} 是 bits 类型，必须给 bits 位对照`);
          else for (const bit of Object.keys(f.bits)) if (Number(bit) < 0 || Number(bit) > 7) errors.push(`字段 ${f.name} 的位定义超出 0-7：bit${bit}`);
        }
      }
      if (f.scale !== undefined && f.scale === 0) errors.push(`字段 ${f.name} 的 scale 不能是 0`);
    }
  }
  return errors;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { validateConfig };
}
