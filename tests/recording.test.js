"use strict";
// v0.7 通信记录导出/导入测试：hex 文本与 JSON 两种格式都能导出去再导回来，
// 坏文件要报出清楚的错，而不是悄悄丢帧。
const { validateRecords, exportHex, parseHex, exportJson, parseJson, parseRecording } = require("../src/recording.js");

const SAMPLE = [
  { bytes: [0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05, 0x6D, 0x01, 0x57, 0x01, 0x88, 0xD2], at: 1796000000000 },
  { bytes: [0x01, 0x03, 0x04, 0x00, 0xEB, 0x02, 0x15, 0x4A, 0xA8], at: 1796000001500 },
  { bytes: [0xAA, 0x55, 0x07, 0x31, 0x29, 0x09, 0x2E, 0x16, 0x57, 0x01, 0x38, 0x37], at: null },
];

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }
function throws(name, fn, part) {
  try { fn(); fail++; console.log("  ✗ " + name + "（本应报错却没报）"); }
  catch (e) { check(name, !part || e.message.includes(part)); }
}

// ---- hex 文本 ----
const hexText = exportHex(SAMPLE);
check("hex 导出每行一帧且带时间", hexText.split("\n").filter(l => l && !l.startsWith("#")).length === 3);
check("hex 导出无时间戳的帧只写字节", hexText.includes("\nAA 55 07 31"));
const backHex = parseHex(hexText);
check("hex 导出再导入字节完全一致", JSON.stringify(backHex.map(r => r.bytes)) === JSON.stringify(SAMPLE.map(r => r.bytes)));
check("hex 导出再导入时间戳一致", backHex[0].at === 1796000000000 && backHex[1].at === 1796000001500 && backHex[2].at === null);
check("hex 导入容忍注释行、空行和逗号分隔",
  parseHex("# 注释\n\n2026-11-30T08:00:00.000Z AA,55,07\n").length === 1);
check("hex 导入小写字节也认", parseHex("aa 55 07")[0].bytes.join(",") === "170,85,7");
throws("hex 导入坏字节报错并带行号", () => parseHex("AA 55 ZZ\n"), "第 1 行");
throws("hex 导入只有时间没有帧报错", () => parseHex("2026-11-30T08:00:00.000Z\n"), "没有帧数据");
throws("hex 导入坏时间报错", () => parseHex("2026-99-99T08:00:00.000Z AA 55\n"), "时间无法识别");
check("hex 导入空文本得空记录", parseHex("# 只有注释\n").length === 0);

// ---- JSON ----
const jsonText = exportJson(SAMPLE, { configName: "机器人主控协议" });
const doc = JSON.parse(jsonText);
check("JSON 导出带格式标识与版本", doc.format === "protocol-tool-recording" && doc.version === 1);
check("JSON 导出带配置名与帧数", doc.configName === "机器人主控协议" && doc.count === 3);
const backJson = parseJson(jsonText);
check("JSON 导出再导入字节与时间一致",
  JSON.stringify(backJson) === JSON.stringify(SAMPLE.map(r => ({ bytes: r.bytes, at: r.at }))));
throws("JSON 导入非记录文件报错", () => parseJson('{"format":"other","version":1,"frames":[]}'), "不是协议工具的记录文件");
throws("JSON 导入不支持的版本报错", () => parseJson('{"format":"protocol-tool-recording","version":99,"frames":[]}'), "版本不受支持");
throws("JSON 导入缺 frames 报错", () => parseJson('{"format":"protocol-tool-recording","version":1}'), "缺少 frames");
throws("JSON 导入坏 JSON 报错", () => parseJson('{不是 json'), "JSON 解析失败");
throws("JSON 导入坏 hex 报错", () => parseJson('{"format":"protocol-tool-recording","version":1,"frames":[{"at":null,"hex":"ZZ"}]}'), "无法识别");

// ---- 自动识别与校验 ----
check("parseRecording 自动识别 JSON", parseRecording(jsonText).length === 3);
check("parseRecording 自动识别 hex 文本", parseRecording(hexText).length === 3);
throws("parseRecording 空文件报错", () => parseRecording("  \n"), "空的");
check("空记录可导出 hex（只有注释头）", parseHex(exportHex([])).length === 0);
check("空记录可导出 JSON", parseJson(exportJson([])).length === 0);
check("validateRecords 接受合法记录", validateRecords(SAMPLE).length === 0);
check("validateRecords 揪出越界字节", validateRecords([{ bytes: [256], at: 0 }]).length === 1);
check("validateRecords 揪出空帧", validateRecords([{ bytes: [], at: 0 }]).length === 1);
check("validateRecords 揪出非法时间戳", validateRecords([{ bytes: [1], at: -5 }]).length === 1);
throws("exportHex 拒绝非法记录", () => exportHex([{ bytes: [300], at: 0 }]), "记录有问题");

console.log(fail ? `\n结果：${pass} 通过，${fail} 失败` : `\n结果：${pass} 通过，0 失败`);
process.exit(fail ? 1 : 0);
