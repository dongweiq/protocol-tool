"use strict";
// v0.17 趋势数据 CSV 导出测试：表头、采集顺序、原始数值字符串、空序列与无效输入。
const { trendToCsv } = require("../src/trend.js");

let pass = 0, fail = 0;
function check(name, cond) { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ " + name); } }

const series = { points: [30, 10, 20] };
const csv = trendToCsv(series);
check("无单位表头，序号从 1 起且保持采集顺序", csv === "序号,数值\n1,30\n2,10\n3,20\n");
check("有单位时表头带中文括号和单位", trendToCsv({ points: [36.5] }, { unit: "℃" }) === "序号,数值（℃）\n1,36.5\n");
check("空选项与空单位使用无单位表头", trendToCsv(series, {}) === csv && trendToCsv(series, { unit: "" }) === csv);
check("空序列只有表头加一个换行", trendToCsv({ points: [] }) === "序号,数值\n");
check("空序列仍保留指定单位", trendToCsv({ points: [] }, { unit: "%" }) === "序号,数值（%）\n");
check("小数与负数原样输出", trendToCsv({ points: [1.25, -2.5, -3] }) === "序号,数值\n1,1.25\n2,-2.5\n3,-3\n");
check("科学计数与零遵循 String(value)", trendToCsv({ points: [1e-7, 1e21, 0, -0] }) === "序号,数值\n1,1e-7\n2,1e+21\n3,0\n4,0\n");
check("只用 LF 换行且末尾只有一个换行", !csv.includes("\r") && csv.endsWith("\n") && !csv.endsWith("\n\n"));
check("series 为 null 时不抛错且只有表头", trendToCsv(null) === "序号,数值\n");
check("省略 series 时按空序列处理", trendToCsv() === "序号,数值\n");
check("points 缺失或不是数组时按空序列处理", [{}, { points: null }, { points: "123" }, { points: 3 }, { points: {} }].every(s => trendToCsv(s) === "序号,数值\n"));
check("无效序列仍保留指定单位", trendToCsv(null, { unit: "℃" }) === "序号,数值（℃）\n");
const frozen = Object.freeze({ points: Object.freeze([3, 1, 2]) });
check("导出不改动原序列", trendToCsv(frozen) === "序号,数值\n1,3\n2,1\n3,2\n" && JSON.stringify(frozen.points) === "[3,1,2]");

console.log(fail ? `\n结果：${fail} 失败，${pass} 通过` : `\n结果：${pass} 通过，0 失败`);
process.exit(fail ? 1 : 0);
