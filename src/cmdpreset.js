"use strict";
// 命令预置与定时发送：常用命令存成按钮，一点就发，还能按间隔循环发送（看门狗/轮询场景）。
// 浏览器（build.py 打包进单文件）与 Node 测试共用同一份代码。
// 预置 = { id, name, command, values, intervalMs }：intervalMs 为 0 表示只手动发送，
// 大于 0 表示循环发送的间隔毫秒（最短 100ms，避免刷爆串口）。
// 拼帧复用 src/encoder.js 的 encodeFrame，由调用方传入（浏览器里是同脚本的全局函数，
// Node 测试里传 require 的），本模块不直接依赖它；定时器也可注入，方便测试用假时钟。

const MIN_INTERVAL_MS = 100;
const MAX_INTERVAL_MS = 3600000; // 1 小时，超过就没意义了
const CMDPRESET_NUMERIC_TYPES = ["int8", "int16", "int32", "uint8", "uint16", "uint32", "float32", "number"]; // number 是 ASCII 行协议（v1.1）的十进制字段

// 生成预置 id：p + 时间戳 + 随机后缀，同一毫秒内连点两次也不会撞。
function newPresetId() {
  return "p" + Date.now().toString(36) + Math.floor(Math.random() * 0xFFFF).toString(16).padStart(4, "0");
}

// 新建一条预置：补齐 id、默认 intervalMs 为 0（只手动），其余字段原样保留，校验交给 validatePreset。
function createPreset(input) {
  const p = input || {};
  return {
    id: typeof p.id === "string" && p.id ? p.id : newPresetId(),
    name: p.name,
    command: p.command,
    values: p.values === undefined ? {} : p.values,
    intervalMs: p.intervalMs === undefined ? 0 : p.intervalMs,
  };
}

// 校验一条预置是否能对当前配置用：返回错误字符串数组，空数组表示通过。
// 名称、命令、字段名、字段值类型、间隔都逐项检查，错误信息直接给网页显示。
function validatePreset(config, preset) {
  const errs = [];
  if (!preset || typeof preset !== "object") return ["预置不是对象"];
  if (typeof preset.name !== "string" || !preset.name.trim()) errs.push("预置名称不能为空");
  const commands = (config && config.commands) || {};
  const cmd = commands[preset.command];
  if (!cmd) { errs.push("未定义的命令 " + preset.command); return errs; }
  if (preset.values === null || typeof preset.values !== "object" || Array.isArray(preset.values)) {
    errs.push("字段值必须是对象");
  } else {
    const fields = cmd.fields || [];
    const known = new Set(fields.map(f => f.name));
    for (const key of Object.keys(preset.values)) {
      if (!known.has(key)) errs.push("命令 " + preset.command + " 没有字段 " + key);
    }
    for (const f of fields) {
      if (!(f.name in preset.values)) continue;
      const v = preset.values[f.name];
      if (CMDPRESET_NUMERIC_TYPES.includes(f.type)) {
        if (typeof v !== "number" || !Number.isFinite(v)) errs.push("字段 " + f.name + " 必须是数字");
      } else if (f.type === "string") {
        if (typeof v !== "string") errs.push("字段 " + f.name + " 必须是文本");
      } else if (f.type === "enum") {
        const labels = Object.values(f.choices || {});
        const keys = Object.keys(f.choices || {});
        if (!(labels.includes(v) || keys.includes(String(v)))) errs.push("字段 " + f.name + " 的枚举值不在可选范围");
      } else if (f.type === "bits") {
        const labels = Object.values(f.bits || {});
        if (!Array.isArray(v) || v.some(x => !labels.includes(x))) errs.push("字段 " + f.name + " 的状态位标签不在可选范围");
      } else if (f.type === "bytes") {
        if (!Array.isArray(v) || v.some(x => typeof x !== "number" || x < 0 || x > 255 || !Number.isInteger(x))) {
          errs.push("字段 " + f.name + " 必须是 0~255 的字节数组");
        } else if (v.length > (f.size || 0)) {
          errs.push("字段 " + f.name + " 的字节数超过定义长度 " + f.size);
        }
      }
    }
  }
  if (!Number.isInteger(preset.intervalMs) || preset.intervalMs < 0 || preset.intervalMs > MAX_INTERVAL_MS) {
    errs.push("发送间隔必须是 0~" + MAX_INTERVAL_MS + " 的整数毫秒");
  } else if (preset.intervalMs > 0 && preset.intervalMs < MIN_INTERVAL_MS) {
    errs.push("循环发送间隔最短 " + MIN_INTERVAL_MS + " 毫秒");
  }
  return errs;
}

// 用预置拼出一帧：先校验，非法直接抛错（错误信息就是 validatePreset 的第一条）。
function buildPresetFrame(config, preset, encodeFn) {
  const errs = validatePreset(config, preset);
  if (errs.length) throw new Error(errs[0]);
  if (typeof encodeFn !== "function") throw new Error("缺少拼帧函数");
  return encodeFn(config, preset.command, preset.values);
}

// 定时发送调度器：管一组正在循环的预置。
// timers 可注入 {setInterval, clearInterval}（测试用假时钟或默认全局定时器）。
// start 时立即发一次，之后每 intervalMs 发一次；上一轮还没发完时跳过本轮，避免堆积；
// 发送函数抛错或返回 rejected Promise 时自动停掉这条预置并回调 onError（比如设备断开了）。
function createScheduler(timers) {
  const t = timers || { setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
  const running = new Map(); // id -> { preset, timer, count, busy, sendFn, onError }

  function start(preset, sendFn, onError) {
    if (!preset || !preset.intervalMs || preset.intervalMs < MIN_INTERVAL_MS) {
      throw new Error("只能对间隔 ≥ " + MIN_INTERVAL_MS + " 毫秒的预置启动循环发送");
    }
    if (running.has(preset.id)) throw new Error("预置 " + (preset.name || preset.id) + " 已在循环发送");
    if (typeof sendFn !== "function") throw new Error("缺少发送函数");
    const entry = { preset, timer: null, count: 0, busy: false, sendFn, onError };
    const tick = () => {
      if (entry.busy) return;
      entry.busy = true;
      let r;
      try { r = sendFn(preset); } catch (e) { entry.busy = false; fail(e); return; }
      Promise.resolve(r).then(
        () => { entry.count++; entry.busy = false; },
        (e) => { entry.busy = false; fail(e); },
      );
      function fail(e) {
        stop(preset.id);
        if (typeof onError === "function") onError(preset, e);
      }
    };
    entry.timer = t.setInterval(tick, preset.intervalMs);
    running.set(preset.id, entry);
    tick(); // 立即发一次，不用等第一个间隔
    return entry;
  }

  function stop(presetId) {
    const entry = running.get(presetId);
    if (!entry) return false;
    t.clearInterval(entry.timer);
    running.delete(presetId);
    return true;
  }

  function stopAll() {
    for (const id of [...running.keys()]) stop(id);
  }

  function isRunning(presetId) { return running.has(presetId); }
  function runningIds() { return [...running.keys()]; }
  function sendCount(presetId) {
    const entry = running.get(presetId);
    return entry ? entry.count : 0;
  }

  return { start, stop, stopAll, isRunning, runningIds, sendCount };
}

// 预置列表序列化：localStorage 存取用同一份逻辑，浏览器与测试共用。
function serializePresets(list) {
  return JSON.stringify(Array.isArray(list) ? list : []);
}

// 解析存下来的预置列表：结构不对的条目跳过并计数，整体不是 JSON 数组时直接抛错。
function parsePresets(text) {
  const raw = JSON.parse(text);
  if (!Array.isArray(raw)) throw new Error("预置列表必须是 JSON 数组");
  const presets = [];
  let skipped = 0;
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) { skipped++; continue; }
    if (typeof item.id !== "string" || !item.id) { skipped++; continue; }
    if (typeof item.name !== "string" || !item.name.trim()) { skipped++; continue; }
    if (typeof item.command !== "string" || !item.command) { skipped++; continue; }
    if (item.values === null || typeof item.values !== "object" || Array.isArray(item.values)) { skipped++; continue; }
    if (!Number.isInteger(item.intervalMs) || item.intervalMs < 0) { skipped++; continue; }
    presets.push({
      id: item.id,
      name: item.name,
      command: item.command,
      values: item.values,
      intervalMs: item.intervalMs,
    });
  }
  return { presets, skipped };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    MIN_INTERVAL_MS, MAX_INTERVAL_MS,
    newPresetId, createPreset, validatePreset, buildPresetFrame,
    createScheduler, serializePresets, parsePresets,
  };
}
