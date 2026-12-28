"use strict";
// v0.37 趋势图平均线测试：平均值统计、平均线纵坐标、双字段共用/独立刻度、显示文案与坏输入。
const { createTrend, pushTrend, trendStats, trendAverageLine, formatTrendAverage, trendComparePaths } = require("../src/trend.js");

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }
function seriesOf(values, maxPoints) {
  const s = createTrend(maxPoints || 60);
  for (const v of values) pushTrend(s, v);
  return s;
}

// ---- 平均值统计 ----
check("空序列平均为 null", trendStats(createTrend()).average === null);
check("单点平均就是它本身", trendStats(seriesOf([7])).average === 7);
check("多点平均正确", trendStats(seriesOf([10, 20, 30])).average === 20);
check("负数与正数混合平均正确", trendStats(seriesOf([-10, 10, 20])).average === 20 / 3);
check("窗口滑动后只算窗口内点", trendStats(seriesOf([100, 10, 20], 2)).average === 15);
check("手工坏序列的非有限值不进平均", trendStats({ points: [10, NaN, Infinity, "5", 20] }).average === 15);
check("平均不影响原有统计", (() => { const st = trendStats(seriesOf([2, 4, 9])); return st.count === 3 && st.current === 9 && st.min === 2 && st.max === 9 && st.average === 5; })());

// ---- 平均线纵坐标 ----
check("空序列不画平均线", trendAverageLine(createTrend(), { min: 0, max: 10 }, 120, 8) === null);
check("无刻度不画平均线", trendAverageLine(seriesOf([1, 2]), null, 120, 8) === null);
const mid = trendAverageLine(seriesOf([0, 10]), { min: 0, max: 10 }, 120, 8);
check("平均在刻度正中时 y 在画布中间", mid.value === 5 && mid.y === 60);
const flat = trendAverageLine(seriesOf([5, 5, 5]), { min: 5, max: 5 }, 120, 8);
check("全相等（零跨度）平均线在画布中间", flat.value === 5 && flat.y === 60);
const withBounds = trendAverageLine(seriesOf([20, 40]), { min: 0, max: 100 }, 120, 8);
check("刻度含值域界时平均线按同一刻度定位", withBounds.value === 30 && withBounds.y === 80.8);

// ---- 双字段：trendComparePaths 两条线各带平均线 ----
const shared = trendComparePaths(seriesOf([0, 10]), seriesOf([10, 20]), 600, 120, 8, true, {});
check("共用刻度：主字段平均线按合并刻度定位", shared.primary.averageLine.value === 5 && shared.primary.averageLine.y === 86);
check("共用刻度：对比字段平均线按合并刻度定位", shared.compare.averageLine.value === 15 && shared.compare.averageLine.y === 34);
const independent = trendComparePaths(seriesOf([0, 10]), seriesOf([100, 200]), 600, 120, 8, false, {});
check("独立刻度：两条平均线各在自己画布中间", independent.primary.averageLine.y === 60 && independent.compare.averageLine.y === 60);
const single = trendComparePaths(seriesOf([3, 9]), null, 600, 120, 8, false, {});
check("不对比时主字段有平均线、对比为空", single.primary.averageLine.value === 6 && single.compare === null);
const emptyCompare = trendComparePaths(seriesOf([3, 9]), createTrend(), 600, 120, 8, false, {});
check("对比序列为空时其平均线为 null", emptyCompare.compare.averageLine === null && emptyCompare.primary.averageLine !== null);
const boundsScale = trendComparePaths(seriesOf([20, 40]), null, 600, 120, 8, false,
  { primaryField: { unit: "℃", min: 0, max: 100 } });
check("字段带值域界时平均线与参考线同刻度", boundsScale.primary.averageLine.y === 80.8 && boundsScale.primary.referenceLines.length === 2);

// ---- 显示文案 ----
check("整数平均不带小数点", formatTrendAverage(20) === "20");
check("小数平均保留有效位", formatTrendAverage(36.5) === "36.5");
check("长小数最多 3 位并去尾零", formatTrendAverage(20 / 3) === "6.667" && formatTrendAverage(1.20004) === "1.2");
check("非有限值文案为空串", formatTrendAverage(null) === "" && formatTrendAverage(NaN) === "" && formatTrendAverage(Infinity) === "");

// ---- 不改动入参 ----
const frozen = Object.freeze({ maxPoints: 60, points: Object.freeze([10, 20, 30]) });
check("深冻结序列算平均线不抛错且不改动", trendAverageLine(frozen, { min: 0, max: 40 }, 120, 8).value === 20 && frozen.points.length === 3);

console.log(fail ? `\n结果：${fail} 失败，${pass} 通过` : `\n结果：${pass} 通过，0 失败`);
process.exit(fail ? 1 : 0);
