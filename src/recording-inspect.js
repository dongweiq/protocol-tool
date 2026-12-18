"use strict";
// 录制列表点击单帧解析（v0.27）：从录制里挑出一帧单独解析，不用整段回放找帧。
// 纯函数，不改动录制数据；浏览器与 Node 共用。真正的解析由调用方传入回调，
// 这样二进制帧和 ASCII 行协议都能走页面现有的 render 路径。

function recordingFrameLabel(index) {
  if (!Number.isInteger(index) || index < 0) {
    throw new Error("录制帧下标无效：" + index);
  }
  return "录制第 " + (index + 1) + " 帧";
}

// 选中下标的归一化：录制被清空/换成更短的一份后，旧选中自动失效，返回 null。
function normalizeSelectedRecordingIndex(records, selectedIndex) {
  if (!Array.isArray(records)) return null;
  if (!Number.isInteger(selectedIndex)) return null;
  return selectedIndex >= 0 && selectedIndex < records.length ? selectedIndex : null;
}

function isRecordingFrameSelected(selectedIndex, index) {
  return Number.isInteger(selectedIndex) && selectedIndex === index;
}

// 取出一帧的选中信息：bytes 是拷贝，调用方怎么改都不会动到原录制。
function getRecordingFrame(records, index) {
  if (!Array.isArray(records)) throw new Error("录制记录不是一个数组，无法单帧解析");
  if (normalizeSelectedRecordingIndex(records, index) === null) {
    throw new Error("录制帧下标无效：" + index + "（共 " + records.length + " 帧）");
  }
  const record = records[index];
  if (!record || typeof record !== "object" || !Array.isArray(record.bytes) || record.bytes.length === 0) {
    throw new Error(recordingFrameLabel(index) + "没有帧字节，无法解析");
  }
  for (let i = 0; i < record.bytes.length; i++) {
    const b = record.bytes[i];
    if (!Number.isInteger(b) || b < 0 || b > 255) {
      throw new Error(recordingFrameLabel(index) + "第 " + (i + 1) + " 个字节不是 0-255 的整数：" + b);
    }
  }
  return {
    index,
    frameNumber: index + 1,
    total: records.length,
    record,
    bytes: [...record.bytes],
    at: Number.isFinite(record.at) && record.at >= 0 ? record.at : null,
    label: recordingFrameLabel(index),
  };
}

// 单帧查看时的 render 选项：只解析这一帧，不重新录制，也不喂给趋势图，
// 解析区标题带上原帧号和录制时间，免得和实时帧混在一起分不清。
function recordingInspectRenderOptions(selection) {
  if (!selection || typeof selection !== "object" || !Number.isInteger(selection.index)) {
    throw new Error("没有选中的录制帧，无法生成单帧解析选项");
  }
  return {
    record: false,
    trend: false,
    sourceLabel: recordingFrameLabel(selection.index),
    recordedAt: Number.isFinite(selection.at) && selection.at >= 0 ? selection.at : null,
  };
}

// 解析选中的一帧：parseBytes(bytes, selection) 由调用方提供（页面传 render，
// 测试可传 parseFrame / parseAsciiBytes）。传给回调的字节也是拷贝。
function inspectRecordingFrame(records, index, parseBytes) {
  if (typeof parseBytes !== "function") throw new Error("单帧解析需要一个解析函数");
  const selection = getRecordingFrame(records, index);
  const result = parseBytes([...selection.bytes], selection);
  return { ...selection, result };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    recordingFrameLabel,
    normalizeSelectedRecordingIndex,
    isRecordingFrameSelected,
    getRecordingFrame,
    recordingInspectRenderOptions,
    inspectRecordingFrame,
  };
}
