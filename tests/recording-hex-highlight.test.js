"use strict";
// v0.38 录制列表 hex 命中高亮测试：命中区间、带空格 hex 切段、ASCII 文本切段与坏输入。
const {
  hexMatchRanges, hexHighlightSegments, textHighlightSegmentsForHex,
  filterRecordingItemsByHex, filterRecordingsByCommand,
} = require("../src/recording-filter.js");
const { encodeFrame } = require("../src/encoder.js");
const robot = require("../examples/robot-status.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function rangesText(ranges) { return ranges.map((r) => r.start + "-" + r.end).join(","); }
function segmentsText(segments) {
  return segments.map((s) => (s.highlighted ? "[" + s.text + "]" : s.text)).join("");
}
function throwsHex(fn) {
  try { fn(); return false; }
  catch (e) { return /hex 搜索/.test(e.message); }
}

check("单处命中区间（帧头/中间/帧尾）",
  rangesText(hexMatchRanges([0xAA, 0x55, 0x07], "AA")) === "0-2"
  && rangesText(hexMatchRanges([0xAA, 0x55, 0x07], "55")) === "2-4"
  && rangesText(hexMatchRanges([0xAA, 0x55, 0x07], "07")) === "4-6");
check("多处不相邻命中全列出",
  rangesText(hexMatchRanges([0xAA, 0x11, 0xAA, 0x22, 0xAA], "AA")) === "0-2,4-6,8-10");
check("重叠命中合并成一段",
  rangesText(hexMatchRanges([0xAA, 0xAA], "AAA")) === "0-4");
check("紧挨着的命中合并成一段",
  rangesText(hexMatchRanges([0xAA, 0xAA], "AA")) === "0-4");
check("奇数长度跨半字节命中区间",
  rangesText(hexMatchRanges([0xAB, 0xCD], "BCD")) === "1-4"
  && rangesText(hexMatchRanges([0xAB, 0xCD], "bc")) === "1-3");
check("搜索写法归一后命中（空格/冒号/0x/小写）",
  rangesText(hexMatchRanges([0xAA, 0x55], "0xaa:55")) === "0-4");
check("空搜索/无命中区间为空",
  hexMatchRanges([0xAA], "").length === 0
  && hexMatchRanges([0xAA], "  ").length === 0
  && hexMatchRanges([0xAA, 0x55], "BB").length === 0);
check("坏字节区间为空不抛错",
  hexMatchRanges(null, "AA").length === 0 && hexMatchRanges([], "AA").length === 0
  && hexMatchRanges([256], "AA").length === 0 && hexMatchRanges([1.5], "AA").length === 0);
check("非法搜索词抛错",
  throwsHex(() => hexMatchRanges([0xAA], "GG"))
  && throwsHex(() => hexHighlightSegments([0xAA], "GG"))
  && throwsHex(() => textHighlightSegmentsForHex("$GP", [0x24, 0x47, 0x50], "GG")));

check("hex 切段标出中间命中，拼回原显示",
  segmentsText(hexHighlightSegments([0xAA, 0x55, 0x07, 0x21], "5507")) === "AA [55 07] 21");
check("hex 切段多处命中",
  segmentsText(hexHighlightSegments([0xAA, 0x11, 0xAA], "AA")) === "[AA] 11 [AA]");
check("hex 切段跨半字节只标命中的字，空格随两侧",
  segmentsText(hexHighlightSegments([0xAB, 0xCD], "BC")) === "A[B C]D");
check("hex 切段半个字节命中不带空格",
  segmentsText(hexHighlightSegments([0xAB, 0xCD], "B")) === "A[B] CD");
check("hex 切段整帧命中",
  segmentsText(hexHighlightSegments([0xAA, 0x55], "AA55")) === "[AA 55]");
check("hex 切段无命中/空搜索整段未命中",
  segmentsText(hexHighlightSegments([0xAA, 0x55], "BB")) === "AA 55"
  && segmentsText(hexHighlightSegments([0xAA, 0x55], "")) === "AA 55");
check("hex 切段坏字节返回空数组",
  hexHighlightSegments(null, "AA").length === 0
  && hexHighlightSegments([], "AA").length === 0
  && hexHighlightSegments([0xAA, 999], "AA").length === 0);
check("hex 切段单字节无空格",
  segmentsText(hexHighlightSegments([0x0A], "0A")) === "[0A]");

const gpgga = Array.from(Buffer.from("$GPGGA", "ascii"));
check("ASCII 文本切段标出对应字符",
  segmentsText(textHighlightSegmentsForHex("$GPGGA", gpgga, "244750")) === "[$GP]GGA");
check("ASCII 文本切段半字节命中标整个字符",
  segmentsText(textHighlightSegmentsForHex("$GPGGA", gpgga, "475")) === "$[GP]GGA");
check("ASCII 文本切段无命中/空搜索整段未命中",
  segmentsText(textHighlightSegmentsForHex("$GPGGA", gpgga, "FFFF")) === "$GPGGA"
  && segmentsText(textHighlightSegmentsForHex("$GPGGA", gpgga, "")) === "$GPGGA");
check("ASCII 文本长度与字节数对不上时不猜对应",
  segmentsText(textHighlightSegmentsForHex("温度", [0xE6, 0xB8, 0xA9, 0xE5, 0xBA, 0xA6], "E6B8")) === "温度");
check("ASCII 文本为空返回空数组，null 文本同理",
  textHighlightSegmentsForHex("", gpgga, "24").length === 0
  && textHighlightSegmentsForHex(null, gpgga, "24").length === 0);

const frame21 = encodeFrame(robot, "0x21", { "电机转速": 1500, "温度": 36.5, "电量": 87, "状态位": ["运行"] });
check("真实帧头命中高亮在最前面",
  segmentsText(hexHighlightSegments(frame21, "AA55")).startsWith("[AA 55]"));
check("过滤出的每帧都有命中区间",
  filterRecordingItemsByHex(filterRecordingsByCommand(robot, [{ bytes: frame21 }, { bytes: [0x01] }], "all"), "AA55")
    .every((item) => hexMatchRanges(item.record.bytes, "AA55").length > 0));
check("深冻结字节不被改动", (() => {
  const frozen = Object.freeze([0xAA, 0x55, 0xAA]);
  return segmentsText(hexHighlightSegments(frozen, "AA")) === "[AA] 55 [AA]"
    && JSON.stringify(frozen) === "[170,85,170]";
})());

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
