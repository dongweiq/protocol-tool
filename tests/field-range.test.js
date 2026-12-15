"use strict";
const { evaluateFieldRange, formatFieldRange } = require("../src/field-range.js");
const { parseFrame } = require("../src/parser.js");
const { parseAsciiLine } = require("../src/ascii.js");
const { validateConfig } = require("../src/validate.js");
const { importCSV, rowsToConfig } = require("../src/importer.js");
const { generateJS, generatePython, generateC, generateMarkdown } = require("../src/codegen.js");
const vm = require("vm");
const { execFileSync } = require("child_process");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function binaryConfig(field) {
  return {
    frame: { header: [170], checksum: { type: "none", size: 0 } },
    commandField: { offset: 1, size: 1 },
    commands: { "0x01": { name: "测试", fields: [{ name: "数值", type: "uint8", ...field }] } },
  };
}
function asciiConfig(field) {
  return {
    frame: { kind: "ascii", mode: "delimited" }, commandField: { token: 0 },
    commands: { TEST: { name: "测试", fields: [{ name: "数值", type: "number", ...field }] } },
  };
}
function generatedJS(config, bytes) {
  const context = { module: { exports: {} }, TextEncoder };
  vm.runInNewContext(generateJS(config), context);
  return context.module.exports.parseFrame(bytes);
}
function generatedPython(config, bytes) {
  const script = generatePython(config) + `\nprint(json.dumps(parse_frame(bytes(${JSON.stringify(bytes)})), ensure_ascii=False))\n`;
  return JSON.parse(execFileSync("python3", ["-c", script], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
}
function rejectsImport(text, message) {
  try { importCSV(text); return false; }
  catch (error) { return error.message.includes(message); }
}

check("无界返回 null", evaluateFieldRange({}, 1) === null);
check("缺少字段返回 null", evaluateFieldRange(null, 1) === null);
check("两界无效返回 null", evaluateFieldRange({ min: "0", max: Infinity }, 1) === null);
check("单个无效界返回 null", evaluateFieldRange({ min: NaN }, 1) === null);
for (const value of [NaN, Infinity, -Infinity, null, undefined, "1"]) {
  check("非有限数值 " + String(value) + " 不参与值域判断", evaluateFieldRange({ min: 0 }, value) === null);
}
const lower = evaluateFieldRange({ min: 0, unit: "%" }, -1);
check("单下界返回界值与超限状态", lower.min === 0 && lower.max === null && lower.outOfRange === true);
check("单下界提示含单位", lower.warning === "低于下限 0 %");
check("单下界界内无提示", evaluateFieldRange({ min: 0 }, 2).warning === null);
const upper = evaluateFieldRange({ max: 100 }, 101);
check("单上界返回界值与超限状态", upper.min === null && upper.max === 100 && upper.outOfRange === true);
check("单上界无单位提示", upper.warning === "高于上限 100");
check("双界低于提示", evaluateFieldRange({ min: -40, max: 125, unit: "℃" }, -41).warning === "超出范围：应为 -40–125 ℃");
check("双界高于提示", evaluateFieldRange({ min: 0, max: 100, unit: "%" }, 101).warning === "超出范围：应为 0–100 %");
check("双界无单位提示", evaluateFieldRange({ min: 0, max: 1 }, 2).warning === "超出范围：应为 0–1");
for (const value of [0, 50, 100]) {
  const result = evaluateFieldRange({ min: 0, max: 100 }, value);
  check("双界含边界 " + value, result.outOfRange === false && result.warning === null);
}
check("单下界含等号", !evaluateFieldRange({ min: 1 }, 1).outOfRange);
check("单上界含等号", !evaluateFieldRange({ max: 1 }, 1).outOfRange);
check("相等双界合法", !evaluateFieldRange({ min: 1, max: 1 }, 1).outOfRange);
check("一界无效时保留有效下界", evaluateFieldRange({ min: 0, max: "1" }, -1).warning === "低于下限 0");
check("一界无效时保留有效上界", evaluateFieldRange({ min: null, max: 1 }, 2).warning === "高于上限 1");
check("格式化无界", formatFieldRange({}) === "");
check("格式化无效界", formatFieldRange({ min: NaN, max: "1" }) === "");
check("格式化双界含单位", formatFieldRange({ min: 0, max: 100, unit: "%" }) === "0–100 %");
check("格式化单下界", formatFieldRange({ min: -40, unit: "℃" }) === "≥-40 ℃");
check("格式化单上界", formatFieldRange({ max: 125 }) === "≤125");
check("格式化相等界", formatFieldRange({ min: 0, max: 0 }) === "0–0");

const config = binaryConfig({ min: 0, max: 100, unit: "%" });
const parsed = parseFrame(config, [170, 1, 101]);
check("二进制超限标记", parsed.fields[0].outOfRange === true);
check("二进制超限不影响帧合法性", parsed.ok === true && parsed.errors.length === 0);
check("二进制附值域与提示", JSON.stringify(parsed.fields[0].range) === '{"min":0,"max":100}' && parsed.fields[0].rangeWarning === "超出范围：应为 0–100 %");
const inside = parseFrame(config, [170, 1, 100]).fields[0];
check("二进制界内为 false 且无 warning 属性", inside.outOfRange === false && !("rangeWarning" in inside));
const unbounded = parseFrame(binaryConfig({}), [170, 1, 255]).fields[0];
check("二进制无值域不加属性", !("outOfRange" in unbounded) && !("range" in unbounded));
check("物理值按 scale 与 offset 之后判断", parseFrame(binaryConfig({ scale: 2, offset: 1, max: 100 }), [170, 1, 50]).fields[0].outOfRange === true);
check("原始值超界但物理值界内", parseFrame(binaryConfig({ scale: 0.1, max: 100 }), [170, 1, 200]).fields[0].outOfRange === false);
for (const type of ["enum", "bits", "bytes"]) {
  const result = parseFrame(binaryConfig({ type, choices: { "1": "开" }, bits: { "0": "开" }, size: 1, min: 10 }), [170, 1, 1]);
  check(type + " 配 min 解析不生效", !("outOfRange" in result.fields[0]));
}
const floatBytes = [170, 1, 0, 0, 200, 66];
check("float32 物理值支持值域", parseFrame(binaryConfig({ type: "float32", max: 99 }), floatBytes).fields[0].outOfRange === true);
check("非有限 float32 不标记", !("outOfRange" in parseFrame(binaryConfig({ type: "float32", max: 99 }), [170, 1, 0, 0, 128, 127]).fields[0]));
const ascii = asciiConfig({ min: 0, max: 100, unit: "%" });
const asciiOut = parseAsciiLine(ascii, "TEST,101");
check("ASCII number 超限仍合法", asciiOut.ok && asciiOut.errors.length === 0 && asciiOut.fields[0].outOfRange === true);
check("ASCII 带界值和警告", asciiOut.fields[0].range.max === 100 && asciiOut.fields[0].rangeWarning === "超出范围：应为 0–100 %");
check("ASCII number 界内", parseAsciiLine(ascii, "TEST,100").fields[0].outOfRange === false);
const empty = parseAsciiLine(ascii, "TEST,");
check("ASCII 空值 null 不加标记", empty.ok && empty.fields[0].value === null && !("outOfRange" in empty.fields[0]));
check("ASCII scale/offset 后判界", parseAsciiLine(asciiConfig({ scale: 2, offset: 1, max: 100 }), "TEST,50").fields[0].outOfRange === true);
for (const type of ["string", "enum"]) {
  check("ASCII " + type + " 不标记", !("outOfRange" in parseAsciiLine(asciiConfig({ type, min: 10 }), "TEST,1").fields[0]));
}

for (const bound of ["min", "max"]) {
  for (const value of ["1", null, NaN, Infinity, -Infinity, undefined]) {
    check("校验 " + bound + "=" + String(value) + " 报错", validateConfig(binaryConfig({ [bound]: value })).includes(`字段 数值 的 ${bound} 必须是有限数字`));
  }
}
check("校验 min 大于 max 报错", validateConfig(binaryConfig({ min: 2, max: 1 })).some(error => error.includes("min 不能大于 max")));
for (const field of [{ min: 0 }, { max: 100 }, { min: 1, max: 1 }, { min: -40, max: 125 }]) {
  check("校验合法界 " + JSON.stringify(field), validateConfig(binaryConfig(field)).length === 0 && validateConfig(asciiConfig(field)).length === 0);
}
for (const type of ["enum", "bits", "bytes"]) {
  check("校验二进制 " + type + " 不支持值域", validateConfig(binaryConfig({ type, size: 1, choices: { "1": "开" }, bits: { "0": "开" }, min: 0 })).some(error => error.includes("值域只对数值字段生效")));
}
for (const type of ["string", "enum"]) {
  check("校验 ASCII " + type + " 不支持值域", validateConfig(asciiConfig({ type, choices: { "1": "开" }, max: 1 })).some(error => error.includes("值域只对数值字段生效")));
}
check("校验 ASCII 无效界报错", validateConfig(asciiConfig({ max: "100" })).includes("字段 数值 的 max 必须是有限数字"));

const chinese = importCSV("命令,字段,类型,最小值,最大值\n0x01,温度,int16,-40,125").commands["0x01"].fields[0];
check("导入中文 min/max 表头", chinese.min === -40 && chinese.max === 125);
const english = importCSV("COMMAND,FIELD,TYPE,MiN,MaX\n0x01,battery,uint8,0,100").commands["0x01"].fields[0];
check("导入英文表头忽略大小写", english.min === 0 && english.max === 100);
const aliases = rowsToConfig([["命令", "字段", "类型", "下限", "上限"], ["0x01", "湿度", "uint8", "0", "100"]]).commands["0x01"].fields[0];
check("xlsx 共用行转换支持下限上限", aliases.min === 0 && aliases.max === 100);
const blank = importCSV("command,field,type,min,max\n0x01,value,uint8, ,").commands["0x01"].fields[0];
check("空白单元格不写界", !("min" in blank) && !("max" in blank));
check("单界导入", importCSV("command,field,type,min,max\n0x01,value,uint8,,100").commands["0x01"].fields[0].max === 100);
check("min 非数字抛错带字段名", rejectsImport("命令,字段,类型,min\n0x01,温度,int16,坏值", "字段 温度 的 min"));
check("max 非有限抛错带字段名", rejectsImport("命令,字段,类型,max\n0x01,电量,uint8,Infinity", "字段 电量 的 max"));
check("max 非数字抛错", rejectsImport("command,field,type,max\n0x01,battery,uint8,no", "字段 battery 的 max"));

check("二进制 Markdown 值域列", generateMarkdown(config).includes("| 值域 |") && generateMarkdown(config).includes("| 0–100 % |"));
check("ASCII Markdown 值域列", generateMarkdown(ascii).includes("| 值域 |") && generateMarkdown(ascii).includes("| 0–100 % |"));
check("ASCII keyvalue Markdown 值域列", generateMarkdown(require("../examples/kv-sensor.json")).includes("| -40–125 ℃ |"));
check("Markdown 无界占位", generateMarkdown(binaryConfig({})).includes("| uint8 | - | 1 | - | - |"));
check("C 注释附值域", generateC(config).includes("/* 数值 %，值域 0–100 % */"));
check("C 无界注释保持原样", generateC(binaryConfig({})).includes("/* 数值 */"));
check("生成 JS 含值域逻辑", generateJS(config).includes("evaluateFieldRange") && generateJS(config).includes("item.outOfRange") && generateJS(config).includes("item.rangeWarning"));
check("生成 Python 含值域逻辑", generatePython(config).includes('field.get("min")') && generatePython(config).includes('item["out_of_range"]') && generatePython(config).includes('item["range_warning"]'));
const jsOut = generatedJS(config, [170, 1, 101]);
check("生成 JS 实际运行超限帧", jsOut.ok && jsOut.errors.length === 0 && jsOut.fields[0].outOfRange === true && jsOut.fields[0].rangeWarning === parsed.fields[0].rangeWarning);
const pyOut = generatedPython(config, [170, 1, 101]);
check("生成 Python 实际运行超限帧", pyOut.ok && pyOut.errors.length === 0 && pyOut.fields[0].out_of_range === true && pyOut.fields[0].range_warning === parsed.fields[0].rangeWarning);
for (const [field, bytes, warning] of [
  [{ min: 2 }, [170, 1, 1], "低于下限 2"],
  [{ max: 1, unit: "%" }, [170, 1, 2], "高于上限 1 %"],
  [{ scale: 2, offset: 1, max: 100 }, [170, 1, 50], "高于上限 100"],
  [{ type: "float32", min: 0, max: 99 }, floatBytes, "超出范围：应为 0–99"],
]) {
  check("生成 JS/Python 提示一致 " + warning,
    generatedJS(binaryConfig(field), bytes).fields[0].rangeWarning === warning &&
    generatedPython(binaryConfig(field), bytes).fields[0].range_warning === warning);
}
check("生成 JS 界内无 warning", generatedJS(config, [170, 1, 100]).fields[0].outOfRange === false && !("rangeWarning" in generatedJS(config, [170, 1, 100]).fields[0]));
check("生成 Python 界内无 warning", generatedPython(config, [170, 1, 100]).fields[0].out_of_range === false && !("range_warning" in generatedPython(config, [170, 1, 100]).fields[0]));
for (const type of ["enum", "bits", "bytes"]) {
  const nonnumeric = binaryConfig({ type, size: 1, choices: { "1": "开" }, bits: { "0": "开" }, min: 10 });
  check("生成代码 " + type + " 不标记", !("outOfRange" in generatedJS(nonnumeric, [170, 1, 1]).fields[0]) && !("out_of_range" in generatedPython(nonnumeric, [170, 1, 1]).fields[0]));
}
check("生成代码无界不加属性", !("outOfRange" in generatedJS(binaryConfig({}), [170, 1, 1]).fields[0]) && !("out_of_range" in generatedPython(binaryConfig({}), [170, 1, 1]).fields[0]));

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
