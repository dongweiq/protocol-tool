"use strict";
// v0.13 协议库整库备份测试：整库导出为备份 JSON / 从备份文件恢复（替换或合并）。
// 导出 -> 恢复的往返用真实配置验证：备份里的配置必须逐字一致，坏文件整份拒绝。
const fs = require("fs");
const path = require("path");
const {
  LIBRARY_BACKUP_FORMAT,
  LIBRARY_BACKUP_VERSION,
  serializeLibraryBackup,
  parseLibraryBackup,
  mergeLibraryBackup,
  replaceLibraryBackup,
  backupFileName,
} = require("../src/library-backup.js");

let passed = 0, failed = 0;
function check(name, cond) { if (cond) { passed++; console.log("  ✓ " + name); } else { failed++; console.log("  ✗ " + name); } }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const robotCfg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "examples", "robot-status.json"), "utf-8"));
const modbusCfg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "examples", "modbus-rtu-read-registers.json"), "utf-8"));
const gpggaCfg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "examples", "gpgga.json"), "utf-8"));
const lib = [
  { name: "机器人主控协议", ver: "v3", savedAt: "2026/12/6 08:00:00", config: robotCfg },
  { name: "Modbus 读寄存器", ver: "", savedAt: "2026/12/6 08:01:00", config: modbusCfg },
  { name: "GPS 定位", ver: "v1", savedAt: "2026/12/6 08:02:00", config: gpggaCfg },
];

// 1. 导出：格式标记、版本、条目数与内容
const text = serializeLibraryBackup(lib);
const parsed = JSON.parse(text);
check("备份文件带格式标记与版本 1", parsed.format === LIBRARY_BACKUP_FORMAT && parsed.version === LIBRARY_BACKUP_VERSION);
check("备份文件条目数与库一致", parsed.count === 3 && parsed.items.length === 3);
check("备份条目保留名称、版本备注与保存时间", parsed.items[0].name === "机器人主控协议" && parsed.items[0].ver === "v3" && parsed.items[0].savedAt === "2026/12/6 08:00:00");
check("备份里的配置与原配置一致", eq(parsed.items[0].config, robotCfg) && eq(parsed.items[1].config, modbusCfg));
check("ASCII 配置（GPGGA）也能进备份", eq(parsed.items[2].config, gpggaCfg));
check("导出文本带两格缩进、末尾换行（人能直接读）", text.includes('\n  "format"') && text.endsWith("\n"));
check("导出时原库不被改动", lib.length === 3 && lib[0].ver === "v3");

// 2. 导出：坏条目直接抛错，不产出文件内容
let threw = false;
try { serializeLibraryBackup([{ name: "坏的", ver: "", savedAt: "", config: {} }]); } catch (e) { threw = /校验不通过/.test(e.message); }
check("含坏配置的库导出时抛错", threw);
threw = false;
try { serializeLibraryBackup([{ name: "", ver: "", savedAt: "", config: robotCfg }]); } catch (e) { threw = /没有配置名称/.test(e.message); }
check("无名称的条目导出时抛错", threw);
threw = false;
try { serializeLibraryBackup("not-an-array"); } catch (e) { threw = /不是一个数组/.test(e.message); }
check("非数组导出时抛错", threw);

// 3. 导出 -> 恢复往返：备份文本再恢复，条目与配置逐字一致
const roundTrip = parseLibraryBackup(text);
check("导出再恢复往返成功", roundTrip.ok === true && roundTrip.items.length === 3);
check("往返后条目名称与版本备注一致", roundTrip.ok && roundTrip.items[0].name === "机器人主控协议" && roundTrip.items[0].ver === "v3");
check("往返后配置逐字一致", roundTrip.ok && eq(roundTrip.items[0].config, robotCfg) && eq(roundTrip.items[2].config, gpggaCfg));
check("恢复出的条目是深拷贝，改它不影响原库", roundTrip.ok && (() => { roundTrip.items[0].config.name = "改过"; return lib[0].config.name === robotCfg.name; })());

// 4. 空库备份：导出与恢复都正常
const emptyText = serializeLibraryBackup([]);
check("空库导出成功，items 为空数组", JSON.parse(emptyText).count === 0 && JSON.parse(emptyText).items.length === 0);
check("空备份恢复成功，得到空条目数组", parseLibraryBackup(emptyText).ok === true && parseLibraryBackup(emptyText).items.length === 0);

// 5. 恢复：坏文件整份拒绝，报错指明原因
const badJson = parseLibraryBackup("{not json");
check("不是 JSON 的文件恢复失败并说明原因", badJson.ok === false && /JSON/.test(badJson.error));
const notBackup = parseLibraryBackup(JSON.stringify({ format: "something-else", version: 1, items: [] }));
check("格式标记不对的文件恢复失败", notBackup.ok === false && /不是协议库备份文件/.test(notBackup.error));
const badVersion = parseLibraryBackup(JSON.stringify({ format: LIBRARY_BACKUP_FORMAT, version: 99, items: [] }));
check("版本不支持的文件恢复失败", badVersion.ok === false && /不支持的备份版本/.test(badVersion.error));
const noItems = parseLibraryBackup(JSON.stringify({ format: LIBRARY_BACKUP_FORMAT, version: 1 }));
check("没有 items 数组的备份恢复失败", noItems.ok === false && /items/.test(noItems.error));
const badItem = parseLibraryBackup(JSON.stringify({
  format: LIBRARY_BACKUP_FORMAT, version: 1, count: 2,
  items: [
    { name: "好的", ver: "", savedAt: "", config: robotCfg },
    { name: "坏的", ver: "", savedAt: "", config: {} },
  ],
}));
check("任一条配置坏了整份备份都拒绝", badItem.ok === false && /第 2 条/.test(badItem.error) && /校验不通过/.test(badItem.error));
const nameless = parseLibraryBackup(JSON.stringify({
  format: LIBRARY_BACKUP_FORMAT, version: 1, count: 1,
  items: [{ name: "   ", ver: "", savedAt: "", config: robotCfg }],
}));
check("无名称的条目整份拒绝", nameless.ok === false && /没有配置名称/.test(nameless.error));

// 6. 恢复兼容：纯条目数组（无格式标记）也能恢复
const plainArray = parseLibraryBackup(JSON.stringify([{ name: "直接数组", ver: "", savedAt: "", config: modbusCfg }]));
check("纯条目数组也能恢复", plainArray.ok === true && plainArray.items.length === 1 && plainArray.items[0].name === "直接数组");
const plainBad = parseLibraryBackup(JSON.stringify([{ name: "坏的", config: {} }]));
check("纯数组里有坏条目也整份拒绝", plainBad.ok === false);

// 7. 合并恢复：同名替换（位置不变），新名字追加
const existing = [
  { name: "机器人主控协议", ver: "v2 旧版", savedAt: "旧", config: robotCfg },
  { name: "本地才有的", ver: "", savedAt: "", config: modbusCfg },
];
const imported = [
  { name: "机器人主控协议", ver: "v3 新版", savedAt: "新", config: robotCfg },
  { name: "新来的", ver: "", savedAt: "", config: gpggaCfg },
];
const merged = mergeLibraryBackup(existing, imported);
check("合并后共 3 条：同名替换 + 新名字追加", merged.length === 3);
check("同名条目替换后位置不变、内容是新的", merged[0].name === "机器人主控协议" && merged[0].ver === "v3 新版" && merged[0].savedAt === "新");
check("本地独有的条目保留", merged[1].name === "本地才有的");
check("新名字追加到末尾", merged[2].name === "新来的");
check("合并时原数组不被改动", existing[0].ver === "v2 旧版" && existing.length === 2);
check("合并容忍空参数", mergeLibraryBackup(null, imported).length === 2 && mergeLibraryBackup(existing, null).length === 2);

// 8. 替换恢复：整库换成备份里的条目
const replaced = replaceLibraryBackup(imported);
check("替换后只剩备份里的条目", replaced.length === 2 && replaced[0].name === "机器人主控协议" && replaced[1].name === "新来的");
check("替换出的是深拷贝", (() => { replaced[0].config.name = "改过"; return imported[0].config.name === robotCfg.name; })());

// 9. 备份文件名：按本地日期生成
check("备份文件名含日期、以后缀结尾", backupFileName(new Date(2026, 11, 6)) === "protocol-library-backup-2026-12-06.json");
check("备份文件名月份与日期补零", backupFileName(new Date(2026, 0, 5)) === "protocol-library-backup-2026-01-05.json");

console.log(`\n结果：${passed} 通过，${failed} 失败`);
process.exit(failed ? 1 : 0);
