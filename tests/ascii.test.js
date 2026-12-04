"use strict";
// v0.11 ASCII 行协议（配置格式 v1.1）测试：NMEA $GPGGA 与 key=value 行的解析、拼行、
// 流式行拆帧、配置校验、示例库、代码生成边界、趋势与命令预置联动。
// GPGGA 例句是 NMEA 0183 的标准例句，校验 *47 是公开的已知值，不是靠被测代码算出来的：
// $GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47
const ascii = require("../src/ascii.js");
const { parseAsciiLine, parseAsciiBytes, encodeAsciiText, encodeAsciiLine, createAsciiSplitter, nmeaChecksum } = ascii;
const { createSplitter } = require("../src/framing.js");
const { validateConfig } = require("../src/validate.js");
const { generateMarkdown, generateJS, generatePython, generateC } = require("../src/codegen.js");
const { listNumericFields } = require("../src/trend.js");
const { validatePreset, createPreset, buildPresetFrame } = require("../src/cmdpreset.js");
const { loadPresets } = require("../src/presets.js");
const gpgga = require("../examples/gpgga.json");
const kv = require("../examples/kv-sensor.json");

let passed = 0, failed = 0;
function check(name, cond) { if (cond) { passed++; console.log("  ✓ " + name); } else { failed++; console.log("  ✗ " + name); } }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const close = (a, b) => Math.abs(a - b) < 1e-9;
const GPGGA_LINE = "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47";
const fieldVal = (r, name) => { const f = r.fields.find(x => x.name === name); return f ? f.value : undefined; };

// 1. NMEA 校验：标准例句的异或校验就是 47
check("NMEA 校验：标准 GPGGA 例句算出 47", nmeaChecksum("GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,") === "47");
check("NMEA 校验：空字符串为 00", nmeaChecksum("") === "00");

// 2. GPGGA 解析：整句通过，字段值正确
const g = parseAsciiLine(gpgga, GPGGA_LINE);
check("GPGGA 标准例句解析通过", g.ok && g.checksumOk && g.command === "GPGGA" && g.commandName === "GPS 定位信息");
check("GPGGA 字段值正确（时间/经纬度/定位质量/卫星数/海拔）",
  fieldVal(g, "UTC 时间") === "123519" && close(fieldVal(g, "纬度"), 4807.038) && fieldVal(g, "纬度半球") === "N"
  && close(fieldVal(g, "经度"), 1131) && fieldVal(g, "定位质量") === "GPS 定位" && fieldVal(g, "卫星数") === 8
  && close(fieldVal(g, "水平精度"), 0.9) && close(fieldVal(g, "海拔"), 545.4) && fieldVal(g, "海拔单位") === "M");
check("GPGGA 共 14 个字段，末尾两个空字段记为 null", g.fields.length === 14 && fieldVal(g, "差分数据龄期") === null && fieldVal(g, "差分站 ID") === null);

// 3. 校验与行首错误
const badCrc = parseAsciiLine(gpgga, GPGGA_LINE.replace("*47", "*48"));
check("GPGGA 校验错：checksumOk 为 false 且报错", !badCrc.ok && badCrc.checksumOk === false && badCrc.errors.some(e => e.includes("校验失败")));
const noCrc = parseAsciiLine(gpgga, "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,");
check("GPGGA 缺少 *HH 校验：报错", !noCrc.ok && noCrc.errors.some(e => e.includes("缺少 NMEA 校验")));
const noPrefix = parseAsciiLine(gpgga, "GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47");
check("GPGGA 缺少 $ 前缀：报错", !noPrefix.ok && noPrefix.errors.some(e => e.includes("前缀不符")));
const unknown = parseAsciiLine(gpgga, "$GPVTG,054.7,T,034.4,M,005.5,N,010.2,K*48");
check("未知语句 $GPVTG：报未定义的命令", !unknown.ok && unknown.errors.some(e => e.includes("未定义的命令")));

// 4. 空字段与非法数字（校验和现算，保证行本身校验通过，只测字段逻辑）
const emptyBody = "GPGGA,123519,,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,";
const emptyNum = parseAsciiLine(gpgga, "$" + emptyBody + "*" + nmeaChecksum(emptyBody));
check("纬度为空：值记 null，整行仍通过", emptyNum.ok && emptyNum.fields.find(f => f.name === "纬度").value === null);
const badBody = "GPGGA,123519,abc,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,";
const badNum = parseAsciiLine(gpgga, "$" + badBody + "*" + nmeaChecksum(badBody));
check("纬度不是数字：报错", !badNum.ok && badNum.errors.some(e => e.includes("纬度") && e.includes("不是数字")));
const shortLine = parseAsciiLine(gpgga, "$GPGGA,123519*00");
check("行太短缺字段：报错", !shortLine.ok && shortLine.errors.some(e => e.includes("缺少数据")));

// 5. key=value 行解析
const k = parseAsciiLine(kv, "TYPE=STATUS,TEMP=23.5,HUM=53.3,BAT=87");
check("key=value 行解析通过，温度 23.5、湿度 53.3、电量 87",
  k.ok && k.command === "STATUS" && k.commandName === "状态上报"
  && close(fieldVal(k, "温度"), 23.5) && close(fieldVal(k, "湿度"), 53.3) && fieldVal(k, "电量") === 87);
const ka = parseAsciiLine(kv, "TYPE=ALARM,CODE=E01,MSG=OVERHEAT");
check("key=value 第二条命令 ALARM 解析通过", ka.ok && ka.command === "ALARM" && fieldVal(ka, "告警代码") === "E01" && fieldVal(ka, "告警信息") === "OVERHEAT");
const kNoType = parseAsciiLine(kv, "TEMP=23.5,HUM=53.3");
check("key=value 行没有 TYPE=：报错", !kNoType.ok && kNoType.errors.some(e => e.includes("TYPE")));
const kMissing = parseAsciiLine(kv, "TYPE=STATUS,TEMP=23.5");
check("key=value 行缺 HUM 字段：报错", !kMissing.ok && kMissing.errors.some(e => e.includes("湿度")));
const kUnknown = parseAsciiLine(kv, "TYPE=NOPE,TEMP=1");
check("key=value 未知命令：报错", !kUnknown.ok && kUnknown.errors.some(e => e.includes("未定义的命令")));

// 6. 拼行与往返
const encG = encodeAsciiText(gpgga, "GPGGA", { "UTC 时间": "123519", "纬度": 4807.038, "纬度半球": "N", "经度": 1131, "经度半球": "E", "定位质量": "GPS 定位", "卫星数": 8, "水平精度": 0.9, "海拔": 545.4, "海拔单位": "M", "大地水准面差距": 46.9, "水准面单位": "M", "差分数据龄期": "", "差分站 ID": "" });
check("GPGGA 拼行以 $ 开头、以 \\r\\n 结尾", encG.startsWith("$GPGGA,") && encG.endsWith("\r\n"));
check("GPGGA 拼行自带正确 NMEA 校验", (() => {
  const body = encG.slice(1, encG.indexOf("*"));
  return encG.includes("*" + nmeaChecksum(body));
})());
const gRound = parseAsciiLine(gpgga, encG.replace(/\r\n$/, ""));
check("GPGGA 拼行 -> 解析往返，字段值一致",
  gRound.ok && close(fieldVal(gRound, "纬度"), 4807.038) && fieldVal(gRound, "定位质量") === "GPS 定位" && close(fieldVal(gRound, "海拔"), 545.4));
check("key=value 拼行结果与原文一致", encodeAsciiText(kv, "STATUS", { "温度": 23.5, "湿度": 53.3, "电量": 87 }) === "TYPE=STATUS,TEMP=23.5,HUM=53.3,BAT=87\n");
check("key=value 拼告警行正确", encodeAsciiText(kv, "ALARM", { "告警代码": "E01", "告警信息": "OVERHEAT" }) === "TYPE=ALARM,CODE=E01,MSG=OVERHEAT\n");
check("枚举拼行写标签能还原成键 1", encodeAsciiText(gpgga, "GPGGA", { "UTC 时间": "1", "纬度": 0, "纬度半球": "N", "经度": 0, "经度半球": "E", "定位质量": "GPS 定位", "卫星数": 0, "水平精度": 0, "海拔": 0, "海拔单位": "M", "大地水准面差距": 0, "水准面单位": "M", "差分数据龄期": "", "差分站 ID": "" }).split(",")[6] === "1");
let threw = false;
try { encodeAsciiLine(gpgga, "GPVTG", {}); } catch (e) { threw = /未定义的命令/.test(e.message); }
check("拼未知命令抛错", threw);

// 7. 字节解析：行字节与行文本解析结果一致
const gb = parseAsciiBytes(gpgga, ascii.asciiTextToBytes(GPGGA_LINE));
check("行字节解析与行文本一致", gb.ok && close(fieldVal(gb, "纬度"), 4807.038) && Array.isArray(gb.raw) && gb.raw.length === ascii.asciiTextToBytes(GPGGA_LINE).length);

// 8. 流式行拆帧
const lines1 = [];
const sp1 = createAsciiSplitter(gpgga, f => lines1.push(ascii.asciiBytesToText(f)));
for (const ch of ascii.asciiTextToBytes(GPGGA_LINE + "\r\n")) sp1.feed([ch]);
check("行拆帧逐字节喂入能拼出一行", lines1.length === 1 && lines1[0] === GPGGA_LINE);
const lines2 = [];
const sp2 = createAsciiSplitter(gpgga, f => lines2.push(ascii.asciiBytesToText(f)));
sp2.feed(ascii.asciiTextToBytes(GPGGA_LINE + "\r\n" + GPGGA_LINE + "\n"));
check("行拆帧一次喂入两行（\\r\\n 与 \\n 混用）出一行、再一行", lines2.length === 2 && lines2[0] === GPGGA_LINE && lines2[1] === GPGGA_LINE);
const lines3 = [];
const sp3 = createAsciiSplitter(gpgga, f => lines3.push(ascii.asciiBytesToText(f)));
sp3.feed(ascii.asciiTextToBytes("$GPGGA,123519,4807"));
check("半行不误出帧", lines3.length === 0);
sp3.feed(ascii.asciiTextToBytes(".038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47\r\n"));
check("半行补齐后出一帧", lines3.length === 1 && lines3[0] === GPGGA_LINE);
const lines4 = [];
const sp4 = createAsciiSplitter(gpgga, f => lines4.push(ascii.asciiBytesToText(f)));
sp4.feed(ascii.asciiTextToBytes("\r\n" + GPGGA_LINE + "\r\n"));
check("空行跳过不回调", lines4.length === 1);

// 9. 通用拆帧器按配置自动走 ASCII 分支
const got = [];
const sp5 = createSplitter(gpgga, f => got.push(f));
sp5.feed(ascii.asciiTextToBytes(GPGGA_LINE + "\r\n"));
check("createSplitter 对 ASCII 配置按行拆帧", got.length === 1 && ascii.asciiBytesToText(got[0]) === GPGGA_LINE);

// 10. 配置校验
check("GPGGA 配置校验通过", validateConfig(gpgga).length === 0);
check("key=value 配置校验通过", validateConfig(kv).length === 0);
const badType = JSON.parse(JSON.stringify(gpgga));
badType.commands.GPGGA.fields[1].type = "uint16";
check("ASCII 配置里写二进制字段类型：校验拦下", validateConfig(badType).some(e => e.includes("只支持") && e.includes("number")));
const badCs = JSON.parse(JSON.stringify(gpgga));
badCs.frame.checksum = { type: "crc16_modbus" };
check("ASCII 配置里写 crc16_modbus 校验：校验拦下", validateConfig(badCs).some(e => e.includes("只支持")));
const badToken = JSON.parse(JSON.stringify(gpgga));
badToken.commandField = {};
check("delimited 配置缺 commandField.token：校验拦下", validateConfig(badToken).some(e => e.includes("token")));
const badKey = JSON.parse(JSON.stringify(kv));
badKey.commandField = {};
check("keyvalue 配置缺 commandField.key：校验拦下", validateConfig(badKey).some(e => e.includes("key")));
const badCmdKey = JSON.parse(JSON.stringify(gpgga));
badCmdKey.commands["0x21"] = badCmdKey.commands.GPGGA;
delete badCmdKey.commands.GPGGA;
check("ASCII 命令键写成 0x21：校验拦下", validateConfig(badCmdKey).some(e => e.includes("不是十六进制")));
const badHeader = JSON.parse(JSON.stringify(gpgga));
badHeader.frame.header = [0xAA];
check("ASCII 配置写 frame.header：校验拦下", validateConfig(badHeader).some(e => e.includes("不需要 frame.header")));
const badLen = JSON.parse(JSON.stringify(gpgga));
badLen.frame.lengthField = { offset: 2, size: 1 };
check("ASCII 配置写 lengthField：校验拦下", validateConfig(badLen).some(e => e.includes("不需要 lengthField")));

// 11. 示例库：两个 ASCII 预置可载入、校验通过、示例值拼行后能解析回来
const presets = loadPresets();
check("示例库现在有四个预置", presets.length === 4);
const pg = presets.find(p => p.id === "gpgga");
const pk = presets.find(p => p.id === "kv-sensor");
check("两个 ASCII 预置都有配置、示例命令与示例值", !!(pg && pg.config && pg.demoCmd && pg.demoValues && pk && pk.config && pk.demoCmd && pk.demoValues));
check("GPGGA 预置配置校验通过", validateConfig(pg.config).length === 0);
check("key=value 预置配置校验通过", validateConfig(pk.config).length === 0);
const pgRound = parseAsciiLine(pg.config, encodeAsciiText(pg.config, pg.demoCmd, pg.demoValues).replace(/\r\n$/, ""));
check("GPGGA 预置示例值拼行后解析通过，纬度与海拔一致",
  pgRound.ok && close(fieldVal(pgRound, "纬度"), 4807.038) && close(fieldVal(pgRound, "海拔"), 545.4));
const pkRound = parseAsciiLine(pk.config, encodeAsciiText(pk.config, pk.demoCmd, pk.demoValues).replace(/\n$/, ""));
check("key=value 预置示例值拼行后解析通过", pkRound.ok && close(fieldVal(pkRound, "温度"), 23.5));

// 12. 代码生成边界：Markdown 支持 ASCII，三端代码明确拒绝
check("GPGGA 配置能生成 Markdown（含 ASCII 行结构与命令 GPGGA）",
  generateMarkdown(gpgga).includes("ASCII 行协议") && generateMarkdown(gpgga).includes("命令 GPGGA"));
check("key=value 配置生成 Markdown 含命令标识 TYPE",
  generateMarkdown(kv).includes("TYPE") && generateMarkdown(kv).includes("命令 STATUS"));
for (const [name, fn] of [["JS", generateJS], ["Python", generatePython], ["C", generateC]]) {
  let msg = "";
  try { fn(gpgga); } catch (e) { msg = e.message; }
  check(`ASCII 配置生成${name}代码时明确报错而不是悄悄生成错代码`, /ASCII 行协议配置/.test(msg) && /暂不支持/.test(msg));
}

// 13. 趋势与命令预置联动：number 字段算数值字段
const nums = listNumericFields(gpgga).map(f => f.name);
check("趋势能列出 GPGGA 的 number 字段（纬度/卫星数/海拔）",
  nums.includes("纬度") && nums.includes("卫星数") && nums.includes("海拔") && !nums.includes("UTC 时间"));
const goodPreset = createPreset({ name: "定位查询", command: "GPGGA", values: { "UTC 时间": "123519", "纬度": 4807.038, "纬度半球": "N", "经度": 1131, "经度半球": "E", "定位质量": "GPS 定位", "卫星数": 8, "水平精度": 0.9, "海拔": 545.4, "海拔单位": "M", "大地水准面差距": 46.9, "水准面单位": "M", "差分数据龄期": "", "差分站 ID": "" }, intervalMs: 0 });
check("GPGGA 命令预置校验通过", validatePreset(gpgga, goodPreset).length === 0);
const badPreset = createPreset({ name: "坏预置", command: "GPGGA", values: { "纬度": "不是数字" }, intervalMs: 0 });
check("GPGGA 预置里 number 字段写字符串：校验拦下", validatePreset(gpgga, badPreset).some(e => e.includes("纬度")));
const badStr = createPreset({ name: "坏预置2", command: "GPGGA", values: { "UTC 时间": 123 }, intervalMs: 0 });
check("GPGGA 预置里 string 字段写数字：校验拦下", validatePreset(gpgga, badStr).some(e => e.includes("UTC 时间")));
const built = buildPresetFrame(gpgga, goodPreset, encodeAsciiLine);
check("GPGGA 预置拼行后能解析回来", parseAsciiBytes(gpgga, built).ok);

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
