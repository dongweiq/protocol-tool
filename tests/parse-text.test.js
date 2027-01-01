"use strict";
const { parseFrame, formatParseResultText } = require("../src/parser.js");
const { parseAsciiBytes, asciiTextToBytes } = require("../src/ascii.js");
const { parseHexBytes } = require("../src/hex-input.js");
const robot = require("../examples/robot-status.json");
const sensor = require("../examples/kv-sensor.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

const raw = "AA 55 07 21 DC 05 6D 01 57 01 88 D2";
const bytes = parseHexBytes(raw);
const parsed = parseFrame(robot, bytes);
const snapshot = JSON.stringify(parsed);
const expected = `命令：0x21 状态上报
原始帧：AA 55 07 21 DC 05 6D 01 57 01 88 D2
校验：通过
电机转速：1500 rpm
温度：36.5 ℃
电量：87 %
状态位：运行`;
check("演示帧完整纯文本", formatParseResultText(parsed, raw) === expected);
check("没传原始帧时省略整行", formatParseResultText(parsed) === expected.replace(`原始帧：${raw}\n`, ""));
check("空字符串不生成原始帧行", !formatParseResultText(parsed, "").includes("原始帧："));
check("格式化不改解析结果", JSON.stringify(parsed) === snapshot);

function binaryText(hex) {
  return formatParseResultText(parseFrame(robot, parseHexBytes(hex)), hex);
}
check("枚举显示标签", binaryText("AA 55 03 22 01 32 00 00").includes("\n灯开关：开\n"));
check("未映射的枚举保留数字", binaryText("AA 55 03 22 03 32 00 00").includes("\n灯开关：3\n"));
check("多个状态位用竖线连接", binaryText("AA 55 07 21 DC 05 6D 01 57 05 00 00").includes("\n状态位：运行|充电\n"));
check("无状态位显示无", binaryText("AA 55 07 21 DC 05 6D 01 57 00 00 00").includes("\n状态位：无\n"));
check("超限标记在单位之后", binaryText("AA 55 03 22 01 65 00 00").includes("\n亮度：101 %（超限）\n"));
check("边界值不标超限", binaryText("AA 55 03 22 01 64 00 00").includes("\n亮度：100 %\n"));
const bad = binaryText("AA 55 07 21 DC 05 6D 01 57 01 88 00");
check("校验失败仍保留字段", bad.includes("\n校验：失败\n电机转速：1500 rpm\n"));
check("校验详情在末行", bad.split("\n").pop().startsWith("错误：校验失败："));
const unknown = binaryText("AA 55 01 FF 00 00");
check("未定义命令保留命令字", unknown.startsWith("命令：0xFF\n"));
check("多个错误按解析顺序逐行追加", /\n错误：校验失败：[^\n]+\n错误：未定义的命令 0xFF$/.test(unknown));
check("无法识别时不虚构校验结果", binaryText("01 02") === "命令：无法识别\n原始帧：01 02\n错误：帧头不匹配");

const line = "TYPE=STATUS,TEMP=23.5,HUM=,BAT=0";
const ascii = parseAsciiBytes(sensor, asciiTextToBytes(line + "\r\n"));
const text = formatParseResultText(ascii, line);
check("ASCII 原始帧传行文本而非字节数组", text.startsWith(`命令：STATUS 状态上报\n原始帧：${line}\n校验：通过\n`));
check("ASCII 小数、空值和零值", text.endsWith("温度：23.5 ℃\n湿度：（空） %\n电量：0 %"));
check("ASCII 缺少命令标识仍保留已有校验状态", formatParseResultText(parseAsciiBytes(sensor, asciiTextToBytes("BAT=0"))).startsWith("命令：无法识别\n校验：通过\n错误：行里没有 TYPE"));
check("ASCII 字符串不做 HTML 转义", formatParseResultText(parseAsciiBytes(sensor, asciiTextToBytes("TYPE=ALARM,CODE=A,MSG=<高温>&"))).endsWith("告警信息：<高温>&"));

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
