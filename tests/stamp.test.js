"use strict";
const { canonicalStringify, configHash, configStamp, generateJS, generatePython, generateC, generateMarkdown } = require("../src/codegen.js");
const config = require("../examples/robot-status.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
function reverseKeys(value) {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).reverse().map(key => [key, reverseKeys(value[key])]));
  }
  return value;
}

check("规范 JSON 递归排序对象键并保持数组顺序", canonicalStringify({ z: [{ b: 2, a: 1 }, 3, null], a: true }) === '{"a":true,"z":[{"a":1,"b":2},3,null]}');
check("同一配置递归调整键顺序后哈希相同", configHash(config) === configHash(reverseKeys(config)));
const changed = JSON.parse(JSON.stringify(config));
changed.commands["0x21"].fields[1].scale = 0.2;
check("改动 scale 后配置哈希不同", configHash(config) !== configHash(changed));
const unversioned = JSON.parse(JSON.stringify(config));
delete unversioned.version;
check("未提供 version 时版本为未标注", configStamp(unversioned).version === "未标注");
const stamp = configStamp(config);
check("机器人状态示例版本为 1.0", stamp.version === "1.0");
check("配置哈希为八位小写十六进制", /^[0-9a-f]{8}$/.test(stamp.hash));

for (const [name, generate] of [["JS", generateJS], ["Python", generatePython], ["C", generateC], ["Markdown", generateMarkdown]]) {
  const output = generate(config);
  check(name + " 产物包含配置版本与哈希", output.includes("配置版本：" + stamp.version) && output.includes("配置哈希：" + stamp.hash));
  check(name + " 产物包含工具版本", output.includes("protocol-tool v0.21"));
}

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
