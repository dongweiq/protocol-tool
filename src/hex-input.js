"use strict";
// hex 输入解析（v0.40）：第 2 块手动解析与打开页面自动解析演示帧共用同一函数。
// 支持三种写法，可混用：
//   - 空格/逗号分隔的单字节：AA 55 07、aa,55,07（一位数也按单字节，如 A = 0x0A）
//   - 连续无空格：AA550721…，自动按两字符一字节拆分（从日志/抓包工具复制过来不用手工加空格）
//   - 混合：AA5507 21 DC05
// 连续段长度为奇数（且超过一位）明确报错，不猜哪一位是多余的；
// 非十六进制字符也报错并指出是哪一段。纯函数，浏览器与 Node 共用。

function parseHexBytes(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("请粘贴一帧十六进制，如 AA 55 07 21 或连续写法 AA550721");
  }
  const parts = text.trim().split(/[\s,]+/).filter(Boolean);
  const bytes = [];
  for (const part of parts) {
    if (!/^[0-9a-fA-F]+$/.test(part)) {
      throw new Error(`有无法识别的十六进制字节：${part}，请检查输入`);
    }
    if (part.length > 2 && part.length % 2 === 1) {
      throw new Error(`连续 hex「${part}」长度为奇数（${part.length} 位），无法按两字符一字节拆分，请检查是否漏了或多了一位`);
    }
    for (let i = 0; i < part.length; i += 2) {
      bytes.push(parseInt(part.slice(i, i + 2), 16));
    }
  }
  if (!bytes.length) {
    throw new Error("请粘贴一帧十六进制，如 AA 55 07 21 或连续写法 AA550721");
  }
  return bytes;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseHexBytes };
}
