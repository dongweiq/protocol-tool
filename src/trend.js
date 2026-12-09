"use strict";
// 数值字段趋势小图：选一个数值字段，把最近 N 帧的解析值画成折线，调传感器时不用再开另一个工具。
// 浏览器（build.py 打包进单文件）与 Node 测试共用同一份代码。
// 解析值是 parseFrame 算好的缩放后值（field.value），趋势模块只负责收数、留最近 N 个、算成 SVG 折线。

const NUMERIC_TYPES = ["int8", "int16", "int32", "uint8", "uint16", "uint32", "float32", "number"]; // number 是 ASCII 行协议（v1.1）的十进制字段
const DEFAULT_WINDOW = 60;

// 从配置里列出能画趋势的数值字段（枚举、状态位、原始字节不算数值）。
// 返回 [{command, commandName, name, unit, label}]，label 直接给网页下拉框用。
function listNumericFields(config) {
  const out = [];
  for (const [key, cmd] of Object.entries((config && config.commands) || {})) {
    for (const f of cmd.fields || []) {
      if (!NUMERIC_TYPES.includes(f.type)) continue;
      out.push({
        command: key,
        commandName: cmd.name || key,
        name: f.name,
        unit: f.unit || "",
        label: `${cmd.name || key} · ${f.name}${f.unit ? "（" + f.unit + "）" : ""}`,
      });
    }
  }
  return out;
}

// 新建一条趋势序列：只保留最近 maxPoints 个点。
function createTrend(maxPoints) {
  const n = Number.isInteger(maxPoints) && maxPoints > 0 ? maxPoints : DEFAULT_WINDOW;
  return { maxPoints: n, points: [] };
}

// 收一个解析值：非数值（NaN、Infinity、字符串、数组）跳过，不占位置。
function pushTrend(series, value) {
  if (!series || !Array.isArray(series.points)) throw new Error("趋势序列无效");
  if (typeof value !== "number" || !Number.isFinite(value)) return series;
  series.points.push(value);
  while (series.points.length > series.maxPoints) series.points.shift();
  return series;
}

function resetTrend(series) {
  if (series) series.points = [];
  return series;
}

// 当前值 / 最小 / 最大；空序列返回 null，网页据此显示“暂无数据”。
function trendStats(series) {
  const pts = (series && series.points) || [];
  if (!pts.length) return { count: 0, current: null, min: null, max: null };
  return {
    count: pts.length,
    current: pts[pts.length - 1],
    min: Math.min(...pts),
    max: Math.max(...pts),
  };
}

// 按采集顺序导出 CSV；序列不存时间戳，用 1 起的序号表示先后。
function trendToCsv(series, opts = {}) {
  const pts = series && Array.isArray(series.points) ? series.points : [];
  const header = opts.unit ? `序号,数值（${opts.unit}）` : "序号,数值";
  return [header, ...pts.map((value, i) => `${i + 1},${String(value)}`)].join("\n") + "\n";
}

// 把序列算成 SVG 折线：{path, points}，points 是 [[x, y], ...] 的像素坐标。
// 只有一个点时画不出线，返回空 path 但保留该点坐标，网页可以在那画个圆点；
// 全相等（一条水平线）时 y 取画布中间，避免除以零。
function trendSvgPath(series, width, height, pad) {
  const w = width || 600;
  const h = height || 120;
  const p = pad === undefined ? 8 : pad;
  const pts = (series && series.points) || [];
  if (!pts.length) return { path: "", points: [] };
  const stats = trendStats(series);
  const span = stats.max - stats.min;
  const px = i => (pts.length === 1 ? w / 2 : p + (i * (w - 2 * p)) / (pts.length - 1));
  const py = v => (span === 0 ? h / 2 : h - p - ((v - stats.min) * (h - 2 * p)) / span);
  const points = pts.map((v, i) => [Math.round(px(i) * 100) / 100, Math.round(py(v) * 100) / 100]);
  if (points.length < 2) return { path: "", points };
  const path = points.map(([x, y], i) => (i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`)).join(" ");
  return { path, points };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    NUMERIC_TYPES, DEFAULT_WINDOW,
    listNumericFields, createTrend, pushTrend, resetTrend, trendStats, trendToCsv, trendSvgPath,
  };
}
