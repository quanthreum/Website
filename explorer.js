(function () {
  'use strict';

  var REFRESH_MS = 15000;
  var timer = null;

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function shortHex(val, lead, tail) {
    if (typeof val !== 'string' || !val) return 'n/a';
    var l = lead || 12;
    var t = tail || 8;
    if (val.length <= l + t + 3) return val;
    return val.slice(0, l) + '...' + val.slice(-t);
  }

  function formatUtc(ts) {
    var num = Number(ts);
    if (!Number.isFinite(num) || num <= 0) return 'n/a';
    var ms = num < 1e12 ? num * 1000 : num;
    var d = new Date(ms);
    if (Number.isNaN(d.getTime())) return 'n/a';
    return d.toISOString().replace('T', ' ').slice(0, 19);
  }

  function makeCell(text, isCode, titleText) {
    var td = document.createElement('td');
    if (isCode) {
      var code = document.createElement('code');
      code.textContent = text;
      if (titleText) code.title = titleText;
      td.appendChild(code);
    } else {
      td.textContent = text;
      if (titleText) td.title = titleText;
    }
    return td;
  }

  function renderEmptyRow(tbody, cols, msg) {
    tbody.textContent = '';
    var tr = document.createElement('tr');
    var td = document.createElement('td');
    td.colSpan = cols;
    td.textContent = msg;
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  function renderBlocks(blocks) {
    var tbody = document.getElementById('exp-blocks-body');
    if (!tbody) return;
    if (!Array.isArray(blocks) || blocks.length === 0) {
      renderEmptyRow(tbody, 5, 'No recent blocks reported.');
      return;
    }
    tbody.textContent = '';
    var list = blocks.slice().reverse().slice(0, 15);
    list.forEach(function (blk) {
      var tr = document.createElement('tr');
      var h = blk.height != null ? blk.height : blk.number;
      tr.appendChild(makeCell(h != null ? String(h) : 'n/a', false));
      tr.appendChild(makeCell(shortHex(blk.hash, 12, 8), true, blk.hash || ''));
      tr.appendChild(makeCell(shortHex(blk.proposer, 14, 6), true, blk.proposer || ''));
      tr.appendChild(makeCell(blk.scheme || 'Quantum-Safe Symmetric Hash', false));
      tr.appendChild(makeCell(formatUtc(blk.timestamp), false));
      tbody.appendChild(tr);
    });
  }

  function renderValidators(validators) {
    var tbody = document.getElementById('exp-validators-body');
    if (!tbody) return;
    if (!Array.isArray(validators) || validators.length === 0) {
      renderEmptyRow(tbody, 5, 'No validators registered yet.');
      return;
    }
    tbody.textContent = '';
    validators.forEach(function (v) {
      var tr = document.createElement('tr');
      tr.appendChild(makeCell(shortHex(v.address, 16, 8), true, v.address || ''));
      tr.appendChild(makeCell((Number.isFinite(Number(v.stake)) ? Number(v.stake).toLocaleString('en-US') : 'n/a') + ' Quanthreum', false));
      tr.appendChild(makeCell(v.uptime || 'n/a', false));
      tr.appendChild(makeCell(v.status || (v.is_online ? 'Online' : 'Standby (Offline)'), false));
      tr.appendChild(makeCell(formatUtc(v.last_seen), false));
      tbody.appendChild(tr);
    });
  }

  function renderDepositors(depositors) {
    var tbody = document.getElementById('exp-depositors-body');
    if (!tbody) return;
    if (!Array.isArray(depositors) || depositors.length === 0) {
      renderEmptyRow(tbody, 4, 'No depositor vaults registered yet.');
      return;
    }
    tbody.textContent = '';
    depositors.forEach(function (d) {
      var tr = document.createElement('tr');
      tr.appendChild(makeCell(shortHex(d.address, 16, 8), true, d.address || ''));
      tr.appendChild(makeCell(d.role || 'Vault', false));
      tr.appendChild(makeCell(d.custody_type || 'Cold Safe Isolation', false));
      tr.appendChild(makeCell(d.status || 'Active', false));
      tbody.appendChild(tr);
    });
  }

  async function loadTelemetry() {
    var btn = document.getElementById('explorer-refresh-btn');
    if (btn) btn.disabled = true;
    try {
      var res = await fetch('/api/bootnode', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();

      setText('exp-network', data.network || 'Quanthreum Decentralized Peer Mesh');
      setText('exp-status', data.status || 'ONLINE');
      setText('exp-height', Number.isFinite(Number(data.height)) ? Number(data.height).toLocaleString('en-US') : '0');
      setText('exp-tip-hash', data.tip_hash || 'n/a');
      setText('exp-state-root', data.state_root || 'n/a');

      var online = Number(data.online_validators || data.active_validators || 0);
      var total = Number(data.total_validators || (Array.isArray(data.validators) ? data.validators.length : 0));
      setText('exp-validators-count', online + ' online / ' + total + ' registered');

      var depCount = Number(data.total_depositors || data.depositor_count || (Array.isArray(data.depositors) ? data.depositors.length : 0));
      setText('exp-depositors-count', String(depCount));

      renderBlocks(data.recent_blocks);
      renderValidators(data.validators);
      renderDepositors(data.depositors);

      setText('explorer-status-note', 'Live feed updated at ' + new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC.');
    } catch (err) {
      setText('explorer-status-note', 'Telemetry fetch failed (' + (err && err.message ? err.message : 'network error') + '). Retrying automatically.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function start() {
    var btn = document.getElementById('explorer-refresh-btn');
    if (btn) btn.addEventListener('click', loadTelemetry);
    loadTelemetry();
    if (timer) clearInterval(timer);
    timer = setInterval(loadTelemetry, REFRESH_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
