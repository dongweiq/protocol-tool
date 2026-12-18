"use strict";
// v0.27 录制列表点击单帧解析测试：选中下标归一化、单帧取出与拷贝、
// render 选项（不重新录制/不喂趋势）、二进制与 ASCII 实际解析、过滤后原下标。
const {
  recordingFrameLabel,
  normalizeSelectedRecordingIndex,
  isRecordingFrameSelected,
  getRecordingFrame,
  recordingInspectRenderOptions,
  inspectRecordingFrame,
} = require("../src/recording-inspect.js");
const { filterRecordingsByCommand } = require("../src/recording-filter.js");
const { parseFrame } = require("../src/parser.js");
const { parseAsciiBytes } = require("../src/ascii.js");
const robot = require("../examples/robot-status.json");
const kv = require("../examples/kv-sensor.json");

const enc = new TextEncoder();
const frame21 = [0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05, 0x6D, 0x01, 0x57, 0x01, 0x88, 0xD2];
const frame22 = [0xAA, 0x55, 0x03, 0x22, 0x01, 0x50, 0x00, 0x00];
const frame99 = [0xAA, 0x55, 0x01, 0x99, 0x00, 0x00];
const records = [
  { bytes: frame21, at: 1000 },
  { bytes: frame22, at: 2000 },
  { bytes: frame21, at: 3000 },
  { bytes: frame99, at: null },
];

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function throws(fn, pattern) {
  try { fn(); return false; }
  catch (e) { return pattern.test(e.message); }
}

check("帧号标签从 1 起", recordingFrameLabel(0) === "录制第 1 帧" && recordingFrameLabel(9) === "录制第 10 帧");
check("负下标标签抛错", throws(() => recordingFrameLabel(-1), /下标无效/));
check("非整数下标标签抛错", throws(() => recordingFrameLabel(1.5), /下标无效/) && throws(() => recordingFrameLabel("1"), /下标无效/));

check("有效选中下标原样保留", normalizeSelectedRecordingIndex(records, 2) === 2);
check("没选中归一化为 null", normalizeSelectedRecordingIndex(records, null) === null
  && normalizeSelectedRecordingIndex(records, undefined) === null);
check("选中越界归一化为 null", normalizeSelectedRecordingIndex(records, 4) === null
  && normalizeSelectedRecordingIndex(records, -1) === null);
check("选中非整数归一化为 null", normalizeSelectedRecordingIndex(records, 1.5) === null
  && normalizeSelectedRecordingIndex(records, "1") === null);
check("录制不是数组时选中归一化为 null", normalizeSelectedRecordingIndex(null, 0) === null);
check("空录制选中归一化为 null", normalizeSelectedRecordingIndex([], 0) === null);
check("选中判断只认相同整数下标", isRecordingFrameSelected(2, 2)
  && !isRecordingFrameSelected(2, 1) && !isRecordingFrameSelected(null, 0));

const picked = getRecordingFrame(records, 1);
check("取帧带原下标、帧号与总数", picked.index === 1 && picked.frameNumber === 2 && picked.total === 4);
check("取帧带录制时间与标签", picked.at === 2000 && picked.label === "录制第 2 帧");
check("取帧字节与原帧一致", JSON.stringify(picked.bytes) === JSON.stringify(frame22));
check("取帧字节是拷贝，改它不动原录制", (() => {
  picked.bytes[0] = 0;
  return records[1].bytes[0] === 0xAA;
})());
check("无时间帧的 at 为 null", getRecordingFrame(records, 3).at === null);
check("非法时间戳的 at 为 null", getRecordingFrame([{ bytes: frame21, at: "x" }], 0).at === null);
check("取帧下标越界抛错并报总数", throws(() => getRecordingFrame(records, 9), /共 4 帧/));
check("录制不是数组取帧抛错", throws(() => getRecordingFrame(null, 0), /不是一个数组/));
check("记录缺字节取帧抛错", throws(() => getRecordingFrame([{ at: 1 }], 0), /没有帧字节/));
check("记录字节为空取帧抛错", throws(() => getRecordingFrame([{ bytes: [], at: 1 }], 0), /没有帧字节/));
check("记录字节越界取帧抛错带位置", throws(() => getRecordingFrame([{ bytes: [0xAA, 300], at: 1 }], 0), /第 2 个字节/));

const options = recordingInspectRenderOptions(getRecordingFrame(records, 2));
check("单帧 render 不重新录制", options.record === false);
check("单帧 render 不喂趋势图", options.trend === false);
check("单帧 render 带来源标签与录制时间", options.sourceLabel === "录制第 3 帧" && options.recordedAt === 3000);
check("无时间单帧 render 的 recordedAt 为 null",
  recordingInspectRenderOptions(getRecordingFrame(records, 3)).recordedAt === null);
check("没有选中帧生成 render 选项抛错", throws(() => recordingInspectRenderOptions(null), /没有选中的录制帧/));

check("单帧解析回调拿到字节拷贝与选中信息", (() => {
  let seen = null;
  const out = inspectRecordingFrame(records, 1, (bytes, selection) => {
    seen = { bytes: [...bytes], index: selection.index, label: selection.label };
    bytes[0] = 0;
    return { ok: true };
  });
  return seen.index === 1 && seen.label === "录制第 2 帧"
    && JSON.stringify(seen.bytes) === JSON.stringify(frame22)
    && out.result.ok === true && records[1].bytes[0] === 0xAA;
})());
check("单帧解析不改动原录制", (() => {
  const before = JSON.stringify(records);
  inspectRecordingFrame(records, 0, (bytes) => { bytes.length = 0; return null; });
  return JSON.stringify(records) === before;
})());
check("深冻结录制也能单帧解析", (() => {
  const frozen = Object.freeze(records.map((r) => Object.freeze({ bytes: Object.freeze([...r.bytes]), at: r.at })));
  return inspectRecordingFrame(frozen, 0, (bytes) => parseFrame(robot, bytes)).result.ok === true;
})());
check("单帧解析缺回调抛错", throws(() => inspectRecordingFrame(records, 0), /需要一个解析函数/));
check("单帧解析回调抛错原样传出", throws(
  () => inspectRecordingFrame(records, 0, () => { throw new Error("解析炸了"); }), /解析炸了/));

check("二进制单帧实际解析出字段", (() => {
  const out = inspectRecordingFrame(records, 0, (bytes) => parseFrame(robot, bytes));
  const temp = out.result.fields.find((f) => f.name === "温度");
  return out.result.ok && out.result.command === "0x21" && temp && temp.value === 36.5;
})());
check("未知命令单帧解析报错但不崩溃", (() => {
  const out = inspectRecordingFrame(records, 3, (bytes) => parseFrame(robot, bytes));
  return out.result.ok === false && out.result.errors.some((e) => /未定义的命令 0x99/.test(e));
})());
check("ASCII 单帧实际解析出字段", (() => {
  const asciiRecords = [
    { bytes: [...enc.encode("TYPE=ALARM,CODE=E1")], at: 1 },
    { bytes: [...enc.encode("TYPE=STATUS,TEMP=23.5,HUM=53.3,BAT=87")], at: 2 },
  ];
  const out = inspectRecordingFrame(asciiRecords, 1, (bytes) => parseAsciiBytes(kv, bytes));
  const temp = out.result.fields.find((f) => f.name === "温度");
  return out.result.ok && out.result.command === "STATUS" && temp && temp.value === 23.5;
})());
check("命令过滤后按原下标点中正确的帧", (() => {
  const filtered = filterRecordingsByCommand(robot, records, "0x21");
  const out = inspectRecordingFrame(records, filtered[1].index, (bytes) => parseFrame(robot, bytes));
  return filtered[1].index === 2 && out.frameNumber === 3 && out.at === 3000 && out.result.ok;
})());

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
