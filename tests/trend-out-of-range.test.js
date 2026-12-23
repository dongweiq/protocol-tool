"use strict";
// v0.32 趋势图超限点标记测试：超限判定、红点坐标配对、双字段集成与读数标注。
const assert = require("assert");
const { createTrend, pushTrend, trendComparePaths, trendOutOfRangeKind,
        trendOutOfRangePoints, trendReadoutText } = require("../src/trend.js");

let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log("  ✓ " + name); }
  catch (e) { console.log("  ✗ " + name + "：" + e.message); process.exitCode = 1; }
}
function seriesOf(values) {
  const s = createTrend(60);
  for (const v of values) pushTrend(s, v);
  return s;
}
const field = { name: "温度", unit: "℃", min: 0, max: 40 };
const coords = [[8, 100], [200, 60], [400, 30], [592, 10]];

check("高于上限判 above-max", () => assert.strictEqual(trendOutOfRangeKind(41, field), "above-max"));
check("低于下限判 below-min", () => assert.strictEqual(trendOutOfRangeKind(-1, field), "below-min"));
check("恰好等于上限不算超限", () => assert.strictEqual(trendOutOfRangeKind(40, field), null));
check("恰好等于下限不算超限", () => assert.strictEqual(trendOutOfRangeKind(0, field), null));
check("界内不算超限", () => assert.strictEqual(trendOutOfRangeKind(20, field), null));
check("只有上限时低值不算", () =>
  assert.strictEqual(trendOutOfRangeKind(-99, { max: 10 }), null));
check("只有下限时高值不算", () =>
  assert.strictEqual(trendOutOfRangeKind(99, { min: 10 }), null));
check("无界字段永不超限", () => {
  assert.strictEqual(trendOutOfRangeKind(9999, { name: "x" }), null);
  assert.strictEqual(trendOutOfRangeKind(-9999, null), null);
});
check("非法界按无界处理", () => {
  assert.strictEqual(trendOutOfRangeKind(9999, { min: "0", max: NaN }), null);
  assert.strictEqual(trendOutOfRangeKind(9999, { max: Infinity }), null);
});
check("非有限数值不判超限", () => {
  for (const v of [NaN, Infinity, -Infinity, "41", null, undefined]) {
    assert.strictEqual(trendOutOfRangeKind(v, field), null);
  }
});
check("超限点带序号数值坐标与方向", () => {
  assert.deepStrictEqual(trendOutOfRangePoints(seriesOf([20, 41, -2, 40]), coords, field), [
    { index: 1, number: 2, value: 41, x: 200, y: 60, kind: "above-max" },
    { index: 2, number: 3, value: -2, x: 400, y: 30, kind: "below-min" },
  ]);
});
check("全部界内返回空数组", () =>
  assert.deepStrictEqual(trendOutOfRangePoints(seriesOf([0, 20, 40]), coords, field), []));
check("空序列返回空数组", () =>
  assert.deepStrictEqual(trendOutOfRangePoints(seriesOf([]), [], field), []));
check("无坐标返回空数组不抛错", () => {
  assert.deepStrictEqual(trendOutOfRangePoints(seriesOf([99]), null, field), []);
  assert.deepStrictEqual(trendOutOfRangePoints(null, coords, field), []);
});
check("坏坐标的超限点跳过、好的照常标", () => {
  const bad = [[NaN, 0], null, [400, 30]];
  const out = trendOutOfRangePoints(seriesOf([99, 99, 99]), bad, field);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].number, 3);
});
check("坐标比数值短时只标有坐标的点", () => {
  const out = trendOutOfRangePoints(seriesOf([99, 99]), [[8, 10]], field);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].index, 0);
});
check("不改动序列与坐标（深冻结）", () => {
  const s = Object.freeze({ maxPoints: 60, points: Object.freeze([99]) });
  const c = Object.freeze([Object.freeze([8, 10])]);
  assert.strictEqual(trendOutOfRangePoints(s, c, Object.freeze({ ...field })).length, 1);
});
check("trendComparePaths 主字段带超限点且坐标与折线一致", () => {
  const r = trendComparePaths(seriesOf([20, 50]), null, 600, 120, 8, false, { primaryField: field });
  assert.strictEqual(r.primary.outOfRangePoints.length, 1);
  assert.strictEqual(r.primary.outOfRangePoints[0].x, r.primary.points[1][0]);
  assert.strictEqual(r.primary.outOfRangePoints[0].y, r.primary.points[1][1]);
  assert.strictEqual(r.compare, null);
});
check("双字段各自按自己的界标超限", () => {
  const r = trendComparePaths(seriesOf([50]), seriesOf([-5]), 600, 120, 8, false,
    { primaryField: field, compareField: { name: "湿度", unit: "%", min: 0, max: 100 } });
  assert.strictEqual(r.primary.outOfRangePoints[0].kind, "above-max");
  assert.strictEqual(r.compare.outOfRangePoints[0].kind, "below-min");
});
check("共用刻度时超限判定不受刻度影响", () => {
  const r = trendComparePaths(seriesOf([41]), seriesOf([20]), 600, 120, 8, true,
    { primaryField: field, compareField: { name: "湿度", unit: "℃", min: 0, max: 40 } });
  assert.strictEqual(r.primary.outOfRangePoints.length, 1);
  assert.strictEqual(r.compare.outOfRangePoints.length, 0);
});
check("未传字段时超限点为空、折线照常", () => {
  const r = trendComparePaths(seriesOf([9999]), null, 600, 120, 8, false, {});
  assert.deepStrictEqual(r.primary.outOfRangePoints, []);
  assert.strictEqual(r.primary.points.length, 1);
});
check("单个超限点也标（画布中间）", () => {
  const r = trendComparePaths(seriesOf([99]), null, 600, 120, 8, false, { primaryField: field });
  assert.strictEqual(r.primary.outOfRangePoints[0].x, 300);
});
check("读数标注高于上限", () => {
  const text = trendReadoutText(
    { primary: { number: 2, value: 41 }, compare: null }, field, null);
  assert.strictEqual(text, "温度 第 2 个点：41℃（高于上限）");
});
check("读数标注低于下限", () => {
  const text = trendReadoutText(
    { primary: { number: 1, value: -2 }, compare: null }, field, null);
  assert.strictEqual(text, "温度 第 1 个点：-2℃（低于下限）");
});
check("读数界内不加标注", () => {
  const text = trendReadoutText(
    { primary: { number: 1, value: 40 }, compare: null }, field, null);
  assert.strictEqual(text, "温度 第 1 个点：40℃");
});
check("双字段读数各自标注", () => {
  const text = trendReadoutText(
    { primary: { number: 1, value: 41 }, compare: { number: 1, value: 50 } },
    field, { name: "湿度", unit: "%", min: 0, max: 100 });
  assert.strictEqual(text, "温度 第 1 个点：41℃（高于上限）；湿度 第 1 个点：50%");
});

console.log(`\n结果：${passed} 通过，${process.exitCode ? "有失败" : "0 失败"}`);
