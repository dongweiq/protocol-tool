"use strict";
// v0.10 命令预置与定时发送测试：预置校验、拼帧一致、定时调度器、列表序列化。
const { createPreset, validatePreset, buildPresetFrame, createScheduler, serializePresets, parsePresets, MIN_INTERVAL_MS } = require("../src/cmdpreset");
const { encodeFrame } = require("../src/encoder");
const config = require("../examples/robot-status.json");

let failed = 0;
let passed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- 预置校验 ----------
const good = createPreset({ name: "心跳轮询", command: "0x22", values: { "灯开关": "开", "亮度": 80 }, intervalMs: 1000 });
check("合法预置校验通过", validatePreset(config, good).length === 0);
check("createPreset 默认 intervalMs 为 0（只手动）", createPreset({ name: "x", command: "0x22", values: {} }).intervalMs === 0);
check("createPreset 自动生成 id", typeof createPreset({ name: "x", command: "0x22", values: {} }).id === "string");
check("空名称被拒绝", validatePreset(config, { ...good, name: "  " }).length > 0);
check("未知命令被拒绝", validatePreset(config, { ...good, command: "0x99" }).some(e => e.includes("未定义的命令")));
check("未知字段被拒绝", validatePreset(config, { ...good, values: { "不存在": 1 } }).length > 0);
check("数值字段写字符串被拒绝", validatePreset(config, { ...good, values: { "灯开关": "开", "亮度": "高" } }).length > 0);
check("枚举非法标签被拒绝", validatePreset(config, { ...good, values: { "灯开关": "闪烁", "亮度": 1 } }).length > 0);
check("枚举写数字键也合法", validatePreset(config, { ...good, values: { "灯开关": 1, "亮度": 1 } }).length === 0);
const status = createPreset({ name: "状态", command: "0x21", values: { "电机转速": 100, "温度": 25, "电量": 90, "状态位": ["运行", "充电"] }, intervalMs: 0 });
check("状态位标签数组校验通过", validatePreset(config, status).length === 0);
check("状态位非法标签被拒绝", validatePreset(config, { ...status, values: { ...status.values, "状态位": ["爆炸"] } }).length > 0);
check("间隔 0 合法（只手动发送）", validatePreset(config, { ...good, intervalMs: 0 }).length === 0);
check("间隔小于最短值被拒绝", validatePreset(config, { ...good, intervalMs: MIN_INTERVAL_MS - 1 }).length > 0);
check("间隔等于最短值合法", validatePreset(config, { ...good, intervalMs: MIN_INTERVAL_MS }).length === 0);
check("负间隔被拒绝", validatePreset(config, { ...good, intervalMs: -100 }).length > 0);
check("非整数间隔被拒绝", validatePreset(config, { ...good, intervalMs: 150.5 }).length > 0);
check("字段值不是对象被拒绝", validatePreset(config, { ...good, values: [1, 2] }).length > 0);

// ---------- 预置拼帧与编码器逐字节一致 ----------
const built = buildPresetFrame(config, good, encodeFrame);
const direct = encodeFrame(config, "0x22", { "灯开关": "开", "亮度": 80 });
check("预置拼帧与直接拼帧逐字节一致", JSON.stringify(built) === JSON.stringify(direct));
const builtStatus = buildPresetFrame(config, status, encodeFrame);
const directStatus = encodeFrame(config, "0x21", { "电机转速": 100, "温度": 25, "电量": 90, "状态位": ["运行", "充电"] });
check("状态上报预置拼帧逐字节一致", JSON.stringify(builtStatus) === JSON.stringify(directStatus));
let threw = false;
try { buildPresetFrame(config, { ...good, command: "0x99" }, encodeFrame); } catch (e) { threw = true; }
check("非法预置拼帧直接抛错", threw);

// ---------- 定时调度器（真实定时器，100ms 间隔） ----------
(async () => {
  const sched = createScheduler();
  const loop = createPreset({ name: "轮询", command: "0x22", values: { "灯开关": "开", "亮度": 50 }, intervalMs: 100 });
  let calls = 0;
  sched.start(loop, () => { calls++; });
  await sleep(350);
  check("循环发送按间隔重复触发（350ms 内至少 3 次，含立即发的一次）", calls >= 3);
  check("运行中可查询", sched.isRunning(loop.id) && sched.runningIds().includes(loop.id));
  const n = sched.sendCount(loop.id);
  check("发送计数在增长", n >= 3);
  sched.stop(loop.id);
  const afterStop = calls;
  await sleep(250);
  check("停止后不再发送", calls === afterStop);
  check("停止后查询不到", !sched.isRunning(loop.id));

  let dupErr = false;
  sched.start(loop, () => {});
  try { sched.start(loop, () => {}); } catch (e) { dupErr = true; }
  check("同一预置重复启动被拒绝", dupErr);
  sched.stopAll();
  check("stopAll 后全部停掉", sched.runningIds().length === 0);

  let manualErr = false;
  try { sched.start({ ...loop, intervalMs: 0 }, () => {}); } catch (e) { manualErr = true; }
  check("intervalMs=0 的预置不能启动循环", manualErr);

  // 发送函数抛错：自动停掉并回调 onError
  const bad = createPreset({ name: "会断的", command: "0x22", values: {}, intervalMs: 100 });
  let errPreset = null;
  let errObj = null;
  sched.start(bad, () => { throw new Error("串口断开"); }, (p, e) => { errPreset = p; errObj = e; });
  await sleep(150);
  check("发送失败自动停止循环", !sched.isRunning(bad.id));
  check("发送失败回调拿到预置与错误", errPreset === bad && errObj && errObj.message === "串口断开");
  sched.stopAll();

  // 异步发送函数：上一轮没完成时跳过本轮，不堆积
  const slow = createPreset({ name: "慢发送", command: "0x22", values: {}, intervalMs: 100 });
  let slowCalls = 0;
  sched.start(slow, async () => { slowCalls++; await sleep(250); });
  await sleep(550);
  sched.stop(slow.id);
  check("慢发送不堆积（550ms 内最多 3 次）", slowCalls <= 3 && slowCalls >= 2);
  sched.stopAll();

  // ---------- 列表序列化 ----------
  const list = [good, status];
  const round = parsePresets(serializePresets(list));
  check("序列化再解析往返一致", round.skipped === 0 && round.presets.length === 2 && round.presets[0].name === "心跳轮询" && round.presets[1].values["温度"] === 25);
  const mixed = parsePresets(JSON.stringify([good, { name: "缺 id" }, { id: "x", name: "坏间隔", command: "0x22", values: {}, intervalMs: -5 }, null, "abc"]));
  check("坏条目被跳过并计数", mixed.presets.length === 1 && mixed.skipped === 4);
  let parseErr = false;
  try { parsePresets("{不是json"); } catch (e) { parseErr = true; }
  check("非 JSON 直接抛错", parseErr);
  let notArrayErr = false;
  try { parsePresets("{}"); } catch (e) { notArrayErr = true; }
  check("非数组直接抛错", notArrayErr);

  console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("测试异常：", e); process.exit(1); });
