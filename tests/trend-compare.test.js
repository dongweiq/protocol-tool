"use strict";
const { resolveCompareField, trendComparePaths, trendScaleNote, trendSvgPath } = require("../src/trend.js");

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }

check("不同字段保留对比选择", resolveCompareField("0x21|温度", "0x22|亮度") === "0x22|亮度");
check("同字段清除对比选择", resolveCompareField("温度", "温度") === "");
check("空字符串不对比", resolveCompareField("温度", "") === "");
check("null 和 undefined 不对比", resolveCompareField("温度", null) === "" && resolveCompareField("温度") === "");
check("非字符串不对比", [0, 1, true, [], {}, new String("亮度")].every(key => resolveCompareField("温度", key) === ""));

const primary = Object.freeze({ maxPoints: 60, points: Object.freeze([0, 1000]) });
const compare = Object.freeze({ maxPoints: 60, points: Object.freeze([0, 10]) });
const before = JSON.stringify([primary, compare]);
const independent = trendComparePaths(primary, compare, 600, 120, 8, false);
check("独立刻度主线撑满高度", JSON.stringify(independent.primary.points) === "[[8,112],[592,8]]");
check("独立刻度小量级对比线也撑满高度", JSON.stringify(independent.compare.points) === "[[8,112],[592,8]]");
check("省略 sharedScale 默认独立刻度", JSON.stringify(trendComparePaths(primary, compare, 600, 120, 8)) === JSON.stringify(independent));
check("两线都有 SVG 折线路径", independent.primary.path === "M 8 112 L 592 8" && independent.compare.path === "M 8 112 L 592 8");
const shared = trendComparePaths(primary, compare, 600, 120, 8, true);
check("共用刻度主线坐标正确", JSON.stringify(shared.primary.points) === "[[8,112],[592,8]]");
check("共用刻度小量级线压低到 y=110.96", JSON.stringify(shared.compare.points) === "[[8,112],[592,110.96]]");
const merged = trendComparePaths({ points: [100, 200] }, { points: [-100, 300] }, 100, 100, 10, true);
check("共用刻度同时使用两序列的最小和最大值", JSON.stringify(merged.primary.points) === "[[10,50],[90,30]]" && JSON.stringify(merged.compare.points) === "[[10,90],[90,10]]");
check("主线统计保持自身数值", JSON.stringify(shared.primary.stats) === '{"count":2,"current":1000,"min":0,"max":1000,"average":500}');
check("对比统计保持自身数值", JSON.stringify(shared.compare.stats) === '{"count":2,"current":10,"min":0,"max":10,"average":5}');
const noCompare = trendComparePaths(primary, null, 600, 120, 8, true);
check("compare 为 null 返回 null", noCompare.compare === null);
check("compare 为 undefined 返回 null", trendComparePaths(primary).compare === null);
check("无对比时与原 trendSvgPath 坐标路径一致", noCompare.primary.path === trendSvgPath(primary, 600, 120, 8).path && JSON.stringify(noCompare.primary.points) === JSON.stringify(trendSvgPath(primary, 600, 120, 8).points));
const single = trendComparePaths({ points: [7] }, { points: [3] }, 600, 120, 8);
check("单点无 path 且保留中心坐标", single.primary.path === "" && single.compare.path === "" && JSON.stringify(single.primary.points) === "[[300,60]]" && JSON.stringify(single.compare.points) === "[[300,60]]");
const sharedSingle = trendComparePaths({ points: [0] }, { points: [10] }, 600, 120, 8, true);
check("共用刻度单点保留各自高度", sharedSingle.primary.path === "" && sharedSingle.compare.path === "" && JSON.stringify(sharedSingle.primary.points) === "[[300,112]]" && JSON.stringify(sharedSingle.compare.points) === "[[300,8]]");
const empty = trendComparePaths({ points: [] }, { points: [] }, 600, 120, 8, true);
check("两条空序列路径和坐标都为空", empty.primary.path === "" && empty.compare.path === "" && empty.primary.points.length === 0 && empty.compare.points.length === 0);
check("空序列统计正确", [empty.primary, empty.compare].every(result => JSON.stringify(result.stats) === '{"count":0,"current":null,"min":null,"max":null,"average":null}'));
check("主线空时共用刻度仍正确绘制对比线", JSON.stringify(trendComparePaths({ points: [] }, compare, 600, 120, 8, true).compare.points) === "[[8,112],[592,8]]");
check("对比空时共用刻度仍正确绘制主线", JSON.stringify(trendComparePaths(primary, { points: [] }, 600, 120, 8, true).primary.points) === "[[8,112],[592,8]]");
const flat = trendComparePaths({ points: [5, 5] }, { points: [10, 10] }, 600, 120, 8);
check("独立刻度全相等两线都在中间", flat.primary.path === "M 8 60 L 592 60" && flat.compare.path === "M 8 60 L 592 60");
const sharedFlat = trendComparePaths({ points: [5, 5] }, { points: [5, 5] }, 600, 120, 8, true);
check("共用刻度全相等两线都在中间", sharedFlat.primary.path === "M 8 60 L 592 60" && sharedFlat.compare.path === "M 8 60 L 592 60");
check("省略尺寸和边距沿用原默认值", JSON.stringify(trendComparePaths(primary, compare).primary.points) === "[[8,112],[592,8]]");
check("无对比不显示刻度说明", trendScaleNote({ unit: "℃" }, null) === "" && trendScaleNote({ unit: "℃" }) === "");
check("同单位说明共用刻度和单位", trendScaleNote({ unit: "℃" }, { unit: "℃" }) === "两条线共用同一刻度，单位：℃。");
check("都无单位仍共用刻度", trendScaleNote({}, { unit: "" }) === "两条线共用同一刻度，单位：无单位。");
check("异单位说明独立缩放、单位和比较限制", trendScaleNote({ unit: "℃" }, { unit: "%" }) === "两条线各自按自身最小–最大缩放，单位：℃ / %；只看变化是否同步，不直接比高低。");
check("异单位中的空单位显示无单位", trendScaleNote({}, { unit: "%" }).includes("无单位 / %") && trendScaleNote({ unit: "℃" }, {}).includes("℃ / 无单位"));
check("计算路径和统计不改动原序列", JSON.stringify([primary, compare]) === before);

console.log(fail ? `\n结果：${fail} 失败，${pass} 通过` : `\n结果：${pass} 通过，0 失败`);
process.exit(fail ? 1 : 0);
