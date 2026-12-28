const { FILES } = require('../config');
const { scoped, writeJson } = require('./storage');

// Per server: { coup: {...}, exile: {...} }
const data = scoped(FILES.troll);

const get = (key) => data[key] || null;

function set(key, value) {
  if (value) data[key] = value;
  else delete data[key];
  writeJson(FILES.troll, data);
}

const UNITS = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000 };

// "30s", "10m", "2h" -> milliseconds, or null if it isn't a time
function parseTime(text) {
  const match = String(text).trim().match(/^(\d+)\s*(s|m|h)$/i);
  return match ? Number(match[1]) * UNITS[match[2].toLowerCase()] : null;
}

function showTime(ms) {
  if (ms >= UNITS.h && ms % UNITS.h === 0) return `${ms / UNITS.h}h`;
  if (ms >= UNITS.m && ms % UNITS.m === 0) return `${ms / UNITS.m}m`;
  return `${Math.round(ms / 1000)}s`;
}

const TARGET = /^(?:<@!?(\d{17,20})>|(\d{17,20}))/;

module.exports = { get, set, parseTime, showTime, TARGET };
