"use strict";
const { diffConfigs, formatConfigDiff, formatDiffValue } = require("../src/config-diff.js");

let pass = 0, fail = 0;
function check(name, condition) { if (condition) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }
function base() {
  return {
    name: "旧配置", version: "1", frame: { header: [170, 85], checksum: { type: "crc16" }, lengthField: { offset: 2, size: 1 } },
    commandField: { offset: 3, size: 1 }, commands: {
      "0x21": { name: "温度", fields: [{ name: "temp", type: "uint16", scale: 0.1, unit: "℃" }, { name: "state", type: "enum", choices: { 0: "关", 1: "开" } }] },
      STATUS: { name: "状态", fields: [{ name: "ok", type: "uint8" }] },
    },
  };
}
let a = base(), b = JSON.parse(JSON.stringify(a));
let d = diffConfigs(a, b);
check("完全一致 identical", d.identical);
check("完全一致 summary 全零", Object.values(d.summary).every(value => value === 0));
const reorderedKeys = { ...base(), frame: { lengthField: { size: 1, offset: 2 }, checksum: { type: "crc16" }, header: [170, 85] } };
check("对象键序不同不算差异", diffConfigs(a, reorderedKeys).identical);
b.name = "新配置"; b.version = "2";
d = diffConfigs(a, b);
check("name/version 改动", d.metaChanges.length === 2 && d.metaChanges[0].from === "旧配置" && d.metaChanges[1].to === "2");
b = JSON.parse(JSON.stringify(a)); b.frame.header = [170, 86]; b.frame.checksum.type = "xor"; b.frame.lengthField = undefined;
d = diffConfigs(a, b);
check("frame.header 整体比较", d.frameChanges.some(x => x.path === "header"));
check("checksum.type 改动", d.frameChanges.some(x => x.path === "checksum.type"));
check("lengthField 缺失展开叶子", d.frameChanges.some(x => x.path === "lengthField.offset") && d.frameChanges.some(x => x.path === "lengthField.size"));
b = JSON.parse(JSON.stringify(a)); delete b.frame;
check("frame 一边缺失", diffConfigs(a, b).frameChanges.some(x => x.path === "header"));
b = JSON.parse(JSON.stringify(a)); b.commandField.offset = 4;
check("commandField offset 改动", diffConfigs(a, b).commandFieldChanges[0].path === "offset");
b = JSON.parse(JSON.stringify(a)); b.commands["0x22"] = { name: "亮度", fields: [{ name: "value" }, { name: "raw" }] };
d = diffConfigs(a, b);
check("命令新增含 fieldCount", d.addedCommands[0].key === "0x22" && d.addedCommands[0].fieldCount === 2);
b = JSON.parse(JSON.stringify(a)); delete b.commands.STATUS;
d = diffConfigs(a, b);
check("命令删除含 fieldCount", d.removedCommands[0].key === "STATUS" && d.removedCommands[0].fieldCount === 1);
b = JSON.parse(JSON.stringify(a)); delete b.commands["0x21"]; b.commands["0X0021"] = JSON.parse(JSON.stringify(a.commands["0x21"])); b.commands["0X0021"].name = "温度新";
d = diffConfigs(a, b);
check("十六进制大小写前导零归一化", d.addedCommands.length === 0 && d.removedCommands.length === 0 && d.changedCommands[0].key === "0X0021");
b = JSON.parse(JSON.stringify(a)); b.commands.STATUS.name = "状态新";
check("ASCII 文本命令精确匹配", diffConfigs(a, b).changedCommands[0].key === "STATUS");
b = JSON.parse(JSON.stringify(a)); b.commands["0x21"].name = "温度新";
check("命令改名", diffConfigs(a, b).changedCommands[0].nameFrom === "温度" && diffConfigs(a, b).changedCommands[0].nameTo === "温度新");
b = JSON.parse(JSON.stringify(a)); b.commands["0x21"].fields.push({ name: "extra" }); b.commands["0x21"].fields.splice(0, 1);
d = diffConfigs(a, b);
check("字段新增删除按顺序", d.changedCommands[0].addedFields[0] === "extra" && d.changedCommands[0].removedFields[0] === "temp");
b = JSON.parse(JSON.stringify(a)); b.commands["0x21"].fields[0].type = "int16"; b.commands["0x21"].fields[0].scale = undefined; b.commands["0x21"].fields[0].unit = "C";
d = diffConfigs(a, b);
check("字段属性改动", d.changedCommands[0].changedFields[0].changes.map(x => x.prop).join(",") === "scale,type,unit");
b = JSON.parse(JSON.stringify(a)); b.commands["0x21"].fields[0].offset = 1;
check("属性从无到有", diffConfigs(a, b).changedCommands[0].changedFields[0].changes[0].prop === "offset");
b = JSON.parse(JSON.stringify(a)); delete b.commands["0x21"].fields[0].unit;
check("属性从有到无", diffConfigs(a, b).changedCommands[0].changedFields[0].changes[0].prop === "unit");
b = JSON.parse(JSON.stringify(a)); b.commands["0x21"].fields[1].choices = { 1: "开", 0: "关" };
check("choices 键序无关", diffConfigs(a, b).changedCommands.length === 0);
b = JSON.parse(JSON.stringify(a)); b.commands["0x21"].fields[1].choices[1] = "启用";
check("choices 内容变化", diffConfigs(a, b).changedCommands[0].changedFields[0].name === "state");
b = JSON.parse(JSON.stringify(a)); b.commands["0x21"].fields.reverse();
d = diffConfigs(a, b);
check("字段重排 reordered", d.changedCommands[0].reordered === true);
b = JSON.parse(JSON.stringify(a)); b.commands["0x21"].fields.splice(1, 0, { name: "middle" });
check("中间插入字段不算重排", diffConfigs(a, b).changedCommands[0].reordered === false);
b = JSON.parse(JSON.stringify(a)); b.commands.NEW = { fields: [{ name: "x" }, { name: "y" }] }; b.commands["0x21"].fields[0].type = "int16"; delete b.commands.STATUS;
d = diffConfigs(a, b);
check("summary 命令计数", d.summary.addedCommands === 1 && d.summary.removedCommands === 1 && d.summary.changedCommands === 1);
check("summary 字段不计新增命令", d.summary.addedFields === 0 && d.summary.removedFields === 0 && d.summary.changedFields === 1);
function freezeDeep(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}
const frozenA = freezeDeep(JSON.parse(JSON.stringify(a)));
const frozenB = freezeDeep(JSON.parse(JSON.stringify(b)));
const beforeFrozen = JSON.stringify([frozenA, frozenB]);
try { diffConfigs(frozenA, frozenB); check("冻结入参不被改动", JSON.stringify([frozenA, frozenB]) === beforeFrozen); } catch (e) { check("冻结入参不被改动", false); }
check("null 入参抛错", (() => { try { diffConfigs(null, a); return false; } catch (e) { return /旧配置/.test(e.message); } })());
check("数组入参抛错", (() => { try { diffConfigs([], a); return false; } catch (e) { return true; } })());
check("字符串入参抛错", (() => { try { diffConfigs("x", a); return false; } catch (e) { return true; } })());
check("formatDiffValue 各类型", formatDiffValue(undefined) === "（无）" && formatDiffValue(null) === "null" && formatDiffValue("x") === "x" && formatDiffValue(2) === "2" && formatDiffValue(true) === "true" && formatDiffValue([1]) === "[1]");
check("formatConfigDiff 一致文案", formatConfigDiff(diffConfigs(a, a), "", "").includes("未命名配置") && formatConfigDiff(diffConfigs(a, a), "", "").includes("完全一致"));
b = JSON.parse(JSON.stringify(a)); b.commands.NEW = { name: "新增", fields: [{ name: "n" }] }; delete b.commands.STATUS; b.commands["0x21"].name = "温度新"; b.commands["0x21"].fields[0].unit = "C";
const text = formatConfigDiff(diffConfigs(a, b), "A", "B");
check("formatConfigDiff 含新增删除改动命令", text.includes("新增命令（1 条）") && text.includes("删除命令（1 条）") && text.includes("改动命令（1 条）"));
check("formatConfigDiff 含汇总行", text.includes("汇总：新增命令 1 条、删除命令 1 条、改动命令 1 条"));
check("新增命令无名称用空串", diffConfigs({}, { commands: { NEW: { fields: [] } } }).addedCommands[0].name === "");
check("元信息缺失保留 undefined", diffConfigs({}, { version: "2" }).metaChanges[0].from === undefined);
check("新增嵌套对象展开叶子", JSON.stringify(diffConfigs({}, { frame: { lengthField: { offset: 2, size: 1 } } }).frameChanges.map(change => change.path)) === '["lengthField.offset","lengthField.size"]');
check("整份 frame 缺失保留叶子值", diffConfigs(a, {}).frameChanges.find(change => change.path === "checksum.type").from === "crc16");
check("commandField 缺失展开属性", diffConfigs({ commandField: { token: 0, key: "TYPE" } }, {}).commandFieldChanges.length === 2);
check("ASCII 命令大小写不归一化", diffConfigs({ commands: { GPGGA: {} } }, { commands: { gpgga: {} } }).summary.addedCommands === 1);
check("ASCII 命令空白不修剪", diffConfigs({ commands: { " STATUS": {} } }, { commands: { STATUS: {} } }).summary.removedCommands === 1);
check("仅命令键写法不同仍一致", diffConfigs({ commands: { "0x21": a.commands["0x21"] } }, { commands: { "0X0021": a.commands["0x21"] } }).identical);
check("大十六进制命令键不丢精度", diffConfigs({ commands: { "0x10000000000000000": {} } }, { commands: { "0x10000000000000001": {} } }).addedCommands.length === 1);
b = base(); b.commands["0x21"].fields[0].custom = { nested: [1, 2] };
check("自定义属性整体比较", diffConfigs(a, b).changedCommands[0].changedFields[0].changes[0].prop === "custom");
b = base(); b.commands["0x21"].fields[0].bits = { flag: { index: 1, label: "运行" } };
const withBits = JSON.parse(JSON.stringify(b));
withBits.commands["0x21"].fields[0].bits = { flag: { label: "运行", index: 1 } };
check("bits 嵌套对象键序不影响结果", diffConfigs(b, withBits).identical);
withBits.commands["0x21"].fields[0].bits.flag.index = 2;
check("bits 整体报告而不展开", diffConfigs(b, withBits).changedCommands[0].changedFields[0].changes[0].prop === "bits");
check("新配置不是对象时指明新配置", (() => { try { diffConfigs(a, null); return false; } catch (e) { return /新配置/.test(e.message); } })());
check("Date 不是普通对象", (() => { try { diffConfigs(new Date(), a); return false; } catch (e) { return true; } })());
check("formatDiffValue 对象与 false", formatDiffValue({ key: 1 }) === '{"key":1}' && formatDiffValue(false) === "false");
check("一致文本完整且为字符串", formatConfigDiff(diffConfigs({}, {}), undefined, "") === "对比：「未命名配置」→「未命名配置」\n两份配置完全一致，没有差异。");
const fullOld = {
  name: "旧", version: "1", frame: { header: [1] }, commandField: { offset: 1 },
  commands: { OLD: { fields: [{}] }, SAME: { name: "旧命令", fields: [{ name: "x", type: "u8" }, { name: "y" }, { name: "gone" }] } },
};
const fullNew = {
  name: "新", version: "2", frame: { header: [2] }, commandField: { offset: 2 },
  commands: { NEW: { fields: [{}] }, SAME: { name: "新命令", fields: [{ name: "y" }, { name: "x", type: "u16" }, { name: "added" }] } },
};
const fullDiff = diffConfigs(fullOld, fullNew);
check("跨命令汇总所有字段变化", JSON.stringify(fullDiff.summary) === '{"addedCommands":1,"removedCommands":1,"changedCommands":1,"addedFields":1,"removedFields":1,"changedFields":1}');
check("完整文本段落条目缩进与汇总", formatConfigDiff(fullDiff, "A", "B") === [
  "对比：「A」→「B」", "基本信息：", "  名称：旧 → 新", "  版本：1 → 2",
  "帧结构 frame：", "  header：[1] → [2]", "命令字段 commandField：", "  offset：1 → 2",
  "新增命令（1 条）：", "  + NEW（1 个字段）", "删除命令（1 条）：", "  - OLD（1 个字段）",
  "改动命令（1 条）：", "  SAME 旧命令 → 新命令", "    + 字段 added", "    - 字段 gone",
  "    字段 x：type u8 → u16", "    字段顺序有变化（共有字段的相对顺序不同）",
  "汇总：新增命令 1 条、删除命令 1 条、改动命令 1 条；新增字段 1 个、删除字段 1 个、改动字段 1 个。",
].join("\n"));

console.log(fail ? `\n结果：${fail} 失败，${pass} 通过` : `\n结果：${pass} 通过，0 失败`);
process.exit(fail ? 1 : 0);
