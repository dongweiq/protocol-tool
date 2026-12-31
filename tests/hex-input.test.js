"use strict";
// v0.40 hex 输入连续无空格写法测试：手动解析与演示帧共用 parseHexBytes。
const { parseHexBytes } = require("../src/hex-input.js");
const { parseDemoFrameInput, autoDemoFrame } = require("../src/demo-frame.js");
const { parseFrame } = require("../src/parser.js");
const robot = require("../examples/robot-status.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function throwsWith(fn, text) {
  try { fn(); return false; } catch (e) { return e.message.includes(text); }
}

const DEMO = [0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05, 0x6D, 0x01, 0x57, 0x01, 0x88, 0xD2];
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check("连续无空格 AA550721… 拆成逐字节", eq(parseHexBytes("AA550721DC056D01570188D2"), DEMO));
check("连续小写也能拆", eq(parseHexBytes("aa550721dc056d01570188d2"), DEMO));
check("空格分隔原写法不变", eq(parseHexBytes("AA 55 07 21 DC 05 6D 01 57 01 88 D2"), DEMO));
check("逗号分隔原写法不变", eq(parseHexBytes("AA,55,07,21"), [0xAA, 0x55, 0x07, 0x21]));
check("混合写法：连续段 + 空格 + 连续段", eq(parseHexBytes("AA5507 21 DC05"), [0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05]));
check("换行分隔的连续段也能拆", eq(parseHexBytes("AA5507\n21DC05"), [0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05]));
check("一位数 token 仍按单字节", eq(parseHexBytes("A 5 FF"), [0x0A, 0x05, 0xFF]));
check("单个字节连续写法", eq(parseHexBytes("FF"), [0xFF]) && eq(parseHexBytes("00"), [0x00]));
check("首尾空白不影响", eq(parseHexBytes("  AA5507 \n"), [0xAA, 0x55, 0x07]));
check("连续帧用默认配置真能解析且校验通过",
  (() => {
    const r = parseFrame(robot, parseHexBytes("AA550721DC056D01570188D2"));
    return r.checksumOk === true && r.fields.length > 0 && r.errors.length === 0;
  })());

check("奇数长度连续 hex 明确报错",
  throwsWith(() => parseHexBytes("AA550"), "奇数"));
check("奇数长度报错带出问题段与位数",
  throwsWith(() => parseHexBytes("AA550"), "AA550") && throwsWith(() => parseHexBytes("AA550"), "5 位"));
check("混合写法里一段奇数也报错",
  throwsWith(() => parseHexBytes("AA55 072"), "奇数"));
check("三位 token 不再被当成一个大字节",
  throwsWith(() => parseHexBytes("1FF"), "奇数"));
check("非十六进制字符报错并指出哪一段",
  throwsWith(() => parseHexBytes("AA55GG"), "AA55GG"));
check("0x 前缀不静默吞掉、明确报错",
  throwsWith(() => parseHexBytes("0xAA55"), "0xAA55"));
check("空输入报错提示粘贴",
  throwsWith(() => parseHexBytes(""), "请粘贴") && throwsWith(() => parseHexBytes("   "), "请粘贴"));
check("非字符串报错不崩溃",
  throwsWith(() => parseHexBytes(null), "请粘贴") && throwsWith(() => parseHexBytes(123), "请粘贴"));
check("只有分隔符报错提示粘贴",
  throwsWith(() => parseHexBytes(" , ,"), "请粘贴"));

check("演示帧共用同一解析：连续写法也能自动解析",
  eq(parseDemoFrameInput("AA550721DC056D01570188D2"), DEMO));
check("演示帧奇数长度静默返回 null 不弹错",
  parseDemoFrameInput("AA550") === null);
check("autoDemoFrame 连续写法给出字节与示例选项",
  (() => {
    const d = autoDemoFrame("AA550721DC056D01570188D2");
    return d && eq(d.bytes, DEMO) && d.options.demo === true
      && d.options.record === false && d.options.trend === false;
  })());

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
