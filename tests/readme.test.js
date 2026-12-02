"use strict";
// v0.9 英文版 README 测试：README_EN.md 存在、内容完整、中英文版本列表一致、互相有链接。
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const zh = fs.readFileSync(path.join(root, "README.md"), "utf-8");
const en = fs.readFileSync(path.join(root, "README_EN.md"), "utf-8");
let failed = 0;
let passed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

check("README_EN.md 非空（不少于 3000 字符）", en.length >= 3000);
check("英文版包含在线版入口链接", en.includes("https://dongweiq.github.io/protocol-tool/"));
check("英文版包含 Quick start", en.includes("## Quick start"));
check("英文版包含 Config format", en.includes("## Config format"));
check("英文版包含 Development & testing", en.includes("## Development & testing"));
check("英文版包含 Versions", en.includes("## Versions"));
check("英文版包含 License", en.includes("## License"));
check("英文版包含两个内置示例协议（Modbus / BLE）", en.includes("Modbus RTU") && en.includes("BLE"));
check("英文版包含 v0.9 版本条目", /^- v0\.9:/m.test(en));

function versions(text) {
  return [...text.matchAll(/^-\s+(v\d+\.\d+)/gm)].map((m) => m[1]);
}
const zhVersions = versions(zh);
const enVersions = versions(en);
check("中英文版本列表一致", zhVersions.length > 0 && JSON.stringify(zhVersions) === JSON.stringify(enVersions));
check("中文版链接到英文版", zh.includes("README_EN.md"));
check("英文版链接回中文版", en.includes("README.md"));
check("英文版无中文字符", !/[\u4e00-\u9fff]/.test(en));

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
