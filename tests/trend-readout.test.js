"use strict";
// v0.29 趋势图数据点读数测试：最近点查找、双字段读数与文案。
const assert = require("assert");
const { createTrend, pushTrend, trendComparePaths, nearestTrendPoint, trendReadoutAt, trendReadoutText } = require("../src/trend.js");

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
const coords = [[8, 100], [300, 60], [592, 20]];

check("指针正落在点上读到该点", () => {
  assert.deepStrictEqual(nearestTrendPoint(seriesOf([10, 20, 30]), coords, 300),
    { index: 1, number: 2, value: 20, x: 300, y: 60 });
});
check("指针偏左读到最近的左点", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([10, 20, 30]), coords, 100).value, 10);
});
check("指针偏右读到最近的右点", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([10, 20, 30]), coords, 500).value, 30);
});
check("指针在图外左侧钳到第一个点", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([10, 20, 30]), coords, -50).number, 1);
});
check("指针在图外右侧钳到最后一个点", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([10, 20, 30]), coords, 9999).number, 3);
});
check("两点正中间取靠前的点", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([10, 20]), [[0, 0], [100, 0]], 50).value, 10);
});
check("只有一个点时任意位置都读它", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([7]), [[300, 60]], 0).value, 7);
});
check("空序列返回 null", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([]), [], 100), null);
});
check("无坐标返回 null", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([1]), null, 100), null);
});
check("横坐标非有限数返回 null", () => {
  for (const x of [NaN, Infinity, "100", undefined]) {
    assert.strictEqual(nearestTrendPoint(seriesOf([1]), coords, x), null);
  }
});
check("坏坐标跳过、好坐标照常读", () => {
  const bad = [[NaN, 0], null, [592, 20]];
  assert.strictEqual(nearestTrendPoint(seriesOf([10, 20, 30]), bad, 0).value, 30);
});
check("坐标比数值短时只看有坐标的点", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([10, 20, 30]), [[8, 0]], 592).value, 10);
});
check("数值比坐标短时不越界", () => {
  assert.strictEqual(nearestTrendPoint(seriesOf([10]), coords, 592).value, 10);
});
check("不改动序列与坐标（深冻结）", () => {
  const s = Object.freeze({ maxPoints: 60, points: Object.freeze([10, 20]) });
  const c = Object.freeze([Object.freeze([0, 0]), Object.freeze([100, 0])]);
  assert.strictEqual(nearestTrendPoint(s, c, 90).value, 20);
});
check("双字段同时读出两条线的最近点", () => {
  const r = trendReadoutAt(seriesOf([10, 20, 30]), coords, seriesOf([1, 2]), [[8, 90], [592, 30]], 580);
  assert.strictEqual(r.primary.value, 30);
  assert.strictEqual(r.compare.value, 2);
  assert.strictEqual(r.compare.number, 2);
});
check("双字段序列长度不同各自找最近点", () => {
  const r = trendReadoutAt(seriesOf([10, 20, 30]), coords, seriesOf([1]), [[300, 60]], 8);
  assert.strictEqual(r.primary.number, 1);
  assert.strictEqual(r.compare.number, 1);
});
check("未启用对比时 compare 为 null", () => {
  const r = trendReadoutAt(seriesOf([10]), [[300, 60]], null, null, 300);
  assert.strictEqual(r.compare, null);
  assert.strictEqual(r.primary.value, 10);
});
check("主字段空、对比有数据时仍有读数", () => {
  const r = trendReadoutAt(seriesOf([]), [], seriesOf([5]), [[300, 60]], 300);
  assert.strictEqual(r.primary, null);
  assert.strictEqual(r.compare.value, 5);
});
check("两条线都空时返回 null", () => {
  assert.strictEqual(trendReadoutAt(seriesOf([]), [], seriesOf([]), [], 300), null);
});
check("与 trendComparePaths 的坐标配套", () => {
  const paths = trendComparePaths(seriesOf([10, 20, 30]), seriesOf([100, 200]), 600, 120, 8, false, {});
  const r = trendReadoutAt(seriesOf([10, 20, 30]), paths.primary.points,
    seriesOf([100, 200]), paths.compare.points, 592);
  assert.strictEqual(r.primary.value, 30);
  assert.strictEqual(r.compare.value, 200);
});
check("文案含字段名、序号、数值与单位", () => {
  const r = trendReadoutAt(seriesOf([10, 36.5]), [[8, 0], [592, 0]], null, null, 592);
  assert.strictEqual(trendReadoutText(r, { name: "温度", unit: "℃" }, null), "温度 第 2 个点：36.5℃");
});
check("双字段文案两段都显示", () => {
  const r = { primary: { number: 3, value: 30 }, compare: { number: 2, value: 55 } };
  assert.strictEqual(
    trendReadoutText(r, { name: "温度", unit: "℃" }, { name: "湿度", unit: "%" }),
    "温度 第 3 个点：30℃；湿度 第 2 个点：55%");
});
check("无单位字段文案不带单位", () => {
  const r = { primary: { number: 1, value: 42 }, compare: null };
  assert.strictEqual(trendReadoutText(r, { name: "计数", unit: "" }, null), "计数 第 1 个点：42");
});
check("字段缺失时用默认名", () => {
  const r = { primary: { number: 1, value: 1 }, compare: { number: 1, value: 2 } };
  assert.strictEqual(trendReadoutText(r, null, null), "主字段 第 1 个点：1；对比字段 第 1 个点：2");
});
check("读数为空时文案为空", () => {
  assert.strictEqual(trendReadoutText(null, { name: "温度" }, null), "");
});
check("负数与小数原样显示", () => {
  const r = { primary: { number: 4, value: -3.25 }, compare: null };
  assert.strictEqual(trendReadoutText(r, { name: "温度", unit: "℃" }, null), "温度 第 4 个点：-3.25℃");
});

console.log(`\n结果：${passed} 通过，${process.exitCode ? "有失败" : "0 失败"}`);
