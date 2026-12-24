"use strict";
const { isDeepStrictEqual } = require("util");
const { filterAnomalyRecords, exportHex, exportJson, parseRecording } = require("../src/recording.js");
const { recordingFrameStatus } = require("../src/recording-status.js");
const { encodeFrame } = require("../src/encoder.js");
const { crc16Modbus } = require("../src/parser.js");
const { asciiTextToBytes } = require("../src/ascii.js");
const robot = require("../examples/robot-status.json");
const sensor = require("../examples/kv-sensor.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

const good = encodeFrame(robot, "0x21", { "电机转速": 1500, "温度": 36.5, "电量": 87, "状态位": ["运行"] });
function changeByte(offset, value) {
  const body = good.slice(0, -2);
  body[offset] = value;
  const crc = crc16Modbus(body);
  return [...body, crc & 0xff, crc >> 8];
}

const checksum = [...good];
checksum[checksum.length - 1] ^= 1;
const unknown = changeByte(3, 0x99);
const short = [0xaa, 0x55];
const mismatch = changeByte(2, good[2] + 1);
for (const [status, bytes] of [
  ["checksum", checksum], ["undefined-command", unknown], ["unrecognized", short], ["error", mismatch],
]) {
  const record = { bytes };
  check(`保留 ${status} 帧`, recordingFrameStatus(robot, bytes).status === status
    && filterAnomalyRecords([record], robot)[0] === record);
}

const mixed = [good, checksum, unknown, good, short, mismatch].map((bytes, index) => ({
  bytes, index, at: index === 4 ? null : 1700000000000 - index,
}));
const before = JSON.stringify(mixed);
const anomalies = filterAnomalyRecords(mixed, robot);
check("混合录制只留下四条异常", anomalies.length === 4 && anomalies.every(record => record.bytes !== good));
check("按录制顺序保留原帧号，不按时间重排", isDeepStrictEqual(anomalies.map(record => record.index), [1, 2, 4, 5]));
check("保留毫秒时间和缺失时间", isDeepStrictEqual(anomalies.map(record => record.at),
  [1699999999999, 1699999999998, null, 1699999999995]));
check("保留原记录对象", anomalies.every(record => mixed[record.index] === record));
check("不修改录制与字节", JSON.stringify(mixed) === before);
check("空录制返回空数组", isDeepStrictEqual(filterAnomalyRecords([], robot), []));
check("全正常返回空数组", isDeepStrictEqual(filterAnomalyRecords([mixed[0], mixed[3]], robot), []));
check("重复的异常帧不去重", filterAnomalyRecords([mixed[1], mixed[1]], robot).length === 2);
check("零时间戳在筛选时不丢失", filterAnomalyRecords([{ bytes: short, at: 0 }], robot)[0].at === 0);

const expected = [1, 2, 4, 5].map(index => ({ bytes: mixed[index].bytes, at: mixed[index].at }));
const json = exportJson(anomalies, { configName: robot.name });
check("hex 导入还原异常帧内容与时间", isDeepStrictEqual(parseRecording(exportHex(anomalies)), expected));
check("JSON 导入还原异常帧内容与时间", isDeepStrictEqual(parseRecording(json), expected));
check("JSON 带配置名及异常帧数", JSON.parse(json).configName === robot.name && JSON.parse(json).count === 4);

const normalAscii = { bytes: asciiTextToBytes("TYPE=STATUS,TEMP=23.5,HUM=53.3,BAT=87") };
const unknownAscii = { bytes: asciiTextToBytes("TYPE=OTHER,TEMP=1") };
check("ASCII 只导出未定义命令", isDeepStrictEqual(filterAnomalyRecords([normalAscii, unknownAscii], sensor), [unknownAscii]));
check("按当前配置重新判定", filterAnomalyRecords([normalAscii], robot).length === 1);

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
