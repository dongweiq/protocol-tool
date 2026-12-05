"use strict";
// 内置真实协议示例库：一键载入的预置配置，照着真实协议写，不是凭空编的演示。
// - Modbus RTU：标准读保持寄存器（功能码 0x03）响应帧，站地址 1。
//   注意：Modbus 没有帧头、字节数字段只计数据区字节数，与 v1 长度字段
//   （命令字段起到校验前的字节数）语义不同，所以这个配置没有 lengthField；
//   站地址 1 写在帧头位置，换站地址改帧头即可。
// - BLE 温湿度传感器：常见串口透传类传感器的自定义帧，AA 55 帧头 + 0x31 上报。
// 配置本体存在 examples/*.json（与机器人示例同一位置），这里只放元数据与示例帧数值；
// Node 下 loadPresets() 直接读 JSON，浏览器里由 build.py 把同一份 JSON 注入为 PRESET_CONFIGS。

const PRESET_META = [
  {
    id: "modbus-rtu",
    file: "modbus-rtu-read-registers.json",
    name: "Modbus RTU 读保持寄存器（0x03 响应）",
    desc: "标准 Modbus RTU 响应帧：站地址 1，两个寄存器分别是温度 23.5℃、湿度 53.3%RH。无长度字段（字节数只计数据区），站地址写在帧头，换站地址改帧头即可。",
    demoCmd: "0x03",
    demoValues: { "字节数": 4, "温度": 23.5, "湿度": 53.3 },
  },
  {
    id: "ble-sensor",
    file: "ble-sensor.json",
    name: "BLE 温湿度传感器（串口透传）",
    desc: "常见 BLE 串口透传温湿度传感器：AA 55 帧头，命令 0x31 上报温度 23.45℃、湿度 56.78%、电量 87%、状态位充电。",
    demoCmd: "0x31",
    demoValues: { "温度": 23.45, "湿度": 56.78, "电量": 87, "状态位": ["充电"] },
  },
  {
    id: "gpgga",
    file: "gpgga.json",
    name: "GPS NMEA $GPGGA 定位语句",
    desc: "标准 NMEA 0183 定位语句：逗号分隔、$ 开头、行尾 *47 是异或校验。UTC 时间、经纬度、定位质量、卫星数、海拔都能直接解析，空字段（如没定位）记为 null 不报错。",
    demoCmd: "GPGGA",
    demoValues: { "UTC 时间": "123519", "纬度": 4807.038, "纬度半球": "N", "经度": 1131, "经度半球": "E", "定位质量": "GPS 定位", "卫星数": 8, "水平精度": 0.9, "海拔": 545.4, "海拔单位": "M", "大地水准面差距": 46.9, "水准面单位": "M", "差分数据龄期": "", "差分站 ID": "" },
  },
  {
    id: "kv-sensor",
    file: "kv-sensor.json",
    name: "温湿度传感器（key=value 行）",
    desc: "简单的 key=value 文本行：TYPE=STATUS 标识命令，TEMP / HUM / BAT 是字段；TYPE=ALARM 是一条告警命令。很多透传模块和调试串口输出都是这种格式。",
    demoCmd: "STATUS",
    demoValues: { "温度": 23.5, "湿度": 53.3, "电量": 87 },
  },
];

function buildPresets(configsById) {
  return PRESET_META.map(m => ({ ...m, config: configsById[m.id] })).filter(p => p.config);
}

// ---------- 示例库扩展（v0.12）：把配置导出为示例 JSON / 从文件导入新预置 ----------
// 导出的文件就是一份普通配置 JSON（与 examples/*.json 同格式），可以发给同事、
// 存进协议库，也可以再从第 10 块导回成预置；导入时先校验，坏配置不入库。
// validateConfig 来自 src/validate.js：Node 下 require，浏览器里 build.py 把它拼进
// 同一个 <script>，顶层函数直接可用（与 codegen.js / framing.js 同一套写法）。
function getValidateConfig() {
  if (typeof require === "function") return require("./validate.js").validateConfig;
  return validateConfig;
}

function presetIdFromName(name) {
  const slug = String(name || "").trim().toLowerCase().replace(/[^\w\u4e00-\u9fa5-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return "user-" + (slug || "preset");
}

// 导出：校验通过的配置序列化为带缩进的 JSON 文本（末尾换行），校验不通过直接抛错。
function serializePresetConfig(config) {
  const errs = getValidateConfig()(config);
  if (errs.length) throw new Error("配置校验不通过：" + errs.join("；"));
  return JSON.stringify(config, null, 2) + "\n";
}

// 导入：解析一段 JSON 文本，合法且校验通过才生成预置；否则返回 ok:false 与原因。
// 导入的预置没有示例命令与示例值（文件里只有配置），载入时只换配置、不自动拼示例帧。
// name 为空时用配置自带的 name，再没有就用“未命名导入配置”。
function parseImportedPreset(text, name) {
  let cfg;
  try { cfg = JSON.parse(text); } catch (e) { return { ok: false, error: "不是合法的 JSON：" + e.message }; }
  const errs = getValidateConfig()(cfg);
  if (errs.length) return { ok: false, error: "配置校验不通过：" + errs.join("；") };
  const presetName = String(name || "").trim() || cfg.name || "未命名导入配置";
  return {
    ok: true,
    preset: {
      id: presetIdFromName(presetName),
      name: presetName,
      desc: "从文件导入的配置（" + (cfg.name || presetName) + "）；载入后只换配置，不自动生成示例帧。",
      demoCmd: null,
      demoValues: null,
      config: cfg,
    },
  };
}

function presetHasDemo(p) { return !!(p && p.demoCmd && p.demoValues); }

// 合并显示：内置预置在前、用户导入的在后；同 id 时用户导入的替换内置的（位置不变）。
function combinePresets(builtin, user) {
  const map = new Map();
  for (const p of (builtin || [])) if (p && p.id) map.set(p.id, p);
  for (const p of (user || [])) if (p && p.id) map.set(p.id, p);
  return [...map.values()];
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PRESET_META,
    buildPresets,
    presetIdFromName,
    serializePresetConfig,
    parseImportedPreset,
    presetHasDemo,
    combinePresets,
    loadPresets: () => buildPresets({
      "modbus-rtu": require("../examples/modbus-rtu-read-registers.json"),
      "ble-sensor": require("../examples/ble-sensor.json"),
      "gpgga": require("../examples/gpgga.json"),
      "kv-sensor": require("../examples/kv-sensor.json"),
    }),
  };
}
