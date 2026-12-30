"use strict";
// 打开页面自动解析演示帧（v0.39）：第 2 块预填的演示帧在页面打开时就解析到
// 第 3 块并标注为示例，陌生人第一眼能看到解析效果，不会误以为没硬件就用不了。
// 纯函数，浏览器与 Node 共用；演示帧不计入录制、不喂趋势图，
// 用户改输入或手动解析后示例标注消失。

const DEMO_FRAME_LABEL = "示例演示帧";
const DEMO_FRAME_NOTICE = "示例：下面是打开页面时自动解析的演示帧（第 2 块预填内容），还没连接设备；改输入或手动解析后此标注消失。";

// 解析第 2 块预填的 hex 文本（空格/逗号分隔的字节，与手动解析写法一致）。
// 空输入、非字符串或任一 token 不是 1-2 位十六进制时返回 null，页面就不自动解析，
// 免得预填内容被改坏时打开页面先弹一个错误。
function parseDemoFrameInput(text) {
  if (typeof text !== "string") return null;
  const parts = text.trim().split(/[\s,]+/).filter(Boolean);
  if (!parts.length) return null;
  const bytes = [];
  for (const part of parts) {
    if (!/^[0-9a-fA-F]{1,2}$/.test(part)) return null;
    bytes.push(parseInt(part, 16));
  }
  return bytes;
}

// 演示帧的 render 选项：标注示例来源，且不录制、不喂趋势图。
function demoFrameRenderOptions() {
  return { demo: true, record: false, trend: false, sourceLabel: DEMO_FRAME_LABEL };
}

// 页面打开时要自动解析的那一帧：{ bytes, options }；预填内容不可用时返回 null。
function autoDemoFrame(inputText) {
  const bytes = parseDemoFrameInput(inputText);
  if (!bytes) return null;
  return { bytes, options: demoFrameRenderOptions() };
}

// 示例标注的状态转移：只有演示帧本身渲染时显示；
// 改输入、手动解析、清空记录或任何其它帧进来（模拟/串口/回放/单帧查看）都收起，
// 免得真实数据上方还挂着「示例」标注。未知事件保持原状。
function demoLabelVisibleAfter(currentVisible, event) {
  if (event === "demo-render") return true;
  if (event === "input" || event === "manual-parse" || event === "clear" || event === "other-render") return false;
  return !!currentVisible;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    DEMO_FRAME_LABEL,
    DEMO_FRAME_NOTICE,
    parseDemoFrameInput,
    demoFrameRenderOptions,
    autoDemoFrame,
    demoLabelVisibleAfter,
  };
}
