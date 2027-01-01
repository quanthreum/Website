(function () {
  'use strict';

  function showToast(msg) {
    var bar = document.getElementById('qth-toast-bar');
    if (!bar) return;
    bar.textContent = msg;
    bar.hidden = false;
    clearTimeout(bar._timer);
    bar._timer = setTimeout(function () {
      bar.hidden = true;
    }, 3400);
  }

  // Mobile Glass Navigation Drawer
  var menuBtn = document.getElementById('mobile-menu-btn');
  var navDrawer = document.getElementById('mobile-nav-drawer');
  if (menuBtn && navDrawer) {
    menuBtn.addEventListener('click', function () {
      var isOpen = menuBtn.getAttribute('aria-expanded') === 'true';
      menuBtn.setAttribute('aria-expanded', String(!isOpen));
      navDrawer.hidden = isOpen;
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !navDrawer.hidden) {
        menuBtn.setAttribute('aria-expanded', 'false');
        navDrawer.hidden = true;
      }
    });
  }

  // Desktop Suite OS Selector & CLI Copy (start.html)
  var osTabs = Array.prototype.slice.call(document.querySelectorAll('[data-os-tab]'));
  if (osTabs.length > 0) {
    var osTitleEl = document.getElementById('os-suite-title');
    var osCmdEl = document.getElementById('os-suite-cmd');
    var osData = {
      windows: {
        title: 'Quanthreum Studio (Windows)',
        cmd: '.\\Quanthreum-Studio.exe --datadir .\\quanthreum-data'
      },
      macos: {
        title: 'Quanthreum Studio (macOS)',
        cmd: 'open /Applications/Quanthreum-Studio.app'
      },
      linux: {
        title: 'Quanthreum Studio (Linux)',
        cmd: './quanthreum-studio --datadir ./quanthreum-data'
      }
    };
    osTabs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var os = btn.getAttribute('data-os-tab') || 'windows';
        osTabs.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
        if (osTitleEl && osData[os]) osTitleEl.textContent = osData[os].title;
        if (osCmdEl && osData[os]) osCmdEl.textContent = osData[os].cmd;
      });
    });

    var copyCmdBtn = document.getElementById('btn-copy-suite-cmd');
    if (copyCmdBtn && osCmdEl) {
      copyCmdBtn.addEventListener('click', function () {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(osCmdEl.textContent || '').catch(function () {});
        }
        showToast('Copied Quanthreum Studio launch command.');
      });
    }
  }

  // Official Contact Email Copy (contact.html)
  var copyEmailBtn = document.getElementById('btn-copy-email');
  if (copyEmailBtn) {
    copyEmailBtn.addEventListener('click', function () {
      var addr = copyEmailBtn.getAttribute('data-copy-email') || 'support@quanthreum.com';
      if (navigator.clipboard) {
        navigator.clipboard.writeText(addr).catch(function () {});
      }
      showToast('Copied ' + addr + ' to clipboard.');
    });
  }

  // Whitepaper Tabs (whitepaper.html)
  var wpTabs = Array.prototype.slice.call(document.querySelectorAll('[data-wp-tab]'));
  if (wpTabs.length > 0) {
    var wpPanels = Array.prototype.slice.call(document.querySelectorAll('[data-wp-panel]'));
    wpTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var key = tab.getAttribute('data-wp-tab');
        wpTabs.forEach(function (t) {
          t.setAttribute('aria-pressed', String(t === tab));
        });
        wpPanels.forEach(function (p) {
          p.hidden = p.getAttribute('data-wp-panel') !== key;
        });
      });
    });
  }

  // State-aware floating header scroll elevation
  var siteHeaderEl = document.querySelector('.site-header');
  if (siteHeaderEl) {
    var syncHeaderScroll = function () {
      siteHeaderEl.classList.toggle('is-scrolled', window.scrollY > 24);
    };
    window.addEventListener('scroll', syncHeaderScroll, { passive: true });
    syncHeaderScroll();
  }

  // Interactive 3D Tile Tilt & Flip Controller (Compare & Contact pages)
  var tiltNodes = Array.prototype.slice.call(document.querySelectorAll('[data-tilt-3d]'));
  tiltNodes.forEach(function (el) {
    el.addEventListener('pointermove', function (ev) {
      var rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var nx = (ev.clientX - rect.left) / rect.width - 0.5;
      var ny = (ev.clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty('--ry', (nx * 6).toFixed(2) + 'deg');
      el.style.setProperty('--rx', (-ny * 5).toFixed(2) + 'deg');
    });
    el.addEventListener('pointerleave', function () {
      el.style.removeProperty('--rx');
      el.style.removeProperty('--ry');
    });
    el.addEventListener('pointerenter', function () {
      if (window.QthSceneBridge && typeof window.QthSceneBridge.triggerPulse === 'function') {
        window.QthSceneBridge.triggerPulse();
      }
    });
  });

  var flipNodes = Array.prototype.slice.call(document.querySelectorAll('[data-flip-3d]'));
  flipNodes.forEach(function (sceneEl) {
    var inner = sceneEl.querySelector('.tradeoff-3d-flipper') || sceneEl;
    sceneEl.addEventListener('click', function () {
      var next = !inner.classList.contains('is-flipped');
      inner.classList.toggle('is-flipped', next);
      var frontBtn = sceneEl.querySelector('.tradeoff-face--front .tradeoff-flip-btn');
      if (frontBtn) frontBtn.setAttribute('aria-pressed', String(next));
      if (window.QthSceneBridge && typeof window.QthSceneBridge.triggerPulse === 'function') {
        window.QthSceneBridge.triggerPulse();
      }
    });
  });

  // =========================================================================
  // LOW-LATENCY VOICE NARRATION & SIRI-STYLE ORB CONTROLLER
  // Disabled only when data-voice="off"
  // =========================================================================
  var pageKey = (document.body && document.body.dataset.page) || 'overview';
  var voiceDisabled = document.body && document.body.dataset.voice === 'off';

  if (voiceDisabled) {
    window.QthNarrator = {
      getCurrent: function () { return null; },
      getAudioSrc: function () { return ''; },
      getCastMode: function () { return 'none'; },
      isEnabled: function () { return false; },
      isSpeaking: function () { return false; },
      entriesCount: 0,
      disabled: true
    };
    return;
  }

  var NARRATIVES = {
    overview: [
      {
        audioFile: './audio/overview-01.mp3',
        segment: 'Overview 01 · Quanthreum Decentralized Mesh Brief',
        info: 'Quantum-resistant Layer 1 network built on decentralized peer mesh ordering and Cold Safe Vaults.',
        feature: 'Symmetric 512-bit hashing, encrypted peer transport, self-healing nodes, and offline custody.',
        clauses: [
          'Welcome to Quanthreum, a quantum-resistant Layer One network engineered for sovereign asset custody and peer-verified settlement.',
          'By eliminating fragile elliptic curves completely, Quanthreum pairs symmetric hash proofs with a decentralized peer mesh, autonomous self-healing nodes, and offline Cold Safe Vault custody inside Quanthreum Studio.'
        ]
      },
      {
        audioFile: './audio/overview-02.mp3',
        segment: 'Overview 02 · Quantum Threat Simulator',
        info: 'Classical public-key curves break near two to four thousand logical qubits.',
        feature: 'Pure 512-bit symmetric hash proofs maintain full 256-bit quantum resilience.',
        clauses: [
          'Section two: Quantum threat comparison.',
          'Classical elliptic-curve signatures fail once fault-tolerant quantum hardware scales to two thousand forty-eight logical qubits.',
          'Quanthreum shields every account with symmetric hash trees to preserve full two-hundred-fifty-six-bit post-quantum protection.'
        ]
      },
      {
        audioFile: './audio/overview-03.mp3',
        segment: 'Overview 03 · Quantum-Safe Signature Engine',
        info: 'Transactions verify sub-millisecond digests alongside integrity checksum chains.',
        feature: 'Parallel one-time hash verification completes offline in under one millisecond.',
        clauses: [
          'Section three: Quantum-Safe signature engine.',
          'Every transfer computes a deterministic symmetric digest and parallel integrity proof offline in less than one millisecond.'
        ]
      },
      {
        audioFile: './audio/overview-04.mp3',
        segment: 'Overview 04 · Execution Tiers & Validator Yield',
        info: 'Decentralized Layer 1 mesh pairs with Layer 2 rollups and Layer 3 app-shards.',
        feature: 'Bonded 10,000 Quanthreum validators earn up to 130 Quanthreum per day on an append-only ledger.',
        clauses: [
          'Section four: Execution tiers and validator economics.',
          'Quanthreum pairs its decentralized peer mesh with high-speed rollups and execution shards, rewarding ten-thousand Quanthreum validators up to one hundred thirty per day on an append-only indexed ledger.'
        ]
      },
      {
        audioFile: './audio/overview-05.mp3',
        segment: 'Overview 05 · Onboarding & Pre-Mainnet Schedule',
        info: 'Validator onboarding opens December 20, 2026; Pre-Mainnet Launch starts January 2, 2027.',
        feature: 'Direct links to Quanthreum Studio onboarding, Roadmap, and Whitepaper.',
        clauses: [
          'Section five: Mainnet onboarding and Pre-Mainnet Launch schedule.',
          'Mainnet validator onboarding opens December twentieth, twenty twenty-six inside Quanthreum Studio, followed by Pre-Mainnet Launch on January second, twenty twenty-seven.'
        ]
      }
    ],
    roadmap: [
      {
        audioFile: './audio/roadmap-01.mp3',
        segment: 'Roadmap 01 · Mainnet Onboarding & Pre-Mainnet Launch',
        info: 'Validator onboarding opens December 20, 2026; Pre-Mainnet Launch starts January 2, 2027.',
        feature: 'Parallel peer mesh ordering (~1,000 TPS) paired with Quanthreum Studio.',
        clauses: [
          'First on the roadmap is Mainnet Validator Onboarding opening December twentieth, twenty twenty-six.',
          'Following validator onboarding, Quanthreum Pre-Mainnet Launch starts January second, twenty twenty-seven with base-fee burning and append-only ledger stability.'
        ]
      },
      {
        audioFile: './audio/roadmap-02.mp3',
        segment: 'Roadmap 02 · Q3 to Q4 2027 Exchange Listings',
        info: 'Launch global Tier-1 exchange liquidity, institutional market makers, and vesting.',
        feature: 'Primary Quanthreum pairs against USDT, USDC, and Bitcoin on locked schedules.',
        clauses: [
          'By Q3 and Q4 twenty twenty-seven, global exchange listings open spot liquidity.',
          'Quanthreum launches against USDT, USDC, and Bitcoin alongside twenty-four-month syndicate vesting.'
        ]
      },
      {
        audioFile: './audio/roadmap-03.mp3',
        segment: 'Roadmap 03 · Q1 to Q2 2028 Layer 2 Rollups',
        info: 'Begin Layer 2 scaling in Q1 to Q2 2028 with compact proof batching and Quantum Exchange.',
        feature: '20,000+ TPS throughput under 500 ms finality over encrypted peer relays.',
        clauses: [
          'Next, starting in Q1 and Q2 twenty twenty-eight, Layer Two rollups go live.',
          'Compact off-chain proof batching pushes throughput past twenty thousand transactions per second alongside our zero-MEV Quantum Exchange.'
        ]
      },
      {
        audioFile: './audio/roadmap-04.mp3',
        segment: 'Roadmap 04 · Q4 2028 Layer 3 & Use Cases',
        info: 'Launch Layer 3 app-shards in Q4 2028 with enterprise custody APIs.',
        feature: '100,000+ TPS app-chains, hardware signer pipelines, and asset settlement suites.',
        clauses: [
          'Then in Q4 twenty twenty-eight, Layer Three app-chains and commercial use cases roll out.',
          'Execution shards top one hundred thousand transactions per second for enterprise custody and payments.'
        ]
      },
      {
        audioFile: './audio/roadmap-05.mp3',
        segment: 'Roadmap 05 · 2029 Inter-Chain Bridges',
        info: 'Provide safe-harbor quantum custody bridges for external Bitcoin and Ethereum holdings.',
        feature: 'Trustless bidirectional light clients, post-quantum data feeds, and treasury rails.',
        clauses: [
          'In twenty twenty-nine, cross-chain quantum bridges extend protection outward.',
          'Safe-harbor light clients shield Bitcoin and Ethereum liquidity alongside verifiable post-quantum data feeds.'
        ]
      },
      {
        audioFile: './audio/roadmap-06.mp3',
        segment: 'Roadmap 06 · 2029 to 2030+ Governance Horizon',
        info: 'Complete transition to autonomous community governance across a resilient peer mesh.',
        feature: 'Stake-weighted community upgrades and multi-region validator routing through 2030.',
        clauses: [
          'Looking toward twenty thirty, Sovereign Governance puts control in the Quanthreum community backed by a resilient multi-region validator mesh.'
        ]
      }
    ],
    start: [
      {
        audioFile: './audio/start-01.mp3',
        segment: 'Onboarding · Quanthreum Studio',
        info: 'Configure Windows, macOS, or Linux nodes while Cold Safe Vault keys stay offline inside Studio.',
        feature: 'OS-backed local encryption, global peer gossip sync, and self-healing recovery.',
        clauses: [
          'Desktop onboarding for Quanthreum Studio.',
          'Master Cold Safe Vault keys encrypt offline inside Studio using native OS security, while global peer gossip and self-healing recovery keep nodes online continuously across Windows, macOS, and Linux.'
        ]
      }
    ],
    compare: [
      {
        audioFile: './audio/compare-01.mp3',
        segment: 'Compare 01 · Market Chains vs Quanthreum Matrix',
        info: 'Covers core security, append-only ledger scaling, peer mesh finality, custody, and supply.',
        feature: 'Pure symmetric hashing, compact proof folding, three-second cadence, and Cold Safe Vaults.',
        clauses: [
          'Comparing Quanthreum against existing market post-quantum blockchains across five core pillars: symmetric hash security, append-only indexed ledger with compact proof folding, decentralized peer mesh ordering, encrypted peer channels with Cold Safe Vault custody, and a hard-capped one hundred million supply.'
        ]
      },
      {
        audioFile: './audio/compare-02.mp3',
        segment: 'Compare 02 · Architecture Tradeoffs',
        info: 'Pure Hash vs Legacy Curves, Parallel Mesh vs Node Drift, and Cold Safe Vault vs Web Wallets.',
        feature: 'Zero single-leader bottlenecks, self-healing catch-up, and OS-encrypted offline custody.',
        clauses: [
          'Architecture tradeoffs between market chains and Quanthreum: Pure symmetric hash resilience versus brittle curves, self-healing parallel peer mesh versus slow state rewrites, and offline Cold Safe Vault custody inside Quanthreum Studio versus exposed browser web wallets.'
        ]
      }
    ],
    whitepaper: [
      {
        audioFile: './audio/whitepaper-01.mp3',
        segment: 'Section 01 · Protocol Abstract & Quantum Threat',
        info: 'Replaces fragile curves and structured assumptions with 512-bit symmetric hash trees.',
        feature: 'Blocks polynomial quantum breaks and preserves 256 security bits.',
        clauses: [
          'Quanthreum Whitepaper section one: Protocol abstract and quantum threat.',
          'Because classical elliptic curves collapse against fault-tolerant quantum computers, Quanthreum anchors security in five-hundred-twelve-bit symmetric hash seeds.'
        ]
      },
      {
        audioFile: './audio/whitepaper-02.mp3',
        segment: 'Section 02 · Modular Security Engine',
        info: 'Quanthreum Core Engine swaps verification profiles with zero disruptive hard forks.',
        feature: 'Sub-millisecond hash signing, stateless backups, and encrypted mutual TLS peer transport.',
        clauses: [
          'Quanthreum Whitepaper section two: Modular security agility.',
          'The Quanthreum Core Engine pairs parallel hash-tree signing with stateless contract backups, fast payment modes, and encrypted peer-to-peer transport.'
        ]
      },
      {
        audioFile: './audio/whitepaper-03.mp3',
        segment: 'Section 03 · Proof Folding & Append-Only Ledger',
        info: 'Folds 5,000 proofs off-chain while persisting blocks in an append-only indexed ledger.',
        feature: 'Compact 64-byte proof commitments paired with constant-time range reads.',
        clauses: [
          'Quanthreum Whitepaper section three: Compact proof folding and append-only ledger persistence.',
          'Nodes batch five thousand signatures off-chain into one compact sixty-four-byte commitment while writing blocks sequentially to an indexed append-only store.'
        ]
      },
      {
        audioFile: './audio/whitepaper-04.mp3',
        segment: 'Section 04 · Decentralized Mesh & Self-Healing',
        info: 'Parallel block ordering and epidemic gossip finalize rounds with autonomous recovery.',
        feature: 'Leaderless three-second cadence, NAT relay catch-up, and continuous self-healing checks.',
        clauses: [
          'Quanthreum Whitepaper section four: Decentralized peer mesh and autonomous self-healing.',
          'Independent global validators order blocks across a three-second peer mesh using epidemic gossip and embedded self-healing recovery to repair gaps automatically.'
        ]
      },
      {
        audioFile: './audio/whitepaper-05.mp3',
        segment: 'Section 05 · Validator Custody & Hardware',
        info: 'Separates offline Cold Safe Vaults from active block attestation keys.',
        feature: '10,000 Quanthreum bond, up to 130.00 daily rewards, and automated seven-day sweeps.',
        clauses: [
          'Quanthreum Whitepaper section five: Validator governance and Cold Safe Vault isolation.',
          'OS-encrypted Cold Safe Vaults isolate principal from hot signing keys while bonded validators earn up to one hundred thirty Quanthreum per day.'
        ]
      },
      {
        audioFile: './audio/whitepaper-06.mp3',
        segment: 'Section 06 · Monetary Policy & Allocation',
        info: 'Caps total circulation at 100,000,000 Quanthreum using 100% protocol base-fee burning.',
        feature: '40% Reserve, 30% Validator Pool, 20% Grants, and 10% Genesis allocation pools.',
        clauses: [
          'Quanthreum Whitepaper section six: Deflationary tokenomics.',
          'Total supply caps cleanly at one hundred million Quanthreum across all four allocation pools, offset continuously by full protocol base-fee burning.'
        ]
      }
    ],
    contact: [
      {
        audioFile: '',
        silent: true,
        segment: 'Contact 01 · Official Channels',
        info: 'Direct channels stay silent; scroll to Verification Signals for audit audio.',
        feature: 'support@quanthreum.com · @quanthreum · t.me/quanthreum',
        clauses: []
      },
      {
        audioFile: './audio/contact-audit.mp3',
        segment: 'Contact 02 · Authority & Audit Verification Signals',
        info: 'Covers Quantum-Safe 512-bit hash standards, TLS 1.3 + HSTS headers, and SPF mail proof.',
        feature: 'Zero-key-request offline Cold Safe Vault custody guarantee.',
        clauses: [
          'Quanthreum Authority and Audit Verification Signals.',
          'All security guarantees rest on pure five-hundred-twelve-bit symmetric hash verification and pinned encrypted peer transport.',
          'Web transport hardening enforces TLS one-point-three, HSTS, strict Content Security Policy, and framing protection across quanthreum dot com.',
          'Official domain mail uses DNS TXT and Hostinger SPF records, and Quanthreum staff never request private keys or recovery phrases.'
        ]
      }
    ]
  };

  var entries = NARRATIVES[pageKey] || NARRATIVES.overview;
  var CAST_MODES = ['mixed', 'male', 'female'];
  var CAST_LABELS = { mixed: 'Mix', male: 'Man', female: 'Woman' };
  var blobUrlCache = Object.create(null);
  var inflightFetches = Object.create(null);

  var voiceState = {
    enabled: true,
    speaking: false,
    currentIndex: 0,
    runId: 0,
    clauseTimer: null,
    castMode: 'mixed',
    awaitingUnlock: false,
    pendingSrc: '',
    audio: typeof window.Audio === 'function' ? new window.Audio() : null
  };

  if (voiceState.audio) {
    voiceState.audio.preload = 'auto';
  }

  try {
    if (sessionStorage.getItem('qth_voiceover_on') === '0') {
      voiceState.enabled = false;
    }
    var savedCast = sessionStorage.getItem('qth_voice_cast');
    if (savedCast === 'mixed' || savedCast === 'male' || savedCast === 'female') {
      voiceState.castMode = savedCast;
    }
  } catch (_) {}

  function resolveAudioSrc(entry) {
    if (!entry || !entry.audioFile) return '';
    var src = entry.audioFile;
    if (voiceState.castMode === 'male') {
      src = entry.audioFile.replace('./audio/', './audio/male/');
    } else if (voiceState.castMode === 'female') {
      src = entry.audioFile.replace('./audio/', './audio/female/');
    }
    return src + '?v=10';
  }

  function preloadAudio(src) {
    if (!src || typeof window.fetch !== 'function' || typeof window.URL === 'undefined' || !window.URL.createObjectURL) {
      return Promise.resolve(src);
    }
    if (blobUrlCache[src]) {
      return Promise.resolve(blobUrlCache[src]);
    }
    if (inflightFetches[src]) {
      return inflightFetches[src];
    }
    inflightFetches[src] = window.fetch(src, { credentials: 'same-origin' })
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.blob();
      })
      .then(function (blob) {
        var objUrl = window.URL.createObjectURL(blob);
        blobUrlCache[src] = objUrl;
        delete inflightFetches[src];
        return objUrl;
      })
      .catch(function () {
        delete inflightFetches[src];
        return src;
      });
    return inflightFetches[src];
  }

  function warmNextTrack(idx) {
    var nextEntry = entries[idx + 1];
    if (nextEntry) {
      preloadAudio(resolveAudioSrc(nextEntry));
    }
  }

  var orbDock = document.createElement('aside');
  orbDock.className = 'voice-orb-dock';
  orbDock.id = 'voice-orb-dock';
  orbDock.setAttribute('aria-label', 'Voice narration indicator');

  var orbBtn = document.createElement('button');
  orbBtn.type = 'button';
  orbBtn.className = 'voice-orb-btn keep-motion';
  orbBtn.id = 'voice-orb-btn';

  var orbAura = document.createElement('span');
  orbAura.className = 'voice-orb-aura';
  orbAura.setAttribute('aria-hidden', 'true');
  orbBtn.appendChild(orbAura);

  var wavesWrap = document.createElement('span');
  wavesWrap.className = 'voice-orb-waves';
  wavesWrap.setAttribute('aria-hidden', 'true');
  for (var barIdx = 0; barIdx < 5; barIdx += 1) {
    var waveBar = document.createElement('span');
    waveBar.className = 'voice-wave-bar';
    wavesWrap.appendChild(waveBar);
  }
  orbBtn.appendChild(wavesWrap);

  var orbTooltip = document.createElement('span');
  orbTooltip.className = 'voice-orb-tooltip';
  orbTooltip.id = 'voice-orb-tooltip';
  orbTooltip.setAttribute('role', 'status');
  orbTooltip.setAttribute('aria-live', 'polite');

  var castVoiceBtn = document.createElement('button');
  castVoiceBtn.type = 'button';
  castVoiceBtn.className = 'voice-cast-chip';
  castVoiceBtn.id = 'voice-cast-btn';
  castVoiceBtn.setAttribute('title', 'Switch natural voice cast: Mix, Man, or Woman');

  var unlockHintBtn = document.createElement('button');
  unlockHintBtn.type = 'button';
  unlockHintBtn.className = 'voice-unlock-pill';
  unlockHintBtn.id = 'voice-unlock-pill';
  unlockHintBtn.textContent = 'Play Voice';
  unlockHintBtn.hidden = true;

  orbDock.appendChild(orbBtn);
  orbDock.appendChild(orbTooltip);
  orbDock.appendChild(castVoiceBtn);
  orbDock.appendChild(unlockHintBtn);

  var headerActionsEl = document.querySelector('.site-header .header-actions');
  if (headerActionsEl) {
    headerActionsEl.appendChild(orbDock);
  } else if (document.body) {
    document.body.appendChild(orbDock);
  }

  function pickHumanVoice() {
    if (!window.speechSynthesis || typeof window.speechSynthesis.getVoices !== 'function') return null;
    var voices = window.speechSynthesis.getVoices() || [];
    var enVoices = voices.filter(function (v) {
      return v.lang && v.lang.toLowerCase().indexOf('en') === 0;
    });
    if (!enVoices.length) return voices[0] || null;
    var scored = enVoices.slice().sort(function (a, b) {
      var score = function (v) {
        var n = (v.name || '').toLowerCase();
        var s = 0;
        if (n.indexOf('online (natural)') !== -1 || n.indexOf('natural') !== -1) s += 12;
        if (n.indexOf('neural') !== -1 || n.indexOf('enhanced') !== -1 || n.indexOf('premium') !== -1) s += 9;
        if (n.indexOf('andrew') !== -1 || n.indexOf('brian') !== -1 || n.indexOf('guy') !== -1 || n.indexOf('ryan') !== -1 || n.indexOf('daniel') !== -1) s += 8;
        if (n.indexOf('ava') !== -1 || n.indexOf('aria') !== -1 || n.indexOf('jenny') !== -1 || n.indexOf('samantha') !== -1 || n.indexOf('google') !== -1) s += 6;
        if (n.indexOf('zira') !== -1 || n.indexOf('hazel') !== -1 || n.indexOf('david') !== -1) s += 2;
        if (n.indexOf('espeak') !== -1 || n.indexOf('robot') !== -1 || n.indexOf('zarvox') !== -1 || n.indexOf('trinoid') !== -1 || n.indexOf('albert') !== -1 || n.indexOf('fred') !== -1) s -= 20;
        if (!v.localService && n.indexOf('natural') !== -1) s += 2;
        return s;
      };
      return score(b) - score(a);
    });
    return scored[0];
  }

  function syncVoiceButton() {
    var activeItem = entries[voiceState.currentIndex];
    var segName = activeItem ? activeItem.segment : 'Quanthreum Overview';
    castVoiceBtn.textContent = CAST_LABELS[voiceState.castMode] || 'Mix';
    castVoiceBtn.setAttribute('aria-label', 'Voice cast: ' + (voiceState.castMode === 'mixed' ? 'Mixed Man and Woman' : voiceState.castMode));
    orbBtn.classList.toggle('is-enabled', voiceState.enabled);
    orbBtn.classList.toggle('is-speaking', voiceState.enabled && voiceState.speaking);
    orbBtn.classList.toggle('is-waiting', voiceState.enabled && voiceState.awaitingUnlock && !voiceState.speaking);
    orbBtn.classList.toggle('is-muted', !voiceState.enabled);
    unlockHintBtn.hidden = !(voiceState.enabled && voiceState.awaitingUnlock && !voiceState.speaking);

    var stateLabel = voiceState.speaking
      ? 'Stop Voice'
      : (activeItem && activeItem.silent
        ? (voiceState.enabled ? 'Signals Audio Armed' : 'Voice Muted · Play')
        : (voiceState.awaitingUnlock ? 'Click to Play Voice' : (voiceState.enabled ? 'Play Voice' : 'Voice Muted · Play')));
    orbTooltip.textContent = stateLabel + ' · ' + segName;
    orbBtn.setAttribute('aria-label', stateLabel + ' — ' + segName);
  }

  function clearUnlockListeners() {
    if (!voiceState.awaitingUnlock) return;
    voiceState.awaitingUnlock = false;
    window.removeEventListener('pointerdown', handleFirstGestureUnlock, true);
    window.removeEventListener('mousedown', handleFirstGestureUnlock, true);
    window.removeEventListener('touchstart', handleFirstGestureUnlock, true);
    window.removeEventListener('click', handleFirstGestureUnlock, true);
    window.removeEventListener('keydown', handleFirstGestureUnlock, true);
    window.removeEventListener('touchend', handleFirstGestureUnlock, true);
    syncVoiceButton();
  }

  function handleFirstGestureUnlock(ev) {
    if (ev && ev.target && (orbBtn.contains(ev.target) || castVoiceBtn.contains(ev.target))) {
      return;
    }
    var cur = entries[voiceState.currentIndex];
    if (cur && cur.silent) {
      clearUnlockListeners();
      return;
    }
    if (voiceState.enabled && !voiceState.speaking) {
      speakEntry(cur);
    }
  }

  function armAutoplayUnlock() {
    if (voiceState.awaitingUnlock || !voiceState.enabled) return;
    voiceState.awaitingUnlock = true;
    window.addEventListener('pointerdown', handleFirstGestureUnlock, { capture: true, passive: true });
    window.addEventListener('mousedown', handleFirstGestureUnlock, { capture: true, passive: true });
    window.addEventListener('touchstart', handleFirstGestureUnlock, { capture: true, passive: true });
    window.addEventListener('click', handleFirstGestureUnlock, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGestureUnlock, { capture: true, passive: true });
    window.addEventListener('touchend', handleFirstGestureUnlock, { capture: true, passive: true });
    syncVoiceButton();
  }

  function stopSpeech() {
    voiceState.runId += 1;
    voiceState.pendingSrc = '';
    clearTimeout(voiceState.clauseTimer);
    voiceState.speaking = false;
    if (voiceState.audio) {
      try {
        voiceState.audio.pause();
        voiceState.audio.currentTime = 0;
      } catch (_) {}
    }
    if (window.speechSynthesis && typeof window.speechSynthesis.cancel === 'function') {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }
    syncVoiceButton();
  }

  function speakFallbackSynthesis(entry, myRunId) {
    if (!entry || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      voiceState.speaking = false;
      syncVoiceButton();
      return;
    }
    var clauses = Array.isArray(entry.clauses) && entry.clauses.length
      ? entry.clauses.slice()
      : [entry.segment + '. ' + entry.info + ' ' + entry.feature];
    var preferred = pickHumanVoice();
    var idx = 0;

    function speakNextClause() {
      if (myRunId !== voiceState.runId || (!voiceState.enabled && !voiceState.speaking)) {
        return;
      }
      if (idx >= clauses.length) {
        voiceState.speaking = false;
        syncVoiceButton();
        return;
      }
      try {
        var utt = new window.SpeechSynthesisUtterance(clauses[idx]);
        if (preferred) utt.voice = preferred;
        utt.rate = idx === 0 ? 0.96 : 0.99;
        utt.pitch = 1.0;
        utt.volume = 0.96;
        utt.onstart = function () {
          if (myRunId !== voiceState.runId) return;
          voiceState.speaking = true;
          syncVoiceButton();
        };
        utt.onend = function () {
          if (myRunId !== voiceState.runId) return;
          idx += 1;
          if (idx < clauses.length) {
            voiceState.clauseTimer = setTimeout(speakNextClause, 95);
          } else {
            voiceState.speaking = false;
            syncVoiceButton();
          }
        };
        utt.onerror = function () {
          if (myRunId !== voiceState.runId) return;
          voiceState.speaking = false;
          syncVoiceButton();
        };
        window.speechSynthesis.speak(utt);
      } catch (_) {
        voiceState.speaking = false;
        syncVoiceButton();
      }
    }

    speakNextClause();
  }

  function speakEntry(entry) {
    if (!entry) return;
    stopSpeech();
    if (entry.silent) {
      clearUnlockListeners();
      warmNextTrack(voiceState.currentIndex);
      syncVoiceButton();
      return;
    }
    var myRunId = voiceState.runId;
    var player = voiceState.audio;
    var audioSrc = resolveAudioSrc(entry);

    if (player && audioSrc) {
      voiceState.pendingSrc = audioSrc;
      var readyUrl = blobUrlCache[audioSrc] || audioSrc;
      try {
        voiceState.speaking = true;
        syncVoiceButton();

        player.onended = function () {
          if (myRunId !== voiceState.runId) return;
          voiceState.speaking = false;
          voiceState.pendingSrc = '';
          syncVoiceButton();
        };
        player.onerror = function () {
          if (myRunId !== voiceState.runId) return;
          voiceState.pendingSrc = '';
          speakFallbackSynthesis(entry, myRunId);
        };

        if (player.src !== readyUrl && player.getAttribute('src') !== readyUrl) {
          player.src = readyUrl;
        }
        var playPromise = player.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(function () {
            if (myRunId !== voiceState.runId) return;
            clearUnlockListeners();
            warmNextTrack(voiceState.currentIndex);
          }).catch(function (err) {
            if (myRunId !== voiceState.runId) return;
            voiceState.pendingSrc = '';
            if (err && err.name === 'NotAllowedError') {
              voiceState.speaking = false;
              armAutoplayUnlock();
              preloadAudio(audioSrc);
            } else {
              speakFallbackSynthesis(entry, myRunId);
            }
          });
        }
        return;
      } catch (_) {}
    }

    voiceState.speaking = true;
    syncVoiceButton();
    speakFallbackSynthesis(entry, myRunId);
  }

  function updateSegmentPrompt(idx, shouldSpeak) {
    var safeIdx = Math.max(0, Math.min(entries.length - 1, Number(idx) || 0));
    var sameSegment = safeIdx === voiceState.currentIndex;
    voiceState.currentIndex = safeIdx;
    var item = entries[safeIdx];
    orbDock.setAttribute('data-active-segment', String(safeIdx));
    syncVoiceButton();
    if (shouldSpeak && voiceState.enabled) {
      if (sameSegment && (voiceState.speaking || voiceState.pendingSrc === resolveAudioSrc(item))) {
        return;
      }
      speakEntry(item);
    } else if (item) {
      preloadAudio(resolveAudioSrc(item));
    }
  }

  if (window.speechSynthesis && typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', pickHumanVoice);
  }

  unlockHintBtn.addEventListener('click', function (ev) {
    ev.stopPropagation();
    clearUnlockListeners();
    voiceState.enabled = true;
    try {
      sessionStorage.setItem('qth_voiceover_on', '1');
    } catch (_) {}
    speakEntry(entries[voiceState.currentIndex]);
  });

  castVoiceBtn.addEventListener('click', function () {
    clearUnlockListeners();
    var nextIdx = (CAST_MODES.indexOf(voiceState.castMode) + 1) % CAST_MODES.length;
    voiceState.castMode = CAST_MODES[nextIdx];
    try {
      sessionStorage.setItem('qth_voice_cast', voiceState.castMode);
    } catch (_) {}
    syncVoiceButton();
    if (voiceState.enabled) {
      speakEntry(entries[voiceState.currentIndex]);
    }
    showToast('Switched voice cast to ' + CAST_LABELS[voiceState.castMode] + '.');
  });

  orbBtn.addEventListener('click', function () {
    clearUnlockListeners();
    if (voiceState.awaitingUnlock && !voiceState.speaking) {
      voiceState.enabled = true;
      speakEntry(entries[voiceState.currentIndex]);
      return;
    }
    voiceState.enabled = !voiceState.enabled;
    try {
      sessionStorage.setItem('qth_voiceover_on', voiceState.enabled ? '1' : '0');
    } catch (_) {}
    if (voiceState.enabled) {
      var activeEntry = entries[voiceState.currentIndex];
      if (activeEntry && activeEntry.silent && entries[1]) {
        var sigEl = document.getElementById('contact-signals');
        if (sigEl && typeof sigEl.scrollIntoView === 'function') {
          sigEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        updateSegmentPrompt(1, true);
        return;
      }
      speakEntry(activeEntry);
    } else {
      stopSpeech();
      showToast('Voice stopped.');
    }
    syncVoiceButton();
  });

  window.addEventListener('qth:chapter-change', function (ev) {
    var detail = ev && ev.detail ? ev.detail : {};
    var nextIdx = Math.max(0, Math.min(entries.length - 1, Number(detail.chapterIndex) || 0));
    if (nextIdx === voiceState.currentIndex && voiceState.speaking) {
      return;
    }
    if (voiceState.awaitingUnlock) {
      voiceState.currentIndex = nextIdx;
      orbDock.setAttribute('data-active-segment', String(nextIdx));
      syncVoiceButton();
      preloadAudio(resolveAudioSrc(entries[nextIdx]));
      return;
    }
    updateSegmentPrompt(nextIdx, true);
  });

  window.addEventListener('qth:motion-toggle', function (ev) {
    if (ev && ev.detail && ev.detail.paused) {
      stopSpeech();
    }
  });

  window.QthNarrator = {
    getCurrent: function () { return entries[voiceState.currentIndex]; },
    getAudioSrc: function () {
      return resolveAudioSrc(entries[voiceState.currentIndex]);
    },
    getCastMode: function () { return voiceState.castMode; },
    isEnabled: function () { return voiceState.enabled; },
    isSpeaking: function () { return voiceState.speaking; },
    isWaitingUnlock: function () { return voiceState.awaitingUnlock; },
    entriesCount: entries.length
  };

  if (entries[0]) {
    preloadAudio(resolveAudioSrc(entries[0]));
  }
  syncVoiceButton();
  speakEntry(entries[0]);
})();
