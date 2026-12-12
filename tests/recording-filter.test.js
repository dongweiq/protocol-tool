"use strict";
// v0.21 录制记录按命令过滤查看测试：二进制/ASCII 命令提取、命令清单计数、
// 按命令过滤（含全部/无法识别/十六进制归一化）、原录制不改动。
const {
  RECORDING_FILTER_ALL, RECORDING_FILTER_UNKNOWN,
  recordingCommandKey, annotateRecordings, listRecordingCommands, filterRecordingsByCommand,
} = require("../src/recording-filter.js");
const robot = require("../examples/robot-status.json");
const gpgga = require("../examples/gpgga.json");
const kv = require("../examples/kv-sensor.json");

const enc = new TextEncoder();
const frame21 = [0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05, 0x6D, 0x01, 0x57, 0x01, 0x88, 0xD2];
const frame22 = [0xAA, 0x55, 0x03, 0x22, 0x01, 0x50, 0x00, 0x00];
const frame99 = [0xAA, 0x55, 0x01, 0x99, 0x00, 0x00];
const short = [0xAA, 0x55];
const records = [
  { bytes: frame21, at: 1000 },
  { bytes: frame22, at: 2000 },
  { bytes: frame21, at: 3000 },
  { bytes: frame99, at: 4000 },
  { bytes: short, at: null },
];

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function idx(list) { return list.map((i) => i.index); }

check("二进制帧提取命令字 0x21", recordingCommandKey(robot, frame21) === "0x21");
check("二进制帧提取命令字 0x22", recordingCommandKey(robot, frame22) === "0x22");
check("未定义命令也能提取命令字", recordingCommandKey(robot, frame99) === "0x99");
check("帧太短提取不到命令返回 null", recordingCommandKey(robot, short) === null);
check("空字节/非数组返回 null", recordingCommandKey(robot, []) === null && recordingCommandKey(robot, null) === null);
check("配置缺失返回 null 不崩溃", recordingCommandKey(null, frame21) === null && recordingCommandKey({}, frame21) === null);
check("两字节命令字按大端拼且补零", recordingCommandKey(
  { commandField: { offset: 1, size: 2 }, commands: {} }, [0xAA, 0x00, 0x21, 0x00]) === "0x0021");
check("命令字节越界返回 null", recordingCommandKey(robot, [0xAA, 0x55, 0x07, 300]) === null);
check("ASCII delimited 提取 GPGGA（去掉 $ 前缀与 *HH 校验）",
  recordingCommandKey(gpgga, [...enc.encode("$GPGGA,123519,4807.038,N*47")]) === "GPGGA");
check("ASCII keyvalue 提取 TYPE 的值",
  recordingCommandKey(kv, [...enc.encode("TYPE=STATUS,TEMP=23.5")]) === "STATUS");
check("ASCII keyvalue 缺命令键返回 null",
  recordingCommandKey(kv, [...enc.encode("TEMP=23.5,HUM=53.3")]) === null);
check("ASCII 前缀不符返回 null",
  recordingCommandKey(gpgga, [...enc.encode("GPGGA,123519*47")]) === null);

const annotated = annotateRecordings(robot, records);
check("标注保留原下标与原记录", annotated.length === 5 && annotated[2].index === 2 && annotated[2].record === records[2]);
check("标注带命令名", annotated[0].command === "0x21" && annotated[0].commandName === "状态上报");
check("未定义命令标注命令字但无名字", annotated[3].command === "0x99" && annotated[3].commandName === "");
check("无法识别帧标注 command 为 null", annotated[4].command === null && annotated[4].commandName === "");

const cmds = listRecordingCommands(robot, records);
check("命令清单按首次出现顺序并计数",
  JSON.stringify(cmds.map((c) => [c.command, c.count])) === JSON.stringify([["0x21", 2], ["0x22", 1], ["0x99", 1], [null, 1]]));
check("命令清单带命令名", cmds[0].commandName === "状态上报" && cmds[1].commandName === "灯光状态");
check("空录制命令清单为空", listRecordingCommands(robot, []).length === 0);

check("按 0x21 过滤只留该命令帧且下标对得上", JSON.stringify(idx(filterRecordingsByCommand(robot, records, "0x21"))) === "[0,2]");
check("按 0x22 过滤只留一帧", JSON.stringify(idx(filterRecordingsByCommand(robot, records, "0x22"))) === "[1]");
check("十六进制命令不区分大小写与前导零",
  filterRecordingsByCommand(robot, records, "0X0021").length === 2);
check("全部（all/空/null/undefined）返回所有帧",
  [RECORDING_FILTER_ALL, "", "  ", null, undefined].every((c) => filterRecordingsByCommand(robot, records, c).length === 5));
check("无法识别只留提取不到命令的帧",
  JSON.stringify(idx(filterRecordingsByCommand(robot, records, RECORDING_FILTER_UNKNOWN))) === "[4]");
check("录制里没有的命令过滤结果为空", filterRecordingsByCommand(robot, records, "0x77").length === 0);
check("ASCII 按命令过滤", (() => {
  const recs = [
    { bytes: [...enc.encode("TYPE=STATUS,TEMP=23.5")], at: 1 },
    { bytes: [...enc.encode("TYPE=ALARM,CODE=E1")], at: 2 },
    { bytes: [...enc.encode("TYPE=STATUS,TEMP=24.0")], at: 3 },
  ];
  return JSON.stringify(idx(filterRecordingsByCommand(kv, recs, "STATUS"))) === "[0,2]"
    && listRecordingCommands(kv, recs)[0].commandName === "状态上报";
})());
check("过滤不改动原录制", (() => {
  const before = JSON.stringify(records);
  const out = filterRecordingsByCommand(robot, records, "0x21");
  out.pop();
  return JSON.stringify(records) === before && records.length === 5;
})());
check("非数组录制抛错", (() => {
  try { filterRecordingsByCommand(robot, null, "0x21"); return false; }
  catch (e) { return /不是一个数组/.test(e.message); }
})());
check("记录缺 bytes 不崩溃且归无法识别",
  filterRecordingsByCommand(robot, [{ at: 1 }, { bytes: frame21, at: 2 }], RECORDING_FILTER_UNKNOWN).length === 1);

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
