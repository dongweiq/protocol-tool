"use strict";
// 数值字段趋势小图：选一个数值字段，把最近 N 帧的解析值画成折线，调传感器时不用再开另一个工具。
// 浏览器（build.py 打包进单文件）与 Node 测试共用同一份代码。
// 解析值是 parseFrame 算好的缩放后值（field.value），趋势模块只负责收数、留最近 N 个、算成 SVG 折线。

const NUMERIC_TYPES = ["int8", "int16", "int32", "uint8", "uint16", "uint32", "float32", "number"]; // number 是 ASCII 行协议（v1.1）的十进制字段
const DEFAULT_WINDOW = 60;

// 从配置里列出能画趋势的数值字段（枚举、状态位、原始字节不算数值）。
// 返回 [{command, commandName, name, unit, min, max, label}]，label 直接给网页下拉框用。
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
        ...trendFieldBounds(f),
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

// 当前值 / 最小 / 最大 / 平均；空序列返回 null，网页据此显示“暂无数据”。
// 平均只算有限数值（pushTrend 已挡掉非有限值，这里再防手工构造的坏序列）。
function trendStats(series) {
  const pts = ((series && series.points) || []).filter(Number.isFinite);
  if (!pts.length) return { count: 0, current: null, min: null, max: null, average: null };
  return {
    count: pts.length,
    current: pts[pts.length - 1],
    min: Math.min(...pts),
    max: Math.max(...pts),
    average: pts.reduce((sum, v) => sum + v, 0) / pts.length,
  };
}

// 平均值显示文案：最多保留 3 位小数并去掉末尾的零，整数不带小数点；非有限值返回空串。
function formatTrendAverage(value) {
  if (!Number.isFinite(value)) return "";
  return String(Number(value.toFixed(3)));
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
  return trendSvgPathWithScale(series, width, height, pad, trendStats(series));
}

// 只接受有限数字的物理值界限，不把字符串或缺失值转成数字。
function trendFieldBounds(field) {
  return {
    min: field && Number.isFinite(field.min) ? field.min : null,
    max: field && Number.isFinite(field.max) ? field.max : null,
  };
}

// 数据与有效界取并集；空序列无界返回 null，单界和相等双界保留零跨度。
function trendPlotScale(series, field) {
  const stats = trendStats(series);
  const bounds = trendFieldBounds(field);
  const values = [bounds.min, bounds.max];
  if (stats.count) values.push(stats.min, stats.max);
  const finite = values.filter(Number.isFinite);
  return finite.length ? { min: Math.min(...finite), max: Math.max(...finite) } : null;
}

// 折线与参考线共用同一纵坐标映射，零跨度时放在画布中间。
function trendValueY(value, scale, height, pad) {
  const h = height || 120;
  const p = pad === undefined ? 8 : pad;
  const span = scale.max - scale.min;
  return Math.round((span === 0 ? h / 2 : h - p - ((value - scale.min) * (h - 2 * p)) / span) * 100) / 100;
}

function trendReferenceLines(field, scale, height, pad) {
  if (!scale) return [];
  const bounds = trendFieldBounds(field);
  return ["min", "max"].filter(kind => bounds[kind] !== null).map(kind => ({
    kind, value: bounds[kind], y: trendValueY(bounds[kind], scale, height, pad),
  }));
}

// 平均线：当前窗口内所有点的平均值，纵坐标与折线/值域参考线共用同一刻度。
// 空序列或无刻度返回 null，网页据此不画；平均值必在数据最小–最大之间，不会跑出画布。
function trendAverageLine(series, scale, height, pad) {
  if (!scale) return null;
  const stats = trendStats(series);
  if (stats.average === null) return null;
  return { value: stats.average, y: trendValueY(stats.average, scale, height, pad) };
}

function trendSvgPathWithScale(series, width, height, pad, scale) {
  const w = width || 600;
  const p = pad === undefined ? 8 : pad;
  const pts = (series && series.points) || [];
  if (!pts.length) return { path: "", points: [] };
  const px = i => (pts.length === 1 ? w / 2 : p + (i * (w - 2 * p)) / (pts.length - 1));
  const points = pts.map((v, i) => [Math.round(px(i) * 100) / 100, trendValueY(v, scale, height, pad)]);
  if (points.length < 2) return { path: "", points };
  const path = points.map(([x, y], i) => (i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`)).join(" ");
  return { path, points };
}

function resolveCompareField(primaryKey, compareKey) {
  return typeof compareKey === "string" && compareKey.length > 0 && compareKey !== primaryKey ? compareKey : "";
}

// 超限判定与字段值域一致：物理值严格小于下限或严格大于上限才算超限，恰好等于界不算。
// 无有效界、数值非有限时返回 null，不抛错。
function trendOutOfRangeKind(value, field) {
  if (!Number.isFinite(value)) return null;
  const bounds = trendFieldBounds(field);
  if (bounds.min !== null && value < bounds.min) return "below-min";
  if (bounds.max !== null && value > bounds.max) return "above-max";
  return null;
}

// 把超限点与已绘坐标配对，页面据此在折线上标红点；坏坐标/坏数值跳过，不改动入参。
function trendOutOfRangePoints(series, coords, field) {
  const pts = (series && Array.isArray(series.points)) ? series.points : [];
  if (!Array.isArray(coords)) return [];
  const out = [];
  for (let i = 0; i < Math.min(pts.length, coords.length); i++) {
    const kind = trendOutOfRangeKind(pts[i], field);
    const coord = coords[i];
    if (!kind || !Array.isArray(coord) || !Number.isFinite(coord[0]) || !Number.isFinite(coord[1])) continue;
    out.push({ index: i, number: i + 1, value: pts[i], x: coord[0], y: coord[1], kind });
  }
  return out;
}

function trendComparePaths(primarySeries, compareSeries, width, height, pad, sharedScale, opts = {}) {
  const primaryStats = trendStats(primarySeries);
  const compareStats = compareSeries == null ? null : trendStats(compareSeries);
  const primaryScale = trendPlotScale(primarySeries, opts.primaryField);
  const compareScale = compareStats === null ? null : trendPlotScale(compareSeries, opts.compareField);
  const scales = [primaryScale, compareScale].filter(Boolean);
  const combinedScale = scales.length ? {
    min: Math.min(...scales.map(scale => scale.min)),
    max: Math.max(...scales.map(scale => scale.max)),
  } : null;
  const scale1 = sharedScale ? combinedScale : primaryScale;
  const scale2 = sharedScale ? combinedScale : compareScale;
  const primaryPath = trendSvgPathWithScale(primarySeries, width, height, pad, scale1);
  const comparePath = compareStats === null ? null
    : trendSvgPathWithScale(compareSeries, width, height, pad, scale2);
  return {
    primary: {
      ...primaryPath,
      stats: primaryStats,
      referenceLines: trendReferenceLines(opts.primaryField, scale1, height, pad),
      averageLine: trendAverageLine(primarySeries, scale1, height, pad),
      outOfRangePoints: trendOutOfRangePoints(primarySeries, primaryPath.points, opts.primaryField),
    },
    compare: compareStats === null ? null : {
      ...comparePath,
      stats: compareStats,
      referenceLines: trendReferenceLines(opts.compareField, scale2, height, pad),
      averageLine: trendAverageLine(compareSeries, scale2, height, pad),
      outOfRangePoints: trendOutOfRangePoints(compareSeries, comparePath.points, opts.compareField),
    },
  };
}

// 数据点读数：按横坐标找离指针最近的已绘点（双字段各自找，序列长度可以不同）。
// 坐标来自 trendComparePaths 的 points，与数值按下标一一对应；坏坐标/坏数值跳过，不抛错。
function nearestTrendPoint(series, coords, x) {
  if (!Number.isFinite(x) || !Array.isArray(coords)) return null;
  const pts = (series && Array.isArray(series.points)) ? series.points : [];
  let best = null;
  for (let i = 0; i < Math.min(pts.length, coords.length); i++) {
    const coord = coords[i];
    if (!Number.isFinite(pts[i]) || !Array.isArray(coord) ||
        !Number.isFinite(coord[0]) || !Number.isFinite(coord[1])) continue;
    const distance = Math.abs(coord[0] - x);
    // 距离相等时保留靠前的点，悬停在两点正中间时读数不跳。
    if (!best || distance < best.distance) {
      best = { index: i, number: i + 1, value: pts[i], x: coord[0], y: coord[1], distance };
    }
  }
  if (!best) return null;
  const { distance, ...point } = best;
  return point;
}

function trendReadoutAt(primarySeries, primaryCoords, compareSeries, compareCoords, x) {
  const primary = nearestTrendPoint(primarySeries, primaryCoords, x);
  const compare = compareSeries == null ? null : nearestTrendPoint(compareSeries, compareCoords, x);
  return primary || compare ? { primary, compare } : null;
}

// 读数文案：序号从 1 起（与趋势 CSV 的序号一致），带字段名与单位。
function trendReadoutText(readout, primaryField, compareField) {
  if (!readout) return "";
  const part = (point, field, fallback) => {
    if (!point) return "";
    const kind = trendOutOfRangeKind(point.value, field);
    const mark = kind === "above-max" ? "（高于上限）" : kind === "below-min" ? "（低于下限）" : "";
    return `${(field && (field.name || field.label)) || fallback} 第 ${point.number} 个点：${point.value}${(field && field.unit) || ""}${mark}`;
  };
  return [part(readout.primary, primaryField, "主字段"),
          part(readout.compare, compareField, "对比字段")].filter(Boolean).join("；");
}

function trendScaleNote(primaryField, compareField) {
  if (!compareField) return "";
  const primaryUnit = (primaryField && primaryField.unit) || "";
  const compareUnit = compareField.unit || "";
  return primaryUnit === compareUnit
    ? `两条线共用同一刻度，单位：${primaryUnit || "无单位"}。`
    : `两条线各自按自身最小–最大缩放，单位：${primaryUnit || "无单位"} / ${compareUnit || "无单位"}；只看变化是否同步，不直接比高低。`;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    NUMERIC_TYPES, DEFAULT_WINDOW,
    listNumericFields, createTrend, pushTrend, resetTrend, trendStats, trendToCsv, trendSvgPath,
    resolveCompareField, trendComparePaths, trendScaleNote,
    trendFieldBounds, trendPlotScale, trendReferenceLines,
    trendAverageLine, formatTrendAverage,
    trendOutOfRangeKind, trendOutOfRangePoints,
    nearestTrendPoint, trendReadoutAt, trendReadoutText,
  };
}
