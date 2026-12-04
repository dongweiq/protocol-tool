"use strict";
// 流式拆帧器：串口/蓝牙收到的是字节流，可能粘包（一包多帧）、半包（一帧分几包到）、带杂字节。
// 按配置的帧头找帧、按长度字段切帧，逐帧回调。网页工具直接用这个模块（build.py 打包进单文件）。
// 无长度字段的配置（如 Modbus：字节数字段只计数据区，与 v1 长度字段语义不同）：
// 改为从短到长试解析，第一个完整通过校验的前缀就是一帧。

function getParseFrame() {
  if (typeof parseFrame === "function") return parseFrame; // 浏览器单文件：同一 <script> 里的全局函数
  if (typeof require === "function") return require("./parser.js").parseFrame;
  throw new Error("拆帧器需要 parseFrame（无长度字段的配置无法拆帧）");
}

// ASCII 行协议用 src/ascii.js 的行拆分器（按换行切行），与上面同理：浏览器走全局函数，Node 走 require。
function getAsciiModule() {
  if (typeof isAsciiConfig === "function" && typeof createAsciiSplitter === "function") {
    return { isAsciiConfig, createAsciiSplitter };
  }
  if (typeof require === "function") return require("./ascii.js");
  throw new Error("拆帧器需要 ascii 模块（ASCII 行协议配置无法拆帧）");
}

function indexOfSub(arr, sub) {
  outer: for (let i = 0; i + sub.length <= arr.length; i++) {
    for (let j = 0; j < sub.length; j++) if (arr[i + j] !== sub[j]) continue outer;
    return i;
  }
  return -1;
}

function createSplitter(configOrFn, onFrame) {
  // config 可传对象，也可传取配置的函数（网页里用户中途换配置时，拆帧按最新配置走）
  const getConfig = typeof configOrFn === "function" ? configOrFn : () => configOrFn;
  let buf = [];
  let asciiSplitter = null;
  function feed(chunk) {
    const config = getConfig();
    // ASCII 行协议配置：字节流按换行切行，每行回调一次（行字节，不含行尾）。
    if (config && config.frame && config.frame.kind === "ascii") {
      const ascii = getAsciiModule();
      if (!asciiSplitter) asciiSplitter = ascii.createAsciiSplitter(getConfig, onFrame);
      asciiSplitter.feed(chunk);
      return;
    }
    buf.push(...chunk);
    const header = (config.frame && config.frame.header) || [];
    const csSize = (config.frame.checksum && config.frame.checksum.size) || 0;
    const lf = config.frame.lengthField;
    if (!lf) { feedNoLength(config, header, csSize); return; }
    while (buf.length >= 4) {
      const idx = header.length ? indexOfSub(buf, header) : 0;
      if (idx === -1) { buf = header.length > 1 ? buf.slice(-(header.length - 1)) : []; return; }
      if (idx > 0) buf = buf.slice(idx);
      if (buf.length <= lf.offset) return;
      const lenVal = buf[lf.offset];
      const total = config.commandField.offset + lenVal + csSize;
      if (total <= 0 || total > 4096) { buf = buf.slice(1); continue; }
      if (buf.length < total) return;
      onFrame(buf.slice(0, total));
      buf = buf.slice(total);
    }
  }
  function feedNoLength(config, header, csSize) {
    const parse = getParseFrame();
    const minLen = config.commandField.offset + config.commandField.size + csSize + 1;
    while (buf.length >= minLen) {
      if (header.length) {
        const idx = indexOfSub(buf, header);
        if (idx === -1) { buf = header.length > 1 ? buf.slice(-(header.length - 1)) : []; return; }
        if (idx > 0) buf = buf.slice(idx);
      }
      let found = -1;
      for (let end = minLen; end <= buf.length; end++) {
        const r = parse(config, buf.slice(0, end));
        if (r.ok && r.checksumOk) { found = end; break; }
      }
      if (found === -1) {
        if (buf.length > 512) buf = buf.slice(1); // 一直拼不出完整帧，丢一字节重新对齐
        return;
      }
      onFrame(buf.slice(0, found));
      buf = buf.slice(found);
    }
  }
  return { feed, pending: () => [...buf] };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { createSplitter };
}
