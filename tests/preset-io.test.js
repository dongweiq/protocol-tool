"use strict";
// v0.12 示例库扩展测试：配置导出为示例 JSON / 从文件导入为新预置。
// 导出 -> 导入的往返用真实配置验证：导出的文本再导回，配置必须逐字一致。
const fs = require("fs");
const path = require("path");
const { loadPresets, serializePresetConfig, parseImportedPreset, presetHasDemo, combinePresets, presetIdFromName } = require("../src/presets.js");

let passed = 0, failed = 0;
function check(name, cond) { if (cond) { passed++; console.log("  ✓ " + name); } else { failed++; console.log("  ✗ " + name); } }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const presets = loadPresets();
const modbus = presets.find(p => p.id === "modbus-rtu");
const gpgga = presets.find(p => p.id === "gpgga");
const robotText = fs.readFileSync(path.join(__dirname, "..", "examples", "robot-status.json"), "utf-8");
const robotCfg = JSON.parse(robotText);

// 1. 导出：序列化后解析回来与原配置一致
const modbusText = serializePresetConfig(modbus.config);
check("Modbus 配置导出后解析回来与原配置一致", eq(JSON.parse(modbusText), modbus.config));
check("导出文本带两格缩进、末尾换行（人能直接读）", modbusText.includes('\n  "name"') && modbusText.endsWith("\n"));
check("ASCII 配置（GPGGA）也能导出", eq(JSON.parse(serializePresetConfig(gpgga.config)), gpgga.config));

// 2. 导出：坏配置直接抛错，不产出文件内容
let threw = false;
try { serializePresetConfig({}); } catch (e) { threw = /校验不通过/.test(e.message); }
check("缺 frame 的配置导出时抛错", threw);
threw = false;
try { serializePresetConfig(null); } catch (e) { threw = /校验不通过|不是一个对象/.test(e.message); }
check("null 配置导出时抛错", threw);

// 3. 导入：合法文件解析成预置，名字与 id 按规则生成
const imp1 = parseImportedPreset(robotText, "机器人导入");
check("导入机器人配置成功，预置名用传入的名字", imp1.ok && imp1.preset.name === "机器人导入");
check("导入的预置 id 带 user- 前缀", imp1.ok && imp1.preset.id === "user-" + "机器人导入");
check("导入的预置配置与文件内容一致", imp1.ok && eq(imp1.preset.config, robotCfg));
check("导入的预置没有示例命令与示例值", imp1.ok && imp1.preset.demoCmd === null && imp1.preset.demoValues === null);
const imp2 = parseImportedPreset(robotText, "");
check("不传名字时预置名用配置自带的 name", imp2.ok && imp2.preset.name === "示例设备-机器人状态协议");
check("中文名转 id 时保留中文、空格变连字符", presetIdFromName("机器人 主控 协议") === "user-机器人-主控-协议");
check("ASCII 配置文件也能导入", parseImportedPreset(JSON.stringify(gpgga.config), "GPS").ok === true);

// 4. 导入：坏文件明确报错，不入库
const badJson = parseImportedPreset("{not json", "坏文件");
check("不是 JSON 的文件导入失败并说明原因", badJson.ok === false && /JSON/.test(badJson.error));
const badCfg = parseImportedPreset("{}", "空配置");
check("JSON 合法但配置校验不通过时导入失败", badCfg.ok === false && /校验不通过/.test(badCfg.error));
const badCfg2 = parseImportedPreset(JSON.stringify({ name: "x", frame: { header: [170] } }), "缺命令字段");
check("缺 commandField 的配置导入失败", badCfg2.ok === false && /校验不通过/.test(badCfg2.error));

// 5. 示例帧有无：内置预置有，导入的没有
check("内置 Modbus 预置有示例帧", presetHasDemo(modbus) === true);
check("导入的预置无示例帧", presetHasDemo(imp1.preset) === false);
check("presetHasDemo(null) 为 false", presetHasDemo(null) === false);

// 6. 合并显示：内置在前、导入的在后，同 id 时导入的替换内置的
const merged = combinePresets(presets, [imp1.preset]);
check("合并后内置四个在前、导入的一个在后", merged.length === 5 && merged[0].id === "modbus-rtu" && merged[4].id === imp1.preset.id);
const override = combinePresets(presets, [{ id: "modbus-rtu", name: "我改的 Modbus", config: robotCfg }]);
check("同 id 时导入的替换内置的（位置不变）", override.length === 4 && override[0].name === "我改的 Modbus" && eq(override[0].config, robotCfg));
check("combinePresets 容忍 null 参数", combinePresets(null, null).length === 0 && combinePresets(presets, null).length === 4);

// 7. 导出 -> 导入往返：导出的文本再导回，配置逐字一致
const roundTrip = parseImportedPreset(serializePresetConfig(modbus.config), "Modbus 导出");
check("导出再导入往返后配置一致", roundTrip.ok && eq(roundTrip.preset.config, modbus.config));

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
