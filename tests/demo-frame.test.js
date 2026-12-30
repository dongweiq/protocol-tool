"use strict";
// v0.39 打开页面自动解析演示帧测试：预填 hex 解析、示例标注选项与标注状态转移。
const {
  DEMO_FRAME_LABEL, DEMO_FRAME_NOTICE,
  parseDemoFrameInput, demoFrameRenderOptions, autoDemoFrame, demoLabelVisibleAfter,
} = require("../src/demo-frame.js");
const { parseFrame } = require("../src/parser.js");
const robot = require("../examples/robot-status.json");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("  ✓ " + name); }
  else { failed++; console.log("  ✗ " + name); }
}

const PREFILLED = "AA 55 07 21 DC 05 6D 01 57 01 88 D2";

check("预填演示帧解析成 12 个字节",
  JSON.stringify(parseDemoFrameInput(PREFILLED)) ===
  JSON.stringify([0xAA, 0x55, 0x07, 0x21, 0xDC, 0x05, 0x6D, 0x01, 0x57, 0x01, 0x88, 0xD2]));
check("逗号分隔与小写也能解析",
  JSON.stringify(parseDemoFrameInput("aa,55, 07")) === JSON.stringify([0xAA, 0x55, 0x07]));
check("一位数 token 按单字节解析",
  JSON.stringify(parseDemoFrameInput("A 5 FF")) === JSON.stringify([0x0A, 0x05, 0xFF]));
check("首尾空白不影响解析",
  JSON.stringify(parseDemoFrameInput("  AA 55 \n")) === JSON.stringify([0xAA, 0x55]));
check("空输入返回 null 不自动解析",
  parseDemoFrameInput("") === null && parseDemoFrameInput("   ") === null);
check("非字符串返回 null",
  parseDemoFrameInput(null) === null && parseDemoFrameInput(undefined) === null
  && parseDemoFrameInput(123) === null);
check("非法 token 返回 null（不弹错）",
  parseDemoFrameInput("AA GG") === null && parseDemoFrameInput("AA 0x55") === null);
check("超过两位的 token 返回 null（不是单字节）",
  parseDemoFrameInput("AA 1FF") === null);

check("演示帧 render 选项标注示例且不录制不喂趋势",
  (() => {
    const o = demoFrameRenderOptions();
    return o.demo === true && o.record === false && o.trend === false
      && o.sourceLabel === DEMO_FRAME_LABEL;
  })());
check("每次取选项是新对象，改了不影响下一次",
  (() => {
    const o = demoFrameRenderOptions();
    o.trend = true;
    return demoFrameRenderOptions().trend === false;
  })());
check("autoDemoFrame 给出字节与选项",
  (() => {
    const d = autoDemoFrame(PREFILLED);
    return d && d.bytes.length === 12 && d.options.demo === true
      && d.options.record === false && d.options.trend === false;
  })());
check("autoDemoFrame 预填不可用时返回 null",
  autoDemoFrame("") === null && autoDemoFrame("不是 hex") === null);
check("演示帧用默认配置真能解析出字段且校验通过",
  (() => {
    const d = autoDemoFrame(PREFILLED);
    const r = parseFrame(robot, d.bytes);
    return r.checksumOk === true && r.fields.length > 0 && r.errors.length === 0;
  })());

check("标注文案说明是示例且改输入/手动解析后消失",
  DEMO_FRAME_NOTICE.includes("示例") && DEMO_FRAME_NOTICE.includes("自动解析")
  && DEMO_FRAME_NOTICE.includes("改输入") && DEMO_FRAME_NOTICE.includes("手动解析"));
check("演示帧渲染后标注显示",
  demoLabelVisibleAfter(false, "demo-render") === true);
check("改输入后标注消失",
  demoLabelVisibleAfter(true, "input") === false);
check("手动解析后标注消失",
  demoLabelVisibleAfter(true, "manual-parse") === false);
check("清空记录或其它帧进来标注消失",
  demoLabelVisibleAfter(true, "clear") === false
  && demoLabelVisibleAfter(true, "other-render") === false);
check("未知事件保持原状",
  demoLabelVisibleAfter(true, "whatever") === true
  && demoLabelVisibleAfter(false, undefined) === false);

console.log(failed ? `\n结果：${passed} 通过，${failed} 失败` : `\n结果：${passed} 通过，0 失败`);
process.exit(failed ? 1 : 0);
