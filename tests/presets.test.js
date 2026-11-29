"use strict";
// v0.6 内置协议示例库测试：Modbus RTU / BLE 温湿度传感器预置配置
// 预置帧的字节（含 CRC）是硬编码的真实值，不是靠被测代码自己算出来的：
// Modbus 示例帧 01 03 04 00 EB 02 15 4A A8（CRC16-Modbus 小端 0xA84A）
// BLE 示例帧 AA 55 07 31 29 09 2E 16 57 01 38 37（CRC16-Modbus 小端 0x3738）
const { parseFrame } = require("../src/parser.js");
const { encodeFrame } = require("../src/encoder.js");
const { createSplitter } = require("../src/framing.js");
const { validateConfig } = require("../src/validate.js");
const { generateMarkdown, generateJS } = require("../src/codegen.js");
const { loadPresets, buildPresets } = require("../src/presets.js");

let passed = 0, failed = 0;
function check(name, cond) { if (cond) { passed++; console.log("  ✓ " + name); } else { failed++; console.log("  ✗ " + name); } }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const close = (a, b) => Math.abs(a - b) < 1e-9;

const presets = loadPresets();
check("示例库有两个预置", presets.length === 2);
const modbus = presets.find(p => p.id === "modbus-rtu");
const ble = presets.find(p => p.id === "ble-sensor");
check("两个预置都有配置、示例命令与示例值", !!(modbus && modbus.config && modbus.demoCmd && modbus.demoValues && ble && ble.config && ble.demoCmd && ble.demoValues));

// 1. 配置校验都通过
check("Modbus 配置校验通过", validateConfig(modbus.config).length === 0);
check("BLE 配置校验通过", validateConfig(ble.config).length === 0);

// 2. Modbus：拼出的示例帧与硬编码真实帧逐字节一致
const MODBUS_FRAME = [0x01, 0x03, 0x04, 0x00, 0xEB, 0x02, 0x15, 0x4A, 0xA8];
const mEnc = encodeFrame(modbus.config, modbus.demoCmd, modbus.demoValues);
check("Modbus 示例帧与真实帧逐字节一致", eq(mEnc, MODBUS_FRAME));
const mPar = parseFrame(modbus.config, MODBUS_FRAME);
check("Modbus 真实帧解析通过，温度 23.5℃、湿度 53.3%RH、字节数 4",
  mPar.ok && mPar.checksumOk && mPar.commandName === "读保持寄存器响应"
  && mPar.fields[0].value === 4 && close(mPar.fields[1].value, 23.5) && close(mPar.fields[2].value, 53.3));

// 3. BLE：拼帧 -> 解析往返一致
const BLE_FRAME = [0xAA, 0x55, 0x07, 0x31, 0x29, 0x09, 0x2E, 0x16, 0x57, 0x01, 0x38, 0x37];
const bEnc = encodeFrame(ble.config, ble.demoCmd, ble.demoValues);
check("BLE 示例帧与真实帧逐字节一致", eq(bEnc, BLE_FRAME));
const bPar = parseFrame(ble.config, BLE_FRAME);
check("BLE 真实帧解析通过，温度 23.45℃、湿度 56.78%、电量 87%、状态位充电",
  bPar.ok && bPar.checksumOk && close(bPar.fields[0].value, 23.45) && close(bPar.fields[1].value, 56.78)
  && bPar.fields[2].value === 87 && eq(bPar.fields[3].value, ["充电"]));

// 4. 无长度字段的配置也能流式拆帧（Modbus 字节数语义与 v1 长度字段不同，故无 lengthField）
const got1 = [];
const sp1 = createSplitter(modbus.config, f => got1.push(f));
for (const b of MODBUS_FRAME) sp1.feed([b]);
check("拆帧器逐字节喂入 Modbus 帧能拼出一帧", got1.length === 1 && eq(got1[0], MODBUS_FRAME));
const got2 = [];
const sp2 = createSplitter(modbus.config, f => got2.push(f));
sp2.feed([0x00, 0xFF, ...MODBUS_FRAME, ...MODBUS_FRAME]);
check("拆帧器处理 Modbus 粘包与杂字节", got2.length === 2 && eq(got2[1], MODBUS_FRAME));
const got3 = [];
const sp3 = createSplitter(modbus.config, f => got3.push(f));
sp3.feed(MODBUS_FRAME.slice(0, 5));
check("Modbus 半包不误出帧", got3.length === 0);
sp3.feed(MODBUS_FRAME.slice(5));
check("Modbus 半包补齐后出一帧", got3.length === 1 && eq(got3[0], MODBUS_FRAME));

// 5. 拆帧器仍支持传取配置的函数（网页中途换配置时用）
const got4 = [];
let liveCfg = modbus.config;
const sp4 = createSplitter(() => liveCfg, f => got4.push(f));
sp4.feed(MODBUS_FRAME);
check("拆帧器用函数取配置同样工作", got4.length === 1);

// 6. 预置配置能生成三端代码与文档（无长度字段不影响生成）
check("Modbus 配置能生成 Markdown（含帧头 01 与命令 0x03）",
  generateMarkdown(modbus.config).includes("帧头：01") && generateMarkdown(modbus.config).includes("命令 0x03"));
check("BLE 配置能生成 JS 解析代码且可执行",
  (() => { try { new Function(generateJS(ble.config).replace('"use strict";', "")); return true; } catch (e) { return false; } })());
check("buildPresets 缺失的配置会被过滤掉", buildPresets({}).length === 0);

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
