"use strict";
// v0.28 录制列表解析状态测试：二进制 / ASCII 分类、汇总与输入保护。
const {
  RECORDING_STATUS_LABELS, recordingFrameStatus, recordingStatusLabel, summarizeRecordingStatuses,
} = require("../src/recording-status.js");
const { encodeFrame } = require("../src/encoder.js");
const { crc16Modbus } = require("../src/parser.js");
const { nmeaChecksum, asciiTextToBytes } = require("../src/ascii.js");
const robot = require("../examples/robot-status.json");
const gpgga = require("../examples/gpgga.json");
const kv = require("../examples/kv-sensor.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function status(config, bytes) { return recordingFrameStatus(config, bytes).status; }
function makeNmea(body) { return asciiTextToBytes("$" + body + "*" + nmeaChecksum(body)); }

const frame21 = encodeFrame(robot, "0x21", { "电机转速": 1500, "温度": 36.5, "电量": 87, "状态位": ["运行"] });
const frameBadChecksum = [...frame21]; frameBadChecksum[frameBadChecksum.length - 1] ^= 0xFF;
const robotWithUnknown = JSON.parse(JSON.stringify(robot));
robotWithUnknown.commands["0x99"] = robotWithUnknown.commands["0x21"];
const frameUnknown = encodeFrame(robotWithUnknown, "0x99", { "电机转速": 1500, "温度": 36.5, "电量": 87, "状态位": ["运行"] });
const frameUnknownBadChecksum = [...frameUnknown]; frameUnknownBadChecksum[frameUnknownBadChecksum.length - 1] ^= 0xFF;
const frameHeader = [...frame21]; frameHeader[0] = 0;
const frameShort = [0xAA, 0x55];
const robotNoChecksum = JSON.parse(JSON.stringify(robot));
robotNoChecksum.frame.checksum = { type: "none", size: 0 };
const frameFieldShort = [0xAA, 0x55, 0x03, 0x21];
const rangeFrame = encodeFrame(robot, "0x21", { "电机转速": 1500, "温度": 200, "电量": 87, "状态位": ["运行"] });
const lengthMismatchBody = frame21.slice(0, -2); lengthMismatchBody[2] += 1;
const lengthMismatchCrc = crc16Modbus(lengthMismatchBody);
const frameLengthMismatch = [...lengthMismatchBody, lengthMismatchCrc & 0xFF, lengthMismatchCrc >> 8];

check("状态标签包含五种状态", RECORDING_STATUS_LABELS.ok === "正常"
  && RECORDING_STATUS_LABELS.checksum === "校验失败"
  && RECORDING_STATUS_LABELS["undefined-command"] === "未定义命令"
  && RECORDING_STATUS_LABELS.unrecognized === "无法识别"
  && RECORDING_STATUS_LABELS.error === "解析异常");
check("正常二进制帧为 ok", status(robot, frame21) === "ok");
check("改坏校验字节为 checksum", status(robot, frameBadChecksum) === "checksum");
check("校验正确的未定义命令为 undefined-command", status(robot, frameUnknown) === "undefined-command");
check("校验失败优先于未定义命令", status(robot, frameUnknownBadChecksum) === "checksum");
check("帧头不匹配为 unrecognized", status(robot, frameHeader) === "unrecognized");
check("帧太短提不到命令为 unrecognized", status(robot, frameShort) === "unrecognized");
check("字段超出帧长为 error", status(robotNoChecksum, frameFieldShort) === "error");
check("值域超限但帧合法仍为 ok", status(robot, rangeFrame) === "ok");
check("空字节 / 非数组 / 越界字节 / null 配置均为 unrecognized 且不抛错",
  status(robot, []) === "unrecognized" && status(robot, null) === "unrecognized"
  && status(robot, [0, 256]) === "unrecognized" && status(null, frame21) === "unrecognized");
check("深冻结配置与字节不被改动", (() => {
  const cfg = Object.freeze(JSON.parse(JSON.stringify(robot)));
  const bytes = Object.freeze([...frame21]);
  const before = JSON.stringify(bytes);
  return status(cfg, bytes) === "ok" && JSON.stringify(bytes) === before;
})());

const nmeaBody = "GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,";
const nmea = makeNmea(nmeaBody);
const nmeaBad = [...nmea]; nmeaBad[nmeaBad.length - 1] = "0".charCodeAt(0);
const nmeaMissing = asciiTextToBytes("$" + nmeaBody);
const nmeaUnknown = makeNmea("OTHER,1");
check("ASCII delimited 正常为 ok", status(gpgga, nmea) === "ok");
check("ASCII 改坏 *HH 为 checksum", status(gpgga, nmeaBad) === "checksum");
check("ASCII 缺 *HH 为 checksum", status(gpgga, nmeaMissing) === "checksum");
check("ASCII delimited 未定义命令为 undefined-command", status(gpgga, nmeaUnknown) === "undefined-command");
check("ASCII delimited 前缀不符为 unrecognized", status(gpgga, asciiTextToBytes("GPGGA,1")) === "unrecognized");
check("ASCII keyvalue 正常为 ok", status(kv, asciiTextToBytes("TYPE=STATUS,TEMP=23.5,HUM=53.3,BAT=87")) === "ok");
check("ASCII keyvalue 未定义命令为 undefined-command", status(kv, asciiTextToBytes("TYPE=OTHER,TEMP=1,HUM=2,BAT=3")) === "undefined-command");
check("ASCII keyvalue 缺命令键为 unrecognized", status(kv, asciiTextToBytes("TEMP=1,HUM=2,BAT=3")) === "unrecognized");

check("recordingStatusLabel 已知与未知", recordingStatusLabel("ok") === "正常" && recordingStatusLabel("wat") === "无法识别");
const mixed = [
  { bytes: frame21 }, { bytes: frameBadChecksum }, { bytes: frameUnknown },
  { bytes: frameHeader }, { bytes: frameLengthMismatch },
];
const mixedBefore = JSON.stringify(mixed);
const summary = summarizeRecordingStatuses(robot, mixed);
check("混合录制汇总 total/counts/abnormal 正确", summary.total === 5
  && summary.counts.ok === 1 && summary.counts.checksum === 1
  && summary.counts["undefined-command"] === 1 && summary.counts.unrecognized === 1
  && summary.counts.error === 1 && summary.abnormal === 4);
check("空数组汇总为零", summarizeRecordingStatuses(robot, []).total === 0
  && summarizeRecordingStatuses(robot, []).abnormal === 0);
check("非数组汇总抛错", (() => { try { summarizeRecordingStatuses(robot, null); return false; } catch (e) { return /不是一个数组/.test(e.message); } })());
check("汇总不改动 records", JSON.stringify(mixed) === mixedBefore);

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
