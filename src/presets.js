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

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PRESET_META,
    buildPresets,
    loadPresets: () => buildPresets({
      "modbus-rtu": require("../examples/modbus-rtu-read-registers.json"),
      "ble-sensor": require("../examples/ble-sensor.json"),
      "gpgga": require("../examples/gpgga.json"),
      "kv-sensor": require("../examples/kv-sensor.json"),
    }),
  };
}
