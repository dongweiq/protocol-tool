"use strict";
// v0.8 数值字段趋势小图测试：数值字段枚举、最近 N 帧保留、统计、SVG 折线坐标。
const { listNumericFields, createTrend, pushTrend, resetTrend, trendStats, trendSvgPath } = require("../src/trend.js");
const { parseFrame } = require("../src/parser.js");
const CONFIG = require("../examples/robot-status.json");

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }

// ---- 数值字段枚举 ----
const fields = listNumericFields(CONFIG);
check("示例配置列出 4 个数值字段", fields.length === 4);
check("字段带命令、名称、单位和下拉标签",
  fields.some(f => f.command === "0x21" && f.name === "温度" && f.unit === "℃" && f.label.includes("状态上报")) &&
  fields.some(f => f.command === "0x22" && f.name === "亮度" && f.unit === "%"));
check("枚举与状态位不算数值字段", fields.every(f => f.name !== "灯开关" && f.name !== "状态位"));
check("空配置列出 0 个字段", listNumericFields({ commands: {} }).length === 0);
check("缺 commands 的配置也不报错", listNumericFields({}).length === 0);

// ---- 序列保留最近 N 帧 ----
const s = createTrend(3);
pushTrend(s, 1); pushTrend(s, 2); pushTrend(s, 3); pushTrend(s, 4);
check("超过窗口的旧点被丢掉，只留最近 3 个", JSON.stringify(s.points) === "[2,3,4]");
pushTrend(s, NaN); pushTrend(s, Infinity); pushTrend(s, "5"); pushTrend(s, [5]);
check("非数值不占位置", JSON.stringify(s.points) === "[2,3,4]");
const stats = trendStats(s);
check("统计：当前/最小/最大正确", stats.count === 3 && stats.current === 4 && stats.min === 2 && stats.max === 4);
resetTrend(s);
check("清空后统计为空", s.points.length === 0 && trendStats(s).current === null);
check("默认窗口 60 帧", createTrend().maxPoints === 60 && createTrend(0).maxPoints === 60);

// ---- SVG 折线坐标 ----
const flat = createTrend(10);
pushTrend(flat, 5); pushTrend(flat, 5); pushTrend(flat, 5);
const flatPath = trendSvgPath(flat, 600, 120);
check("全相等时折线是水平线（y 在画布中间）",
  flatPath.points.length === 3 && flatPath.points.every(([, y]) => y === 60) && flatPath.path.startsWith("M "));
const rise = createTrend(10);
pushTrend(rise, 0); pushTrend(rise, 10);
const risePath = trendSvgPath(rise, 600, 120);
check("上升序列：起点在左下、终点在右上",
  risePath.points[0][0] === 8 && risePath.points[0][1] === 112 &&
  risePath.points[1][0] === 592 && risePath.points[1][1] === 8);
check("path 是 M 开头、L 连接的折线", /^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/.test(risePath.path));
const one = createTrend(10);
pushTrend(one, 7);
const onePath = trendSvgPath(one, 600, 120);
check("只有一个点时无 path 但保留该点坐标", onePath.path === "" && onePath.points.length === 1 && onePath.points[0][0] === 300);
check("空序列 path 为空", trendSvgPath(createTrend(), 600, 120).path === "");

// ---- 端到端：解析出的缩放值能直接喂进趋势 ----
const frame = [0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05, 0x6D, 0x01, 0x57, 0x01, 0x88, 0xD2];
const r = parseFrame(CONFIG, frame);
const temp = r.fields.find(f => f.name === "温度");
const t = createTrend(60);
pushTrend(t, temp.value);
check("演示帧温度解析值 36.5℃ 进入趋势", temp.value === 36.5 && trendStats(t).current === 36.5);

console.log(fail ? `\n结果：${fail} 失败，${pass} 通过` : `\n结果：${pass} 通过，0 失败`);
process.exit(fail ? 1 : 0);
