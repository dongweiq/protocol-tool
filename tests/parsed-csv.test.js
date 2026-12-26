"use strict";
const { parsedRecordsToCsv } = require("../src/recording.js");
const { asciiTextToBytes } = require("../src/ascii.js");
const sensor = require("../examples/kv-sensor.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

const temperature = { name: "温度", type: "uint8", scale: 0.5, offset: -1, unit: "℃" };
const config = {
  frame: { checksum: { type: "sum8", size: 1 } },
  commandField: { offset: 0, size: 1 },
  commands: {
    "0x01": { name: "上报", fields: [
      temperature,
      { name: "模式", type: "enum", choices: { 1: "自动" } },
      { name: "状态位", type: "bits", bits: { 0: "运行", 2: "充电" } },
    ] },
    "0x02": { fields: [{ name: "转速", type: "uint32", unit: "rpm" }, temperature] },
  },
};
const records = [
  { at: 0, bytes: [1, 75, 1, 5, 82] },
  { at: null, bytes: [2, 0, 1, 0, 0, 2, 5] },
  { bytes: [1, 75, 1, 5, 0] },
  { bytes: [99, 99] },
  { bytes: [] },
  { bytes: [2, 1, 3] },
  { bytes: [1, 2, 9, 0, 12] },
];
const before = JSON.stringify({ records, config });
const csv = parsedRecordsToCsv(records, config);
const lines = csv.slice(1, -1).split("\n");
const header = "帧号,时间,命令,状态,温度（℃）,模式,状态位,转速（rpm）";
check("中文 CSV 带 UTF-8 BOM", csv.startsWith("\uFEFF帧号"));
check("按配置顺序合并字段、去重并显示单位", lines[0] === header);
check("空录制只出带 BOM 的表头和末尾换行", parsedRecordsToCsv([], config) === "\uFEFF" + header + "\n");
check("每帧一行且末尾换行", lines.length === records.length + 1 && csv.endsWith("\n"));
check("帧号从 1 开始，零时间戳转 ISO，显示命令名称", lines[1].startsWith("1,1970-01-01T00:00:00.000Z,上报,正常,"));
check("数值使用缩放和偏移后的物理值", lines[1].split(",")[4] === "36.5");
check("枚举显示标签", lines[1].split(",")[5] === "自动");
check("bits 用竖线连接标签", lines[1].split(",")[6] === "运行|充电");
check("其他命令独有的末列留空", lines[1].endsWith(","));
check("无时间留空、无名称用命令字、共享字段按列对齐", lines[2] === "2,,0x02,正常,0,,,256");
check("校验失败仍保留可解析字段", lines[3] === "3,,上报,校验失败,36.5,自动,运行|充电,");
check("未定义命令保留命令字", lines[4] === "4,,0x63,未定义命令,,,,");
check("无法识别的帧保留空列", lines[5] === "5,,,无法识别,,,,");
check("字段截断标为解析异常", lines[6] === "6,,0x02,解析异常,,,,");
check("异常后继续导出，零值、未知枚举及空 bits 正确", lines[7] === "7,,上报,正常,0,9,,");
check("不修改记录与配置", JSON.stringify({ records, config }) === before);

const ascii = parsedRecordsToCsv([
  { bytes: asciiTextToBytes("TYPE=STATUS,TEMP=20,HUM=bad,BAT=90") },
  { bytes: asciiTextToBytes("TYPE=ALARM,CODE=A,MSG=过热") },
], sensor);
check("ASCII 解析异常保留已读字段", ascii.includes("\n1,,状态上报,解析异常,,,20,,\n"));
check("ASCII 字符串按命令展开", ascii.endsWith("2,,告警,正常,A,过热,,,\n"));

const escaped = parsedRecordsToCsv([records[0]], {
  ...config,
  commands: { "0x01": { name: '上报"一"', fields: [
    { name: "读,数", type: "enum", choices: { 75: '一行\r\n"二行",三' } },
  ] } },
});
check("表头含逗号加引号", escaped.startsWith('\uFEFF帧号,时间,命令,状态,"读,数"\n'));
check("命令名内的双引号双写", escaped.includes(',"上报""一""",正常,'));
check("标签含换行、引号和逗号时整体转义", escaped.endsWith(',"一行\r\n""二行"",三"\n'));

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
