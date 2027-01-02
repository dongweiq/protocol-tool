"use strict";
// v0.42 录制列表命令占比小结测试：降序与稳定顺序、最大余数法百分比、
// 无法识别/未定义/ASCII 命令、文案格式、坏入参、占比不受过滤影响。
const {
  listRecordingCommands, filterRecordingsByCommand,
  commandSharesFromList, recordingCommandShares, formatRecordingCommandShares,
} = require("../src/recording-filter.js");
const robot = require("../examples/robot-status.json");
const kv = require("../examples/kv-sensor.json");

const enc = new TextEncoder();
const frame21 = [0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05, 0x6D, 0x01, 0x57, 0x01, 0x88, 0xD2];
const frame22 = [0xAA, 0x55, 0x03, 0x22, 0x01, 0x50, 0x00, 0x00];
const frame99 = [0xAA, 0x55, 0x01, 0x99, 0x00, 0x00];
const short = [0xAA, 0x55];
function recs(frames) { return frames.map((bytes, i) => ({ bytes, at: (i + 1) * 1000 })); }
function deepFreeze(o) {
  if (o && typeof o === "object") { Object.values(o).forEach(deepFreeze); Object.freeze(o); }
  return o;
}

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

// 8 帧 0x21 + 2 帧 0x22：占比 80% / 20%，多的在前
const main = recordingCommandShares(robot, recs([
  frame22, frame21, frame21, frame21, frame21, frame21, frame21, frame21, frame21, frame22,
]));
check("占比按帧数降序且带命令名",
  main.length === 2 && main[0].command === "0x21" && main[0].commandName === "状态上报"
  && main[0].count === 8 && main[1].command === "0x22" && main[1].count === 2);
check("整数占比 percent 与文案", main[0].percent === 80 && main[0].percentText === "80%"
  && main[1].percent === 20 && main[1].percentText === "20%");
check("完整小结文案",
  formatRecordingCommandShares(main) === "命令占比：0x21 状态上报 8 帧（80%） · 0x22 灯光状态 2 帧（20%）");

// 三等分：33.3 三份对不上 100，最大余数法补一份成 33.4
const thirds = commandSharesFromList([
  { command: "0x21", commandName: "状态上报", count: 1 },
  { command: "0x22", commandName: "灯光状态", count: 1 },
  { command: "0x99", commandName: "", count: 1 },
]);
check("三等分百分比之和恰为 100",
  Math.abs(thirds.reduce((a, s) => a + s.percent, 0) - 100) < 1e-9);
check("三等分余数补给先出现的一类（同数稳定顺序）",
  thirds.map((s) => s.percentText).join(",") === "33.4%,33.3%,33.3%"
  && thirds.map((s) => s.command).join(",") === "0x21,0x22,0x99");

// 同数保持首次出现顺序（不按命令字排序）
const tied = recordingCommandShares(robot, recs([frame22, frame21, frame22, frame21]));
check("同帧数保持首次出现顺序", tied.map((s) => s.command).join(",") === "0x22,0x21"
  && tied.every((s) => s.percent === 50));

// 无法识别与未定义命令
const mixed = recordingCommandShares(robot, recs([frame21, frame21, frame99, short]));
check("无法识别帧单独成一类且 command 为 null",
  mixed.some((s) => s.command === null && s.count === 1 && s.percent === 25));
check("未定义命令只有命令字没有名字",
  mixed.some((s) => s.command === "0x99" && s.commandName === "" && s.percent === 25));
check("文案里无法识别与未定义命令的写法",
  formatRecordingCommandShares(mixed)
    === "命令占比：0x21 状态上报 2 帧（50%） · 0x99 1 帧（25%） · 无法识别命令 1 帧（25%）");

// 极小占比显示 <0.1%，大头不被凑成 100%
const tiny = commandSharesFromList([
  { command: "0x21", commandName: "状态上报", count: 10000 },
  { command: "0x22", commandName: "灯光状态", count: 1 },
]);
check("极小占比显示 <0.1%", tiny[1].percent === 0 && tiny[1].percentText === "<0.1%");
check("极小占比时大头为 100% 且总和仍为 100",
  tiny[0].percent === 100 && tiny[0].percentText === "100%");

// ASCII 命令占比
const ascii = recordingCommandShares(kv, recs([
  [...enc.encode("TYPE=STATUS,TEMP=23.5")],
  [...enc.encode("TYPE=ALARM,CODE=E1")],
  [...enc.encode("TYPE=STATUS,TEMP=24.0")],
  [...enc.encode("TYPE=STATUS,TEMP=24.5")],
]));
check("ASCII 命令占比带名字",
  ascii[0].command === "STATUS" && ascii[0].commandName === "状态上报"
  && ascii[0].count === 3 && ascii[0].percent === 75 && ascii[1].command === "ALARM");

// 空与坏入参
check("空录制占比为空、文案为空",
  recordingCommandShares(robot, []).length === 0 && formatRecordingCommandShares([]) === "");
check("非数组录制抛错", (() => {
  try { recordingCommandShares(robot, null); return false; }
  catch (e) { return /不是一个数组/.test(e.message); }
})());
check("非数组命令清单抛错", (() => {
  try { commandSharesFromList("0x21"); return false; }
  catch (e) { return /不是一个数组/.test(e.message); }
})());
check("坏 count 条目跳过、全坏返回空",
  commandSharesFromList([
    { command: "0x21", commandName: "", count: 0 },
    { command: "0x22", commandName: "", count: -1 },
    { command: "0x99", commandName: "", count: 1.5 },
    null, "x",
  ]).length === 0
  && commandSharesFromList([
    { command: "0x21", commandName: "", count: 3 },
    { command: "0x22", commandName: "", count: "2" },
  ]).length === 1);
check("format 对非数组与坏条目不崩",
  formatRecordingCommandShares(null) === "" && formatRecordingCommandShares([null, { count: 0 }]) === "");
check("format 缺 percentText 时按 percent 兜底",
  formatRecordingCommandShares([{ command: "0x21", commandName: "状态上报", count: 1, percent: 12.5 }])
    === "命令占比：0x21 状态上报 1 帧（12.5%）");

// total 省略与显式传入结果一致；与 listRecordingCommands 搭配（页面用法）
const records = recs([frame21, frame21, frame22, short]);
check("total 省略用 count 之和，与显式 total 一致",
  JSON.stringify(commandSharesFromList(listRecordingCommands(robot, records)))
    === JSON.stringify(commandSharesFromList(listRecordingCommands(robot, records), records.length)));

// 占比按整段录制算：先按命令过滤查看，再算占比仍是整段结果
const filtered = filterRecordingsByCommand(robot, records, "0x21");
check("过滤只看一类后占比仍按整段算",
  filtered.length === 2
  && recordingCommandShares(robot, records)[0].percent === 50
  && recordingCommandShares(robot, records).length === 3);

// 不改动入参（深冻结也能算）
check("深冻结入参不被改动", (() => {
  const cmds = deepFreeze(listRecordingCommands(robot, records));
  const before = JSON.stringify(cmds);
  const shares = commandSharesFromList(cmds, records.length);
  return JSON.stringify(cmds) === before && shares[0].command === "0x21";
})());
check("返回新对象，改结果不影响命令清单", (() => {
  const cmds = listRecordingCommands(robot, records);
  const shares = commandSharesFromList(cmds, records.length);
  shares[0].count = 999;
  return cmds.find((c) => c.command === "0x21").count === 2;
})());

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
