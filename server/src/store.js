'use strict';
// Simple JSON file storage (isang user lang ang app na ito).
const fs = require('fs');
const path = require('path');
const { config, DEFAULT_SETTINGS } = require('./config');

const file = path.join(config.dataDir, 'state.json');

const defaults = () => ({
  settings: { ...DEFAULT_SETTINGS },
  running: false,
  broker: { mode: null, accountId: null, login: null, server: null },
  stopDay: null,
  tokens: [],
  events: [],
  sim: null,
});

let state = defaults();

function load() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  if (fs.existsSync(file)) {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      state = { ...defaults(), ...saved, settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) } };
    } catch (e) {
      console.error('Hindi mabasa ang state.json, gagamit ng default:', e.message);
    }
  }
  return state;
}

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, file);
  }, 200);
}

function get() {
  return state;
}

module.exports = { load, save, get };
