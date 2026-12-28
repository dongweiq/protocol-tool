"use strict";
// v0.26 趋势值域参考线：有效界、绘图刻度、双线坐标与冻结入参。
const { listNumericFields, trendFieldBounds, trendPlotScale, trendReferenceLines, trendComparePaths, trendSvgPath } = require("../src/trend.js");

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const both = { min: 0, max: 100, unit: "℃" };
const empty = { points: [] };
function plot(points, field) {
  return trendComparePaths({ points }, null, 600, 120, 8, false, { primaryField: field }).primary;
}
function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

const config = freeze({ commands: { "0x21": { name: "状态", fields: [
  { name: "温度", type: "int16", unit: "℃", min: -40, max: 125 },
  { name: "无界", type: "number" },
  { name: "字符串", type: "float32", min: "0", max: "100" },
  { name: "非有限", type: "uint8", min: NaN, max: Infinity },
  { name: "负无穷", type: "int8", min: -Infinity, max: null },
  { name: "枚举", type: "enum", min: 0, max: 1 },
] } } });
const fields = listNumericFields(config);
check("字段列出有限物理值上下界且保留标签", fields[0].min === -40 && fields[0].max === 125 && fields[0].label === "状态 · 温度（℃）");
check("无界字段的 min/max 都是 null", fields[1].min === null && fields[1].max === null);
check("字符串界归 null", fields[2].min === null && fields[2].max === null);
check("NaN 和 Infinity 界归 null", fields[3].min === null && fields[3].max === null);
check("负 Infinity 和 null 界归 null", fields[4].min === null && fields[4].max === null);
check("仍只列出数值字段", fields.length === 5);
check("直接取双界保留有限数字", same(trendFieldBounds(both), { min: 0, max: 100 }));
check("直接取单界补 null", same(trendFieldBounds({ min: -5 }), { min: -5, max: null }) && same(trendFieldBounds({ max: 5 }), { min: null, max: 5 }));
check("缺省与 null 字段都无界", same(trendFieldBounds(), { min: null, max: null }) && same(trendFieldBounds(null), { min: null, max: null }));
check("直接取界拒绝非法类型与非有限值", ["0", NaN, Infinity, -Infinity, true, {}, []].every(value => same(trendFieldBounds({ min: value, max: value }), { min: null, max: null })));

check("数据与双界并集刻度", same(trendPlotScale({ points: [40, 60] }, both), { min: 0, max: 100 }));
check("数据超界时刻度扩到数据", same(trendPlotScale({ points: [-50, 150] }, both), { min: -50, max: 150 }));
check("空序列双界刻度仅用边界", same(trendPlotScale(empty, both), { min: 0, max: 100 }));
check("空序列单界刻度上下相等", same(trendPlotScale(empty, { min: -40 }), { min: -40, max: -40 }) && same(trendPlotScale(empty, { max: 125 }), { min: 125, max: 125 }));
check("空序列无界没有刻度", trendPlotScale(empty) === null && trendPlotScale(null, {}) === null);
check("相等双界保留零跨度刻度", same(trendPlotScale(empty, { min: 5, max: 5 }), { min: 5, max: 5 }));
const edges = [{ kind: "min", value: 0, y: 112 }, { kind: "max", value: 100, y: 8 }];
check("双界参考线具体坐标为 112 和 8", same(trendReferenceLines(both, { min: 0, max: 100 }, 120, 8), edges));
check("无界和无刻度不生成参考线", same(trendReferenceLines({}, { min: 0, max: 100 }), []) && same(trendReferenceLines(both, null), []));
check("自定义高度边距与两位小数映射", same(trendReferenceLines({ min: 1, max: 2 }, { min: 0, max: 3 }, 100, 10), [{ kind: "min", value: 1, y: 63.33 }, { kind: "max", value: 2, y: 36.67 }]));
check("省略高度边距使用现有默认值", same(trendReferenceLines(both, { min: 0, max: 100 }), edges));

const exact = plot([0, 100], both);
check("数据等于界时折线与参考线同一映射", same(exact.points, [[8, 112], [592, 8]]) && same(exact.referenceLines, edges));
const narrow = plot([40, 60], both);
check("窄数据不撑满绘图区", same(narrow.points, [[8, 70.4], [592, 49.6]]));
check("窄数据的界线在图边", same(narrow.referenceLines, edges));
check("刻度扩展不改变序列统计", same(narrow.stats, { count: 2, current: 60, min: 40, max: 60, average: 50 }));
const wide = plot([-50, 150], both);
check("超界数据撑满绘图区", same(wide.points, [[8, 112], [592, 8]]));
check("超界时上下界线在图内具体位置", same(wide.referenceLines, [{ kind: "min", value: 0, y: 86 }, { kind: "max", value: 100, y: 34 }]));
check("只有下界时只出下限线并参与刻度", same(plot([40, 60], { min: 0 }).referenceLines, [{ kind: "min", value: 0, y: 112 }]) && same(plot([40, 60], { min: 0 }).points, [[8, 42.67], [592, 8]]));
check("只有上界时只出上限线并参与刻度", same(plot([40, 60], { max: 100 }).referenceLines, [{ kind: "max", value: 100, y: 8 }]) && same(plot([40, 60], { max: 100 }).points, [[8, 112], [592, 77.33]]));
const emptyBoth = plot([], both);
check("空序列双界仍出两条参考线", same(emptyBoth.referenceLines, edges));
check("空序列有界时 path 与 points 仍为空", emptyBoth.path === "" && same(emptyBoth.points, []));
check("空序列单下界在中间", same(plot([], { min: -40 }).referenceLines, [{ kind: "min", value: -40, y: 60 }]));
check("空序列单上界在中间", same(plot([], { max: 125 }).referenceLines, [{ kind: "max", value: 125, y: 60 }]));
const equalLines = [{ kind: "min", value: 5, y: 60 }, { kind: "max", value: 5, y: 60 }];
check("空序列相等双界画两条重合的中线", same(plot([], { min: 5, max: 5 }).referenceLines, equalLines));
check("数据与双界全相等时也在中间", same(plot([5, 5], { min: 5, max: 5 }).referenceLines, equalLines) && plot([5, 5], { min: 5, max: 5 }).path === "M 8 60 L 592 60");
check("相等双界但数据不同仍按并集定位", same(plot([0, 10], { min: 5, max: 5 }).referenceLines, equalLines));
for (const field of [undefined, null, {}, { min: "0", max: Infinity }]) {
  const result = plot([40, 60], field);
  const original = trendSvgPath({ points: [40, 60] }, 600, 120, 8);
  check("无有效字段界时保持原坐标路径：" + String(field), same(result.referenceLines, []) && result.path === original.path && same(result.points, original.points));
}
check("没传 opts 时两线参考线都为空", [trendComparePaths({ points: [0, 100] }, { points: [1, 2] }).primary, trendComparePaths({ points: [0, 100] }, { points: [1, 2] }).compare].every(result => same(result.referenceLines, [])));
check("空序列无界保持空路径与参考线", plot([], null).path === "" && same(plot([], null).points, []) && same(plot([], null).referenceLines, []));

const primary = freeze({ points: [0, 10] });
const compare = freeze({ points: [0, 20] });
const opts = freeze({ primaryField: { min: 0, max: 100 }, compareField: { min: -100, max: 20 } });
const before = JSON.stringify([primary, compare, opts, config]);
const independent = trendComparePaths(primary, compare, 600, 120, 8, false, opts);
check("独立刻度主线使用自己的界", same(independent.primary.points, [[8, 112], [592, 101.6]]) && same(independent.primary.referenceLines, edges));
check("独立刻度对比线使用自己的界", same(independent.compare.points, [[8, 25.33], [592, 8]]) && same(independent.compare.referenceLines, [{ kind: "min", value: -100, y: 112 }, { kind: "max", value: 20, y: 8 }]));
const shared = trendComparePaths(primary, compare, 600, 120, 8, true, opts);
check("共用刻度合并两字段界定位主线", same(shared.primary.points, [[8, 60], [592, 54.8]]) && same(shared.primary.referenceLines, [{ kind: "min", value: 0, y: 60 }, { kind: "max", value: 100, y: 8 }]));
check("共用刻度合并两字段界定位对比线", same(shared.compare.points, [[8, 60], [592, 49.6]]) && same(shared.compare.referenceLines, [{ kind: "min", value: -100, y: 112 }, { kind: "max", value: 20, y: 49.6 }]));
const largeBound = trendComparePaths(primary, compare, 600, 120, 8, true, { primaryField: { max: 1000 } });
check("一条线数据小但界大时压低另一条线", same(largeBound.compare.points, [[8, 112], [592, 109.92]]) && same(largeBound.primary.referenceLines, [{ kind: "max", value: 1000, y: 8 }]));
const emptyShared = trendComparePaths(empty, compare, 600, 120, 8, true, { primaryField: { min: -100, max: 100 } });
check("空主线的界也参与共用刻度", emptyShared.primary.path === "" && same(emptyShared.compare.points, [[8, 60], [592, 49.6]]) && emptyShared.primary.referenceLines.length === 2);
const emptyCompare = trendComparePaths(primary, empty, 600, 120, 8, true, { compareField: both });
check("空对比序列有界仍绘制并参与刻度", emptyCompare.compare.path === "" && same(emptyCompare.compare.points, []) && same(emptyCompare.compare.referenceLines, edges) && same(emptyCompare.primary.points, [[8, 112], [592, 101.6]]));
check("双空序列共用刻度合并两字段单界", same(trendComparePaths(empty, empty, 600, 120, 8, true, { primaryField: { min: 0 }, compareField: { max: 100 } }).compare.referenceLines, [{ kind: "max", value: 100, y: 8 }]));
check("未启用对比时不把对比字段的界纳入刻度", same(trendComparePaths(primary, null, 600, 120, 8, true, { compareField: { max: 1000 } }).primary.points, [[8, 112], [592, 8]]));
check("冻结字段可直接算刻度与参考线", same(trendReferenceLines(opts.primaryField, trendPlotScale(primary, opts.primaryField), 120, 8), edges));
check("所有纯函数不改动深冻结入参", before === JSON.stringify([primary, compare, opts, config]));

console.log(fail ? `\n结果：${fail} 失败，${pass} 通过` : `\n结果：${pass} 通过，0 失败`);
process.exit(fail ? 1 : 0);
