"use strict";

function formatFieldRange(field) {
  const min = field && Number.isFinite(field.min) ? field.min : null;
  const max = field && Number.isFinite(field.max) ? field.max : null;
  if (min === null && max === null) return "";
  const unit = field.unit ? " " + field.unit : "";
  if (min !== null && max !== null) return `${min}–${max}${unit}`;
  return min !== null ? `≥${min}${unit}` : `≤${max}${unit}`;
}

function evaluateFieldRange(field, value) {
  const min = field && Number.isFinite(field.min) ? field.min : null;
  const max = field && Number.isFinite(field.max) ? field.max : null;
  if ((min === null && max === null) || !Number.isFinite(value)) return null;
  const outOfRange = (min !== null && value < min) || (max !== null && value > max);
  let warning = null;
  if (outOfRange) {
    const unit = field.unit ? " " + field.unit : "";
    if (min !== null && max !== null) warning = `超出范围：应为 ${min}–${max}${unit}`;
    else if (min !== null) warning = `低于下限 ${min}${unit}`;
    else warning = `高于上限 ${max}${unit}`;
  }
  return { min, max, outOfRange, warning };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { evaluateFieldRange, formatFieldRange };
}
