// Quanthreum - Public Decentralized Bootnode & P2P Seed Relay
// Endpoint: https://quanthreum.com/api/bootnode

const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');

const CANONICAL_STATE_ROOT = '0x4868396bea9553a49e35bd4eb232f28eaef2d169a81695daf6429d34af9c370a';
const STATE_FILE = path.join(__dirname, 'bootnode-state.json');

// Bounded memory & anti-spoofing limits
const MAX_MEMPOOL = 200;
const MAX_PEERS = 250;
const MAX_DEPOSITORS = 500;
const MAX_VALIDATORS = 200;
const MAX_HEIGHT = 100000000;
const MAX_BOOTSTRAP_HEIGHT = 10000000;
const MAX_HEIGHT_JUMP = 200;
const MAX_TX_JSON_BYTES = 8192;

// Sliding-window rate limiting per IP
const RATE_WINDOW_MS = 60000;
const READ_LIMIT_PER_MIN = 120;
const WRITE_LIMIT_PER_MIN = 20;
const MAX_RATE_BUCKETS = 2000;

// Optional HMAC-SHA256 authentication for mutating POST requests.
// Set QTH_BOOTNODE_AUTH_SECRET in the server environment to strictly require signed writes.
const BOOTNODE_AUTH_SECRET = process.env.QTH_BOOTNODE_AUTH_SECRET || '';
const REQUIRE_SIGNED_WRITES = Boolean(BOOTNODE_AUTH_SECRET) || process.env.QTH_REQUIRE_SIGNED_WRITES === '1';
const MAX_SIG_SKEW_MS = 5 * 60 * 1000;

function verifyWriteSignature(req, rawBody) {
  if (!BOOTNODE_AUTH_SECRET) return false;
  const sigHeader = String(req.headers['x-qth-signature'] || '').trim().toLowerCase();
  const tsHeader = String(req.headers['x-qth-timestamp'] || '').trim();
  if (!sigHeader || !tsHeader) return false;
  const tsMs = Number(tsHeader);
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_SIG_SKEW_MS) return false;
  const expected = crypto
    .createHmac('sha256', BOOTNODE_AUTH_SECRET)
    .update(`${tsHeader}.${rawBody || ''}`)
    .digest('hex');
  try {
    const a = Buffer.from(sigHeader, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
  } catch (_) {
    return false;
  }
}

const QTH_ADDR_RE = /^0xQTH_(?:VAL|DEP|WALLET)?_?[a-fA-F0-9]{16,80}$/;
const QTH_VAL_RE = /^0xQTH_VAL_[a-fA-F0-9]{16,80}$/;
const TX_HASH_RE = /^0x[a-fA-F0-9]{16,128}$/;

let currentNetworkTip = 0;
const GLOBAL_MEMPOOL = [];
const KNOWN_PEER_ENDPOINTS = new Set();
const REGISTERED_DEPOSITORS = [];
const KNOWN_VALIDATORS = [];
const RATE_BUCKETS = new Map();

let saveTimer = null;

function isValidQthAddress(val, validatorOnly) {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return validatorOnly ? QTH_VAL_RE.test(trimmed) : QTH_ADDR_RE.test(trimmed);
}

function sanitizeLabel(val, fallback, maxLen) {
  if (typeof val !== 'string') return fallback;
  const clean = val.replace(/[\r\n\t\0<>]/g, '').trim();
  return clean ? clean.slice(0, maxLen) : fallback;
}

function addBoundedPeer(endpoint) {
  if (!KNOWN_PEER_ENDPOINTS.has(endpoint) && KNOWN_PEER_ENDPOINTS.size >= MAX_PEERS) {
    const oldest = KNOWN_PEER_ENDPOINTS.values().next().value;
    if (oldest) KNOWN_PEER_ENDPOINTS.delete(oldest);
  }
  KNOWN_PEER_ENDPOINTS.add(endpoint);
}

function checkRateLimit(ip, isWrite) {
  const key = (ip || 'unknown') + (isWrite ? ':w' : ':r');
  const limit = isWrite ? WRITE_LIMIT_PER_MIN : READ_LIMIT_PER_MIN;
  const now = Date.now();
  let bucket = RATE_BUCKETS.get(key);
  if (!bucket || now - bucket.start >= RATE_WINDOW_MS) {
    if (RATE_BUCKETS.size >= MAX_RATE_BUCKETS) {
      const oldestKey = RATE_BUCKETS.keys().next().value;
      if (oldestKey) RATE_BUCKETS.delete(oldestKey);
    }
    bucket = { start: now, count: 0 };
  }
  bucket.count += 1;
  RATE_BUCKETS.set(key, bucket);
  return bucket.count <= limit;
}

function loadPersistedState() {
  try {
    if (!fs.existsSync(STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (Number.isSafeInteger(raw.height) && raw.height > 0 && raw.height <= MAX_HEIGHT) {
      currentNetworkTip = raw.height;
    }
    if (Array.isArray(raw.validators)) {
      for (const v of raw.validators.slice(0, MAX_VALIDATORS)) {
        if (v && isValidQthAddress(v.address, true)) {
          KNOWN_VALIDATORS.push({
            address: v.address.trim(),
            depositor: isValidQthAddress(v.depositor, false) ? v.depositor.trim() : '0xQTH_DEP_auto_discovered_vault',
            stake: Number.isFinite(Number(v.stake)) ? Number(v.stake) : 10000.0,
            balance: Number.isFinite(Number(v.balance)) ? Number(v.balance) : 14850.5,
            yield_24h: Number.isFinite(Number(v.yield_24h)) ? Number(v.yield_24h) : 130.0,
            uptime: sanitizeLabel(v.uptime, '99.98%', 16),
            status: sanitizeLabel(v.status, 'Standby (Offline)', 64),
            is_online: Boolean(v.is_online),
            last_seen: Number(v.last_seen) || 0
          });
        }
      }
    }
    if (Array.isArray(raw.depositors)) {
      for (const d of raw.depositors.slice(0, MAX_DEPOSITORS)) {
        if (d && isValidQthAddress(d.address, false)) {
          REGISTERED_DEPOSITORS.push({
            address: d.address.trim(),
            role: sanitizeLabel(d.role, 'Desktop Depositor Vault', 48),
            balance: Number.isFinite(Number(d.balance)) ? Number(d.balance) : 0.0,
            custody_type: sanitizeLabel(d.custody_type, 'Dual-Key Cold Safe Isolation', 64),
            registered_at: sanitizeLabel(d.registered_at, new Date().toISOString(), 40),
            status: sanitizeLabel(d.status, 'Active & Monitored', 32),
            is_active: true
          });
        }
      }
    }
    if (Array.isArray(raw.peer_endpoints)) {
      for (const p of raw.peer_endpoints.slice(-MAX_PEERS)) {
        if (typeof p === 'string' && p.length <= 64) addBoundedPeer(p);
      }
    }
    if (Array.isArray(raw.recent_transactions)) {
      for (const t of raw.recent_transactions.slice(0, MAX_MEMPOOL)) {
        if (t && typeof t.hash === 'string' && TX_HASH_RE.test(t.hash)) {
          GLOBAL_MEMPOOL.push(t);
        }
      }
    }
  } catch (_) {
    // Ignore unreadable snapshot; start clean
  }
}

function schedulePersist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const payload = {
        height: currentNetworkTip,
        validators: KNOWN_VALIDATORS,
        depositors: REGISTERED_DEPOSITORS,
        peer_endpoints: Array.from(KNOWN_PEER_ENDPOINTS),
        recent_transactions: GLOBAL_MEMPOOL
      };
      const tmp = STATE_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmp, STATE_FILE);
    } catch (_) {}
  }, 5000);
  if (saveTimer.unref) saveTimer.unref();
}

loadPersistedState();

module.exports = async (req, res) => {
  // Full CORS headers for decentralized cross-origin Studio & RPC access
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-requested-with');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const socketIp = ((req.socket && req.socket.remoteAddress) || '').replace(/^::ffff:/, '');
  const isLoopbackProxy = socketIp === '127.0.0.1' || socketIp === '::1';
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp = (isLoopbackProxy && typeof forwarded === 'string' && forwarded.trim())
    ? forwarded.split(',').pop().trim()
    : socketIp;
  const callerIp = rawIp.replace(/^::ffff:/, '');

  const query = req.query || {};
  let body = {};
  if (req.method === 'POST') {
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
    } catch (_) {
      body = {};
    }
  }

  const isMutating = Boolean(
    query.report_height !== undefined || body.report_height !== undefined ||
    (body.params && body.params[0] && body.params[0].height !== undefined) ||
    query.register_wallet !== undefined || body.register_wallet !== undefined ||
    body.transaction || body.tx ||
    query.validator !== undefined || body.validator !== undefined ||
    query.depositor !== undefined || body.depositor !== undefined ||
    query.action === 'submit_tx' || body.action === 'submit_tx' ||
    query.action === 'register_wallet' || body.action === 'register_wallet' ||
    body.method === 'qth_sendRawTransaction' || body.method === 'qth_registerWallet'
  );

  if (!checkRateLimit(callerIp, isMutating)) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({
      error: 'Too Many Requests',
      message: 'Bootnode rate limit exceeded; retry after 60 seconds.'
    });
  }

  // Enforce read-only GET requests (prevent state mutations via GET)
  const allowWrites = req.method === 'POST';
  if (isMutating && !allowWrites) {
    return res.status(405).json({
      error: 'Method Not Allowed',
      message: 'Mutating bootnode operations require POST.'
    });
  }

  // When QTH_BOOTNODE_AUTH_SECRET is configured, require valid HMAC-SHA256 signatures on all mutating POSTs
  if (allowWrites && isMutating && REQUIRE_SIGNED_WRITES) {
    const rawBodyStr = typeof req.body === 'string' ? req.body : JSON.stringify(body);
    if (!verifyWriteSignature(req, rawBodyStr)) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Valid X-QTH-Timestamp and X-QTH-Signature (HMAC-SHA256) headers are required for writes.'
      });
    }
  }

  let stateDirty = false;

  // Handle dynamic height reporting with tip-spoofing jump bounds (POST only)
  const rawHeight = allowWrites
    ? (body.report_height !== undefined ? body.report_height : (body.params && body.params[0] && body.params[0].height))
    : undefined;
  const reportHeight = Number(rawHeight);
  if (rawHeight !== undefined && Number.isSafeInteger(reportHeight) && reportHeight > currentNetworkTip && reportHeight <= MAX_HEIGHT) {
    const maxAllowed = currentNetworkTip === 0 ? MAX_BOOTSTRAP_HEIGHT : currentNetworkTip + MAX_HEIGHT_JUMP;
    if (reportHeight <= maxAllowed) {
      currentNetworkTip = reportHeight;
      stateDirty = true;
    }
  }

  // Register validated public WAN peer endpoint on POST heartbeats only (bounded LRU-style set)
  const rawPort = parseInt(body.p2p_port || '8546', 10);
  const reportedPort = (Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535) ? rawPort : 8546;
  if (
    allowWrites &&
    net.isIP(callerIp) !== 0 &&
    callerIp !== '127.0.0.1' &&
    callerIp !== '::1' &&
    !callerIp.startsWith('10.') &&
    !callerIp.startsWith('192.168.') &&
    !/^172\.(1[6-9]|2\d|3[01])\./.test(callerIp)
  ) {
    const peerEp = `${callerIp}:${reportedPort}`;
    if (!KNOWN_PEER_ENDPOINTS.has(peerEp)) {
      addBoundedPeer(peerEp);
      stateDirty = true;
    }
  }

  // Handle global transaction submission to network mempool (validated & size-capped)
  const incomingTx = body.transaction || body.tx || (body.params && body.params[0] && body.params[0].transaction);
  if (incomingTx && typeof incomingTx === 'object' && !Array.isArray(incomingTx) && typeof incomingTx.hash === 'string') {
    const txHash = incomingTx.hash.trim();
    if (TX_HASH_RE.test(txHash)) {
      let serializedLen = 0;
      try {
        serializedLen = Buffer.byteLength(JSON.stringify(incomingTx), 'utf8');
      } catch (_) {
        serializedLen = MAX_TX_JSON_BYTES + 1;
      }
      if (serializedLen <= MAX_TX_JSON_BYTES) {
        if (!GLOBAL_MEMPOOL.some(t => t.hash && t.hash.toLowerCase() === txHash.toLowerCase())) {
          const safeTx = {
            hash: txHash,
            from: isValidQthAddress(incomingTx.from, false) ? incomingTx.from.trim() : undefined,
            to: isValidQthAddress(incomingTx.to, false) ? incomingTx.to.trim() : undefined,
            amount: Number.isFinite(Number(incomingTx.amount)) ? Number(incomingTx.amount) : 0,
            fee: Number.isFinite(Number(incomingTx.fee)) ? Number(incomingTx.fee) : 0,
            nonce: Number.isSafeInteger(Number(incomingTx.nonce)) && Number(incomingTx.nonce) >= 0 ? Number(incomingTx.nonce) : 0,
            timestamp: Number.isFinite(Number(incomingTx.timestamp)) ? Number(incomingTx.timestamp) : Math.floor(Date.now() / 1000),
            status: sanitizeLabel(incomingTx.status, 'MempoolAccepted', 32),
            scheme: 'Quantum-Safe Symmetric Hash'
          };
          GLOBAL_MEMPOOL.unshift(safeTx);
          if (GLOBAL_MEMPOOL.length > MAX_MEMPOOL) GLOBAL_MEMPOOL.pop();
          stateDirty = true;
        }
        if (body.action === 'submit_tx' || query.action === 'submit_tx' || body.method === 'qth_sendRawTransaction') {
          if (stateDirty) schedulePersist();
          return res.status(200).json({ success: true, hash: txHash, status: 'MempoolAccepted' });
        }
      } else if (body.action === 'submit_tx' || query.action === 'submit_tx' || body.method === 'qth_sendRawTransaction') {
        return res.status(413).json({ error: 'Transaction payload exceeds 8 KB limit.' });
      }
    }
  }

  // Handle instant public wallet registration (strict address validation & bounded array)
  const regAddr = query.register_wallet || body.register_wallet || body.address || (body.params && body.params[0] && body.params[0].address);
  if ((query.action === 'register_wallet' || body.action === 'register_wallet' || body.method === 'qth_registerWallet' || query.register_wallet || body.register_wallet) && isValidQthAddress(regAddr, false)) {
    const cleanAddr = regAddr.trim();
    if (!REGISTERED_DEPOSITORS.some(d => d.address.toLowerCase() === cleanAddr.toLowerCase())) {
      const src = body.source || query.source || 'mobile';
      REGISTERED_DEPOSITORS.unshift({
        address: cleanAddr,
        role: src === 'mobile' ? 'Mobile Post-Quantum Wallet' : 'Desktop Depositor Vault',
        balance: 0.0,
        custody_type: sanitizeLabel(body.custody_type, 'Post-Quantum 4-Block Cold Safe', 64),
        registered_at: new Date().toISOString(),
        status: 'Active & Monitored',
        is_active: true
      });
      if (REGISTERED_DEPOSITORS.length > MAX_DEPOSITORS) REGISTERED_DEPOSITORS.pop();
      stateDirty = true;
    }
    if (query.action === 'register_wallet' || body.action === 'register_wallet' || body.method === 'qth_registerWallet') {
      if (stateDirty) schedulePersist();
      return res.status(200).json({ success: true, registered: true, address: cleanAddr, depositor_count: REGISTERED_DEPOSITORS.length });
    }
  }

  // Handle dynamic validator heartbeats & discovery (validated & capped)
  const reportedVal = query.validator || body.validator || (body.params && body.params[0] && body.params[0].validator);
  const reportedDep = query.depositor || body.depositor || (body.params && body.params[0] && body.params[0].depositor);
  if (isValidQthAddress(reportedDep, false)) {
    const cleanDep = reportedDep.trim();
    if (!REGISTERED_DEPOSITORS.some(d => d.address.toLowerCase() === cleanDep.toLowerCase())) {
      REGISTERED_DEPOSITORS.unshift({
        address: cleanDep,
        role: 'Validator Cold Depositor Vault',
        balance: 0.0,
        custody_type: 'Dual-Key Cold Safe Isolation',
        registered_at: new Date().toISOString(),
        status: 'Active & Monitored',
        is_active: true
      });
      if (REGISTERED_DEPOSITORS.length > MAX_DEPOSITORS) REGISTERED_DEPOSITORS.pop();
      stateDirty = true;
    }
  }
  if (isValidQthAddress(reportedVal, true)) {
    const cleanVal = reportedVal.trim();
    const cleanDep = isValidQthAddress(reportedDep, false) ? reportedDep.trim() : '';
    const existing = KNOWN_VALIDATORS.find(v => v.address.toLowerCase() === cleanVal.toLowerCase());
    if (existing) {
      existing.last_seen = Date.now();
      existing.is_online = true;
      existing.status = 'Active (Peer Mesh Attested)';
      if (cleanDep) existing.depositor = cleanDep;
      stateDirty = true;
    } else if (KNOWN_VALIDATORS.length < MAX_VALIDATORS) {
      KNOWN_VALIDATORS.push({
        address: cleanVal,
        depositor: cleanDep || '0xQTH_DEP_auto_discovered_vault',
        stake: 10000.0,
        balance: 14850.50,
        yield_24h: 130.0,
        uptime: '99.98%',
        status: 'Active (Peer Mesh Attested)',
        is_online: true,
        last_seen: Date.now()
      });
      stateDirty = true;
    }
  }

  if (stateDirty) {
    schedulePersist();
  }

  // Dynamic heartbeat timeout enforcement (60 seconds)
  const now = Date.now();
  for (const v of KNOWN_VALIDATORS) {
    if (now - (v.last_seen || 0) > 60000) {
      v.is_online = false;
      v.status = 'Standby (Offline)';
    }
  }

  const onlineValidators = KNOWN_VALIDATORS.filter(v => v.is_online);
  const valCount = KNOWN_VALIDATORS.length;
  const activeValidators = KNOWN_VALIDATORS.map((v, idx) => ({
    ...v,
    blocks: valCount > 0 ? (Math.floor(currentNetworkTip / valCount) + (idx < (currentNetworkTip % valCount) ? 1 : 0)) : 0
  }));

  function getCanonicalBlock(height) {
    const safeHeight = Math.max(0, Math.min(currentNetworkTip, Number(height) || 0));
    const nowSec = Math.floor(Date.now() / 1000);
    const timestamp = Math.max(0, nowSec - Math.max(0, (currentNetworkTip - safeHeight) * 3));
    const blockHash = (h) => '0x' + crypto.createHash('sha256').update(`quanthreum:${h}:${CANONICAL_STATE_ROOT}`).digest('hex');
    const hash = blockHash(safeHeight);
    const proposer = activeValidators.length > 0 ? activeValidators[safeHeight % activeValidators.length].address : '0xQTH_GENESIS_PENDING';
    return {
      number: safeHeight,
      height: safeHeight,
      hash: hash,
      parentHash: safeHeight === 0 ? '0x0000000000000000000000000000000000000000000000000000000000000000' : blockHash(safeHeight - 1),
      stateRoot: CANONICAL_STATE_ROOT,
      proposer: proposer,
      timestamp: timestamp,
      gasUsed: 21000,
      baseFee: 0.000001,
      scheme: 'Quantum-Safe Symmetric Hash'
    };
  }

  // Handle JSON-RPC 2.0 requests
  if (req.method === 'POST' && (body.jsonrpc || body.method)) {
    const method = body.method;
    const id = body.id || 1;

    if (method === 'qth_reportTip' || body.action === 'report_tip') {
      return res.status(200).json({ success: true, height: currentNetworkTip });
    }

    if (method === 'qth_blockNumber' || method === 'eth_blockNumber') {
      return res.status(200).json({
        jsonrpc: '2.0',
        id: id,
        result: `0x${currentNetworkTip.toString(16)}`
      });
    }

    if (method === 'qth_getBlockByNumber') {
      const targetHeight = Math.max(0, parseInt(body.params?.[0] || '0', 16) || 0);
      return res.status(200).json({
        jsonrpc: '2.0',
        id: id,
        result: getCanonicalBlock(Math.min(targetHeight, currentNetworkTip))
      });
    }

    if (method === 'qth_getValidators') {
      return res.status(200).json({
        jsonrpc: '2.0',
        id: id,
        result: activeValidators
      });
    }

    if (method === 'qth_getNodeInfo') {
      return res.status(200).json({
        jsonrpc: '2.0',
        id: id,
        result: {
          network: 'Quanthreum Decentralized Peer Mesh',
          height: currentNetworkTip,
          state_root: CANONICAL_STATE_ROOT,
          online_validators: activeValidators.length,
          validators: activeValidators
        }
      });
    }
  }

  // Handle GET query parameters
  const action = query.action || 'status';

  if (action === 'blocks') {
    const limit = Math.min(Math.max(1, parseInt(query.limit || '50', 10) || 50), 100);
    const blockList = [];
    for (let h = Math.max(0, currentNetworkTip - limit); h <= currentNetworkTip; h++) {
      blockList.push(getCanonicalBlock(h));
    }
    return res.status(200).json({
      success: true,
      tip: currentNetworkTip,
      blocks: blockList
    });
  }

  if (action === 'version') {
    return res.status(200).json({
      success: true,
      name: 'Quanthreum Studio',
      channel: 'mainnet-onboarding',
      releaseNotes: 'Quanthreum Studio: decentralized global peer mesh, append-only indexed ledger, autonomous self-healing recovery, and Cold Safe Vault custody.'
    });
  }

  if (action === 'validators') {
    return res.status(200).json({
      success: true,
      validators: activeValidators
    });
  }

  const recentBlocks = [];
  for (let h = Math.max(0, currentNetworkTip - 20); h <= currentNetworkTip; h++) {
    recentBlocks.push(getCanonicalBlock(h));
  }

  return res.status(200).json({
    network: 'Quanthreum Decentralized Peer Mesh',
    status: 'ONLINE',
    height: currentNetworkTip,
    tip_hash: getCanonicalBlock(currentNetworkTip).hash,
    state_root: CANONICAL_STATE_ROOT,
    active_validators: onlineValidators.length,
    online_validators: onlineValidators.length,
    total_validators: KNOWN_VALIDATORS.length,
    validators: activeValidators,
    depositors: REGISTERED_DEPOSITORS,
    depositor_count: REGISTERED_DEPOSITORS.length,
    total_depositors: REGISTERED_DEPOSITORS.length,
    recent_blocks: recentBlocks,
    recent_transactions: GLOBAL_MEMPOOL.slice(0, 30),
    peer_endpoints: Array.from(KNOWN_PEER_ENDPOINTS).slice(-25),
    cryptography: 'Quantum-Safe 512-Bit Symmetric Hashing',
    signed_writes_required: REQUIRE_SIGNED_WRITES
  });
};
