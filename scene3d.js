(function () {
  'use strict';

  var prefersReduced = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  var storedTheme = 'dark';
  try {
    var saved = localStorage.getItem('quanthreum_theme');
    if (saved === 'light' || saved === 'dark') storedTheme = saved;
  } catch (_) {
    // Ignore storage restriction under file origin
  }

  var bodyDataset = document.body ? document.body.dataset : {};
  var pageName = bodyDataset.page || 'overview';
  var sceneMode = pageName === 'roadmap'
    ? 'roadmap'
    : (pageName === 'whitepaper' ? 'whitepaper' : (pageName === 'compare' ? 'compare' : (pageName === 'contact' ? 'contact' : 'overview')));
  var isOverviewPage = bodyDataset.overview !== '0';
  var isRoadmapScroll = sceneMode === 'roadmap';
  var baseStation = Math.max(0, Math.min(5, Number(bodyDataset.baseStation || 0)));

  var state = {
    chapter: baseStation,
    scrollProgress: isOverviewPage ? 0 : baseStation / 4,
    targetScrollProgress: isOverviewPage ? 0 : baseStation / 4,
    orbitMode: !isOverviewPage,
    motionPaused: prefersReduced,
    lightTheme: storedTheme === 'light',
    dragYaw: 0,
    dragPitch: 0,
    zoomScale: 1.0,
    qubits: 2048,
    burstTimer: 0,
    pulseTimer: 0,
    explode: 0.4,
    activeLayer: 'all',
    selectedPillar: 0,
    selectedPhase: 0,
    nibbles: new Array(67),
    hoveredTarget: null,
    webglReady: false
  };

  var stationNames = sceneMode === 'roadmap'
    ? [
      'Q4 2026 · Mainnet Genesis',
      'Q3-Q4 2027 · Exchange Listings',
      'Q1-Q2 2028 · Layer 2 Rollups',
      'Q4 2028 · Layer 3 App-Shards',
      '2029 · Quantum Bridges',
      '2029-2030+ · Horizon Governance'
    ]
    : sceneMode === 'whitepaper'
      ? [
        'Section 01 · Protocol Abstract',
        'Section 02 · Security Agility',
        'Section 03 · Proof Folding & Ledger',
        'Section 04 · Decentralized Mesh & Self-Healing',
        'Section 05 · Validators & Cold Safe Vaults',
        'Section 06 · Monetary Policy & Allocation'
      ]
      : [
        '01 · Decentralized Core',
        '02 · Quantum Threat Simulator',
        '03 · Hash Signature Engine',
        '04 · Execution Tiers & Vaults',
        '05 · Roadmap & Genesis'
      ];

  // Deterministic 256-bit offline sponge fallback
  function sponge256Hex(message) {
    var text = String(message || 'QTH');
    var s = [
      0x9e3779b9 | 0, 0x85ebca6b | 0, 0xc2b2ae35 | 0, 0x27d4eb2f | 0,
      0x165667b1 | 0, 0xd3a2646c | 0, 0xfd7046c5 | 0, 0xb55a4f09 | 0
    ];
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      s[0] = Math.imul(s[0] ^ c, 0x85ebca6b);
      s[1] = Math.imul(s[1] + s[0] + i, 0xc2b2ae35);
      s[2] = Math.imul(((s[2] << 7) | (s[2] >>> 25)) ^ s[1], 0x27d4eb2f);
      s[3] = Math.imul(s[3] ^ s[2] ^ (c << 3), 0x165667b1);
      s[4] = Math.imul(s[4] + s[3], 0x9e3779b9);
      s[5] = ((s[5] << 11) | (s[5] >>> 21)) ^ s[4];
      s[6] = Math.imul(s[6] ^ s[5], 0xfd7046c5);
      s[7] = Math.imul(s[7] + s[6] + c, 0xb55a4f09);
    }
    for (var r = 0; r < 12; r++) {
      s[0] ^= s[4] + r;
      s[1] = Math.imul(s[1] ^ s[5], 0x85ebca6b);
      s[2] ^= (s[1] << 13) | (s[1] >>> 19);
      s[3] = Math.imul(s[3] + s[2], 0xc2b2ae35);
      s[4] ^= (s[3] << 9) | (s[3] >>> 23);
      s[5] = Math.imul(s[5] + s[4], 0x27d4eb2f);
      s[6] ^= s[0] ^ s[5];
      s[7] = Math.imul(s[7] ^ s[6], 0x165667b1);
    }
    var out = '';
    for (var w = 0; w < 8; w++) {
      out += (s[w] >>> 0).toString(16).padStart(8, '0');
    }
    return out;
  }

  function applyHashToNibbles(hashHex) {
    var hex = (hashHex && hashHex.length >= 64) ? hashHex : sponge256Hex('QTH');
    var checksum = 0;
    for (var i = 0; i < 64; i++) {
      var val = parseInt(hex[i], 16) || 0;
      state.nibbles[i] = val;
      checksum += 15 - val;
    }
    var c0 = (checksum >>> 8) & 0x0f;
    var c1 = (checksum >>> 4) & 0x0f;
    var c2 = checksum & 0x0f;
    state.nibbles[64] = c0;
    state.nibbles[65] = c1;
    state.nibbles[66] = c2;
    return {
      hex: hex.slice(0, 64),
      checksumHex: c0.toString(16) + c1.toString(16) + c2.toString(16),
      checksum: checksum
    };
  }

  window.QthCrypto = {
    sponge256Hex: sponge256Hex,
    digestHex: async function (payload) {
      var text = String(payload || 'Quanthreum Genesis');
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        try {
          var buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
          return Array.from(new Uint8Array(buf)).map(function (b) {
            return b.toString(16).padStart(2, '0');
          }).join('');
        } catch (_) {
          return sponge256Hex(text);
        }
      }
      return sponge256Hex(text);
    }
  };

  // DOM References
  var canvas = document.getElementById('qth-webgl-canvas');
  var calloutEl = document.getElementById('qth-3d-callout');
  var fallbackEl = document.getElementById('qth-webgl-fallback');
  var spineBarEl = document.getElementById('scroll-spine-bar');

  var orbitBtn = document.getElementById('orbit-mode-btn');
  var pauseBtn = document.getElementById('pause-motion-btn');
  var themeBtn = document.getElementById('theme-toggle-btn');
  var toggleTourEndBtn = document.getElementById('toggle-tour-btn-end');

  var heroPulseBtn = document.getElementById('hero-pulse-btn');
  var qubitSlider = document.getElementById('shor-qubits');
  var qubitValEl = document.getElementById('shor-qubits-val');
  var legacyBox = document.getElementById('legacy-status-box');
  var legacyBadge = document.getElementById('legacy-status-badge');
  var legacyDesc = document.getElementById('legacy-status-desc');
  var legacyTimeEl = document.getElementById('legacy-crack-time');
  var legacyPctEl = document.getElementById('legacy-sec-pct');
  var fireBurstBtn = document.getElementById('fire-burst-btn');

  var wotInput = document.getElementById('wot-input');
  var wotComputeBtn = document.getElementById('wot-compute-btn');
  var wotAnimateBtn = document.getElementById('wot-animate-btn');
  var wotDigestEl = document.getElementById('wot-digest-hex');
  var wotChecksumEl = document.getElementById('wot-checksum-hex');
  var wotPillarEl = document.getElementById('wot-selected-pillar');

  var explodeSlider = document.getElementById('layer-explode');
  var explodeValEl = document.getElementById('layer-explode-val');

  var nodesSlider = document.getElementById('validatorNodesSlider');
  var nodesLabelEl = document.getElementById('nodesCountLabel');
  var calcStakedEl = document.getElementById('calcStakedGrant');
  var calcPerBlockEl = document.getElementById('calcPerBlock');
  var calcDailyEl = document.getElementById('calcDailyYield');

  var navLinks = Array.prototype.slice.call(document.querySelectorAll('[data-nav-chapter]'));
  var layerBtns = Array.prototype.slice.call(document.querySelectorAll('[data-layer]'));
  var presetBtns = Array.prototype.slice.call(document.querySelectorAll('[data-wot-preset]'));
  var phaseBtns = Array.prototype.slice.call(document.querySelectorAll('[data-roadmap-phase]'));
  var chapters = Array.prototype.slice.call(document.querySelectorAll('.chapter, [data-chapter]'));

  function syncPauseUI() {
    if (document.body) {
      document.body.classList.toggle('is-motion-paused', state.motionPaused);
    }
    window.dispatchEvent(new CustomEvent('qth:motion-toggle', { detail: { paused: state.motionPaused } }));
    if (!pauseBtn) return;
    pauseBtn.setAttribute('aria-pressed', String(state.motionPaused));
    pauseBtn.textContent = state.motionPaused ? 'Play' : 'Pause';
  }

  function syncOrbitUI() {
    var label = state.orbitMode ? 'Orbit Lock' : 'Orbit';
    if (orbitBtn) {
      orbitBtn.setAttribute('aria-pressed', String(state.orbitMode));
      orbitBtn.textContent = label;
    }
    if (toggleTourEndBtn) {
      toggleTourEndBtn.setAttribute('aria-pressed', String(state.orbitMode));
      toggleTourEndBtn.textContent = state.orbitMode ? 'Return to Scroll Tour' : 'Switch Orbit Mode';
    }
  }

  function syncShorUI() {
    var q = state.qubits;
    if (qubitValEl) {
      qubitValEl.textContent = q.toLocaleString('en-US') + ' Qubits';
    }
    var secPct = 94;
    var timeEst = '~14.2 years';
    var badgeText = 'Low risk';
    var descText = 'Shor algorithm requires thousands of fault-tolerant logical qubits at low entanglement.';

    if (q < 300) {
      secPct = 94;
      timeEst = '~14.2 years';
      badgeText = 'Low risk';
    } else if (q < 800) {
      secPct = 78;
      timeEst = '~6.2 months';
      badgeText = 'Moderate';
      descText = 'Coherence times reaching fault-tolerance threshold. Exposed ECDSA keys enter risk territory.';
    } else if (q < 1500) {
      secPct = 42;
      timeEst = '~11.8 days';
      badgeText = 'High risk';
      descText = 'Quantum period-finding factorizes 256-bit elliptic curve order in days.';
    } else if (q < 3000) {
      secPct = 12;
      timeEst = '~18.4 minutes';
      badgeText = 'Vulnerable';
      descText = 'Shor algorithm factorizes secp256k1 private keys in minutes O((log N)^3).';
    } else {
      secPct = 0;
      timeEst = '~4.1 minutes';
      badgeText = 'Critical break';
      descText = 'Complete collapse: 4,096 logical qubits shatter discrete log and factorization.';
    }

    if (legacyBadge) legacyBadge.textContent = badgeText;
    if (legacyPctEl) legacyPctEl.textContent = secPct + '% secure';
    if (legacyTimeEl) legacyTimeEl.textContent = timeEst;
    if (legacyDesc) legacyDesc.textContent = descText;
    if (legacyBox) {
      legacyBox.className = secPct > 50 ? 'status-box' : 'status-box status-box--threat';
    }
  }

  function updateSelectedPillarText() {
    if (!wotPillarEl) return;
    var idx = state.selectedPillar;
    var nib = state.nibbles[idx] || 0;
    var role = idx >= 64 ? 'Checksum' : 'Digest';
    var depth = 15 - nib;
    wotPillarEl.textContent =
      'Segment #' + String(idx + 1).padStart(2, '0') + ' (' + role + ') · Value ' +
      nib + ' (0x' + nib.toString(16).toUpperCase() + ') · H^' + depth;
  }

  async function syncWinternitzUI() {
    var payload = wotInput ? wotInput.value : 'Transfer 50.00 Quanthreum to Cold Vault… [Verified]';
    var hashHex = await window.QthCrypto.digestHex(payload);
    var res = applyHashToNibbles(hashHex);
    if (wotDigestEl) wotDigestEl.textContent = '0x' + res.hex;
    if (wotChecksumEl) {
      wotChecksumEl.textContent = 'C = ' + res.checksum + ' (0x' + res.checksumHex + ') · Verified Hash Proof';
    }
    updateSelectedPillarText();
  }

  function syncStakingCalcUI() {
    if (!nodesSlider) return;
    var n = Math.max(1, parseInt(nodesSlider.value, 10) || 1);
    var stakedQuanthreum = n * 10000;
    var perBlock = (n * 0.004513888).toFixed(6);
    var dailyYield = (n * 130).toFixed(2);
    if (nodesLabelEl) nodesLabelEl.textContent = n + (n > 1 ? ' Nodes' : ' Node');
    if (calcStakedEl) calcStakedEl.textContent = stakedQuanthreum.toLocaleString('en-US') + ' Quanthreum';
    if (calcPerBlockEl) calcPerBlockEl.textContent = '+' + perBlock + ' / block';
    if (calcDailyEl) calcDailyEl.textContent = 'Up to ' + dailyYield + ' / day';
  }

  function syncLayerUI() {
    layerBtns.forEach(function (btn) {
      var match = btn.getAttribute('data-layer') === state.activeLayer;
      btn.setAttribute('aria-pressed', String(match));
    });
  }

  function syncPhaseUI() {
    phaseBtns.forEach(function (btn) {
      var match = Number(btn.getAttribute('data-roadmap-phase')) === state.selectedPhase;
      btn.setAttribute('aria-pressed', String(match));
      var row = btn.closest('.roadmap-phase-row');
      if (row) row.classList.toggle('is-active', match);
    });
  }

  function formatCountdown(targetUtcMs, prefix) {
    var diff = Math.max(0, targetUtcMs - Date.now());
    var d = Math.floor(diff / 86400000);
    var h = Math.floor((diff % 86400000) / 3600000);
    var m = Math.floor((diff % 3600000) / 60000);
    var s = Math.floor((diff % 60000) / 1000);
    var elD = document.getElementById(prefix + 'days');
    var elH = document.getElementById(prefix + 'hours');
    var elM = document.getElementById(prefix + 'mins');
    var elS = document.getElementById(prefix + 'secs');
    if (elD) elD.textContent = String(d).padStart(2, '0');
    if (elH) elH.textContent = String(h).padStart(2, '0');
    if (elM) elM.textContent = String(m).padStart(2, '0');
    if (elS) elS.textContent = String(s).padStart(2, '0');
  }

  function syncCountdowns() {
    var onboardingStartUtc = Date.UTC(2026, 11, 20, 0, 0, 0);
    var genesisBlockUtc = Date.UTC(2027, 0, 2, 0, 0, 0);
    var nowMs = Date.now();
    var phaseTitleEl = document.getElementById('cd-stage-title');
    var phaseLabelEl = document.getElementById('cd-stage-label');
    var phaseBodyEl = document.getElementById('cd-stage-body');
    var timerEl = document.getElementById('cd-timer-grid');

    if (nowMs < onboardingStartUtc) {
      if (phaseLabelEl) phaseLabelEl.textContent = 'Station 05 · Mainnet Validator Onboarding';
      if (phaseTitleEl) phaseTitleEl.textContent = phaseTitleEl.getAttribute('data-pre-title') || 'Mainnet Onboarding: Dec 20, 2026';
      if (phaseBodyEl) phaseBodyEl.textContent = phaseBodyEl.getAttribute('data-pre-body') || phaseBodyEl.textContent;
      if (timerEl) timerEl.setAttribute('aria-label', 'Mainnet validator onboarding countdown');
      formatCountdown(onboardingStartUtc, 'cd-');
    } else if (nowMs < genesisBlockUtc) {
      if (phaseLabelEl) phaseLabelEl.textContent = 'Station 05 · Mainnet Validator Onboarding Live';
      if (phaseTitleEl) phaseTitleEl.textContent = phaseTitleEl.getAttribute('data-mid-title') || 'Genesis Block: Jan 2, 2027';
      if (phaseBodyEl) phaseBodyEl.textContent = phaseBodyEl.getAttribute('data-mid-body') || phaseBodyEl.textContent;
      if (timerEl) timerEl.setAttribute('aria-label', 'Mainnet Genesis block creation countdown');
      formatCountdown(genesisBlockUtc, 'cd-');
    } else {
      if (phaseLabelEl) phaseLabelEl.textContent = 'Station 05 · Pre-Mainnet Launch';
      if (phaseTitleEl) phaseTitleEl.textContent = phaseTitleEl.getAttribute('data-post-title') || 'Pre-Mainnet Launch · Live';
      if (phaseBodyEl) phaseBodyEl.textContent = phaseBodyEl.getAttribute('data-post-body') || 'Genesis countdown complete. Pre-Mainnet Launch is active now.';
      if (timerEl) timerEl.setAttribute('aria-label', 'Pre-Mainnet Launch active');
      formatCountdown(genesisBlockUtc, 'cd-');
    }
    formatCountdown(Date.UTC(2030, 0, 1, 0, 0, 0), 'y2q-');
  }

  applyHashToNibbles(sponge256Hex('QTH'));
  syncPauseUI();
  syncOrbitUI();
  syncShorUI();
  syncWinternitzUI();
  syncStakingCalcUI();
  syncLayerUI();
  syncPhaseUI();
  syncCountdowns();
  setInterval(syncCountdowns, 1000);

  if (state.lightTheme) {
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
  }

  function updateScrollTarget() {
    var doc = document.documentElement;
    var maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    var p = Math.min(1, Math.max(0, window.scrollY / maxScroll));

    if (spineBarEl) {
      spineBarEl.style.setProperty('--scroll-progress', String(Math.max(0.04, p)));
    }

    if (!isOverviewPage) {
      state.targetScrollProgress = Math.max(0, Math.min(1, (baseStation / 4) + (p - 0.5) * 0.14));
      return;
    }

    state.targetScrollProgress = p;
    var activeCh = 0;
    var mid = window.scrollY + window.innerHeight * 0.45;
    for (var i = 0; i < chapters.length; i++) {
      var top = chapters[i].offsetTop;
      var h = chapters[i].offsetHeight;
      if (mid >= top && mid <= top + h) {
        activeCh = i;
        break;
      }
      if (mid > top) activeCh = i;
    }

    if (activeCh !== state.chapter) {
      state.chapter = activeCh;
      var chEl = chapters[activeCh];
      if (isRoadmapScroll) {
        state.selectedPhase = activeCh;
        syncPhaseUI();
      }
      navLinks.forEach(function (link) {
        var idx = Number(link.getAttribute('data-nav-chapter'));
        if (idx === activeCh) {
          link.classList.add('is-active');
        } else {
          link.classList.remove('is-active');
        }
      });
      window.dispatchEvent(new CustomEvent('qth:chapter-change', {
        detail: {
          page: pageName,
          chapterIndex: activeCh,
          chapterId: chEl ? chEl.id : ''
        }
      }));
    }
  }

  window.addEventListener('scroll', updateScrollTarget, { passive: true });
  window.addEventListener('resize', updateScrollTarget, { passive: true });
  updateScrollTarget();

  if (typeof window.THREE === 'undefined' || !canvas) {
    if (fallbackEl) fallbackEl.hidden = false;
    return;
  }

  var THREE = window.THREE;
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    if (fallbackEl) fallbackEl.hidden = false;
    return;
  }

  state.webglReady = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  var scene = new THREE.Scene();
  var fog = new THREE.FogExp2(0x110e0c, 0.0155);
  scene.fog = fog;

  var camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 260);
  camera.position.set(0.6, 2.2, 11.4);

  var ambientLight = new THREE.AmbientLight(0xf3e8d6, 0.72);
  scene.add(ambientLight);

  var keyLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
  keyLight.position.set(16, 24, 18);
  scene.add(keyLight);

  // Offline Procedural Textures
  function makeGlowTexture() {
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,248,235,1)');
    g.addColorStop(0.32, 'rgba(218,175,98,0.56)');
    g.addColorStop(0.72, 'rgba(130,175,158,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function makeBrandLogoTexture() {
    var img = new Image();
    var tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    img.onload = function () {
      tex.needsUpdate = true;
    };
    img.src = window.QTH_EXACT_LOGO_URI || './logo.png';
    return tex;
  }

  var glowTex = makeGlowTexture();
  var brandTex = makeBrandLogoTexture();

  // Hand-Crafted Artisan PBR Materials (Brass, Celadon Patina, Prussian Slate, Terracotta, Basalt)
  var matCeladon = new THREE.MeshPhysicalMaterial({
    color: 0x459e85,
    emissive: 0x12382e,
    emissiveIntensity: 0.72,
    metalness: 0.7,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1
  });

  var matCoreWire = new THREE.MeshBasicMaterial({
    color: 0xe6bf74,
    wireframe: true,
    transparent: true,
    opacity: 0.28
  });

  var matBrass = new THREE.MeshStandardMaterial({
    color: 0xd4a656,
    emissive: 0x47330e,
    emissiveIntensity: 0.45,
    metalness: 0.88,
    roughness: 0.22
  });

  var matMetalSlate = new THREE.MeshStandardMaterial({
    color: 0x24201c,
    metalness: 0.78,
    roughness: 0.34
  });

  var matGlassDome = new THREE.MeshPhysicalMaterial({
    color: 0x4c9e87,
    emissive: 0x16382f,
    emissiveIntensity: 0.38,
    metalness: 0.12,
    roughness: 0.12,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1.0,
    side: THREE.DoubleSide
  });

  var matThreatKnot = new THREE.MeshStandardMaterial({
    color: 0xc94238,
    emissive: 0x57120e,
    emissiveIntensity: 0.78,
    metalness: 0.62,
    roughness: 0.26
  });

  var matPhoton = new THREE.MeshBasicMaterial({
    color: 0xe86c61
  });

  var matPrussian = new THREE.MeshPhysicalMaterial({
    color: 0x628ec9,
    emissive: 0x162b4d,
    emissiveIntensity: 0.55,
    metalness: 0.72,
    roughness: 0.2,
    clearcoat: 0.85
  });

  var matCopper = new THREE.MeshStandardMaterial({
    color: 0xd67c52,
    emissive: 0x592610,
    emissiveIntensity: 0.58,
    metalness: 0.82,
    roughness: 0.24
  });

  var matLogoDisc = new THREE.MeshStandardMaterial({
    map: brandTex,
    emissiveMap: brandTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.28,
    metalness: 0.35,
    roughness: 0.25,
    transparent: true,
    alphaTest: 0.14
  });

  var floorGroup = new THREE.Group();
  var gridMain = new THREE.GridHelper(220, 88, 0x594a38, 0x1f1b17);
  gridMain.position.set(0, -3.4, sceneMode === 'whitepaper' ? 0 : -55);
  var gridLight = new THREE.GridHelper(220, 88, 0x8c775c, 0xded6c8);
  gridLight.position.set(0, -3.4, sceneMode === 'whitepaper' ? 0 : -55);
  gridLight.visible = false;
  floorGroup.add(gridMain);
  floorGroup.add(gridLight);
  scene.add(floorGroup);

  var particleCount = 900;
  var pPos = new Float32Array(particleCount * 3);
  for (var pt = 0; pt < particleCount; pt++) {
    if (sceneMode === 'whitepaper') {
      pPos[pt * 3] = (Math.random() - 0.5) * 90;
      pPos[pt * 3 + 1] = Math.random() * 20 - 3;
      pPos[pt * 3 + 2] = (Math.random() - 0.5) * 90;
    } else if (sceneMode === 'roadmap') {
      pPos[pt * 3] = (Math.random() - 0.5) * 62;
      pPos[pt * 3 + 1] = Math.random() * 34 - 3;
      pPos[pt * 3 + 2] = 16 - Math.random() * 148;
    } else {
      pPos[pt * 3] = (Math.random() - 0.5) * 62;
      pPos[pt * 3 + 1] = Math.random() * 20 - 4;
      pPos[pt * 3 + 2] = 16 - Math.random() * 145;
    }
  }
  var pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  var pMat = new THREE.PointsMaterial({
    size: 0.42,
    map: glowTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xe2bc72
  });
  var starField = new THREE.Points(pGeo, pMat);
  scene.add(starField);

  var pickables = [];
  function registerPickable(mesh, label, actionType, actionPayload) {
    mesh.userData.pickLabel = label;
    mesh.userData.actionType = actionType;
    mesh.userData.actionPayload = actionPayload;
    pickables.push(mesh);
  }

  function buildLogoMedallion(radius, label) {
    var grp = new THREE.Group();
    var bezel = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.068, 12, 6), matBrass);
    bezel.rotation.z = Math.PI / 6;
    grp.add(bezel);

    var backing = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius * 0.92, 0.14, 6), matMetalSlate);
    backing.rotation.x = Math.PI * 0.5;
    grp.add(backing);

    var faceGeo = new THREE.PlaneGeometry(radius * 1.98, radius * 1.98);
    var front = new THREE.Mesh(faceGeo, matLogoDisc);
    front.position.z = 0.08;
    registerPickable(front, label, 'pulse', 0);
    grp.add(front);

    var back = new THREE.Mesh(faceGeo, matLogoDisc);
    back.position.z = -0.08;
    back.rotation.y = Math.PI;
    registerPickable(back, label, 'pulse', 0);
    grp.add(back);
    return grp;
  }

  // =========================================================================
  // WORLD 1: OVERVIEW & START (5-Station Protocol Corridor)
  // =========================================================================
  function buildOverviewWorld() {
    var lBrass = new THREE.PointLight(0xd9a84e, 3.8, 70, 1.4);
    lBrass.position.set(4, 5, 6);
    scene.add(lBrass);
    var lSlate = new THREE.PointLight(0x638ec9, 3.0, 72, 1.4);
    lSlate.position.set(-14, 6, -54);
    scene.add(lSlate);
    var lThreat = new THREE.PointLight(0xd9483b, 3.6, 48, 1.5);
    lThreat.position.set(-13, 3, -24);
    scene.add(lThreat);
    var lCopper = new THREE.PointLight(0xc97349, 3.4, 72, 1.4);
    lCopper.position.set(-6, 5, -90);
    scene.add(lCopper);

    var corridorCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(3.4, -2.5, 0),
      new THREE.Vector3(-4.0, -2.6, -15),
      new THREE.Vector3(-10.0, -2.4, -28),
      new THREE.Vector3(0.0, -2.5, -42),
      new THREE.Vector3(9.5, -2.4, -56),
      new THREE.Vector3(1.0, -2.6, -70),
      new THREE.Vector3(-9.0, -2.4, -84),
      new THREE.Vector3(-3.0, -2.5, -100),
      new THREE.Vector3(0.0, -2.2, -114)
    ]);

    var corridorTube = new THREE.Mesh(
      new THREE.TubeGeometry(corridorCurve, 140, 0.08, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xc99c4e, transparent: true, opacity: 0.34 })
    );
    scene.add(corridorTube);

    var spinePulses = [];
    var pulseGeo = new THREE.SphereGeometry(0.18, 12, 12);
    for (var sp = 0; sp < 14; sp++) {
      var pulseMesh = new THREE.Mesh(
        pulseGeo,
        new THREE.MeshBasicMaterial({ color: sp % 3 === 0 ? 0x628ec9 : 0xe3b868 })
      );
      pulseMesh.userData.offset = sp / 14;
      scene.add(pulseMesh);
      spinePulses.push(pulseMesh);
    }

    // Station 0: Quantum Shield Core
    var st0Center = new THREE.Vector3(3.4, 1.2, 0);
    var st0Group = new THREE.Group();
    st0Group.position.copy(st0Center);
    scene.add(st0Group);

    var coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 0), matCeladon);
    registerPickable(coreMesh, 'Quanthreum Mesh · 3s Block Cadence', 'chapter', 0);
    st0Group.add(coreMesh);

    var coreLogoMedallion = buildLogoMedallion(1.18, 'Quanthreum Official Emblem · Click to Pulse');
    coreLogoMedallion.position.set(2.9, 2.35, 2.55);
    st0Group.add(coreLogoMedallion);

    var coreShellWire = new THREE.Mesh(new THREE.IcosahedronGeometry(2.15, 1), matCoreWire);
    st0Group.add(coreShellWire);

    var shieldBubble = new THREE.Mesh(new THREE.IcosahedronGeometry(3.65, 2), matGlassDome);
    registerPickable(shieldBubble, 'Quantum-Safe Outer Shield · Click to Pulse', 'pulse', 0);
    st0Group.add(shieldBubble);

    var gimbalRings = [];
    var ringRadii = [2.35, 2.85, 3.35];
    var ringTilts = [[0.5, 0.2, 0], [-0.6, 0.9, 0.25], [1.05, -0.35, 0.5]];
    for (var rg = 0; rg < 3; rg++) {
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(ringRadii[rg], 0.055, 14, 64),
        rg === 1 ? matPrussian : matBrass
      );
      ring.rotation.set(ringTilts[rg][0], ringTilts[rg][1], ringTilts[rg][2]);
      st0Group.add(ring);
      gimbalRings.push(ring);
    }

    var validatorSats = [];
    for (var vs = 0; vs < 4; vs++) {
      var sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), matBrass);
      registerPickable(sat, 'Consensus Validator Node #' + (vs + 1), 'pulse', vs);
      st0Group.add(sat);
      validatorSats.push(sat);
    }

    // Station 1: Shor Attack Tunnel
    var st1Center = new THREE.Vector3(-10.0, 1.0, -28);
    var st1Group = new THREE.Group();
    st1Group.position.copy(st1Center);
    scene.add(st1Group);

    var cannonGroup = new THREE.Group();
    cannonGroup.position.set(-4.0, 0.2, 0.8);
    for (var cc = 0; cc < 3; cc++) {
      var coil = new THREE.Mesh(new THREE.TorusGeometry(0.85 - cc * 0.16, 0.06, 12, 36), matThreatKnot);
      coil.rotation.y = Math.PI * 0.48;
      coil.position.x = cc * 0.52;
      cannonGroup.add(coil);
    }
    st1Group.add(cannonGroup);

    var legacyKnot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.95, 0.24, 96, 16, 2, 3), matThreatKnot);
    legacyKnot.position.set(-1.3, 0.25, 0.4);
    registerPickable(legacyKnot, 'secp256k1 Curve · Vulnerable to Shor Period-Finding', 'burst', 1);
    st1Group.add(legacyKnot);

    var fractureShards = [];
    var shardGeo = new THREE.TetrahedronGeometry(0.18, 0);
    for (var fs = 0; fs < 18; fs++) {
      var sh = new THREE.Mesh(shardGeo, matThreatKnot);
      sh.userData.dir = new THREE.Vector3(Math.cos(fs * 2.1), Math.sin(fs * 1.37) * 0.8, Math.sin(fs * 2.1)).normalize();
      st1Group.add(sh);
      fractureShards.push(sh);
    }

    var defenseDomeGroup = new THREE.Group();
    defenseDomeGroup.position.set(2.4, 0.15, -0.3);
    var shieldPlate = new THREE.Mesh(new THREE.IcosahedronGeometry(2.05, 1), matGlassDome);
    shieldPlate.scale.set(0.45, 1.25, 1.15);
    registerPickable(shieldPlate, 'Quanthreum Symmetric Shield · Deflects Quantum Attack', 'burst', 1);
    defenseDomeGroup.add(shieldPlate);
    var shieldRib = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.06, 12, 48), matBrass);
    shieldRib.rotation.y = Math.PI * 0.5;
    defenseDomeGroup.add(shieldRib);
    st1Group.add(defenseDomeGroup);

    var photons = [];
    var photonGeo = new THREE.SphereGeometry(0.095, 8, 8);
    for (var ph = 0; ph < 22; ph++) {
      var beam = new THREE.Mesh(photonGeo, matPhoton);
      beam.userData.phase = ph / 22;
      beam.userData.spreadY = ((ph % 5) - 2) * 0.34;
      beam.userData.spreadZ = (((ph * 3) % 5) - 2) * 0.32;
      st1Group.add(beam);
      photons.push(beam);
    }

    var shockwaves = [];
    for (var sw = 0; sw < 3; sw++) {
      var swRing = new THREE.Mesh(
        new THREE.RingGeometry(0.2, 0.32, 32),
        new THREE.MeshBasicMaterial({ color: 0xe6bf74, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
      );
      swRing.position.set(1.55, 0.15, -0.2);
      swRing.rotation.y = Math.PI * 0.5;
      swRing.userData.phase = sw / 3;
      st1Group.add(swRing);
      shockwaves.push(swRing);
    }

    // Station 2: 67-Chain Winternitz Amphitheater
    var st2Center = new THREE.Vector3(9.5, 0.8, -56);
    var st2Group = new THREE.Group();
    st2Group.position.copy(st2Center);
    scene.add(st2Group);

    var amphBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.35, 48), matMetalSlate);
    amphBase.position.y = -1.6;
    st2Group.add(amphBase);
    var amphRim = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.05, 10, 64), matBrass);
    amphRim.rotation.x = Math.PI * 0.5;
    amphRim.position.y = -1.42;
    st2Group.add(amphRim);

    var pillarMeshes = [];
    var pillarGeo = new THREE.BoxGeometry(0.28, 1.0, 0.28);
    pillarGeo.translate(0, 0.5, 0);
    for (var pIdx = 0; pIdx < 67; pIdx++) {
      var frac = pIdx / 66;
      var angle = frac * Math.PI * 4.4;
      var radius = 1.15 + frac * 2.95;
      var isChecksum = pIdx >= 64;
      var pillar = new THREE.Mesh(pillarGeo, (isChecksum ? matCopper : matBrass).clone());
      pillar.position.set(Math.cos(angle) * radius, -1.42, Math.sin(angle) * radius);
      pillar.rotation.y = -angle;
      pillar.scale.y = 0.6 + (state.nibbles[pIdx] || 1) * 0.18;
      registerPickable(
        pillar,
        'Hash Segment #' + String(pIdx + 1).padStart(2, '0') + (isChecksum ? ' (Checksum)' : ''),
        'pillar',
        pIdx
      );
      st2Group.add(pillar);
      pillarMeshes.push(pillar);
    }

    // Station 3: L1-L3 Architecture & Dual-Key Cold Vault
    var st3Center = new THREE.Vector3(-9.0, 1.0, -84);
    var st3Group = new THREE.Group();
    st3Group.position.copy(st3Center);
    scene.add(st3Group);

    var layerConfigs = [
      { key: 'l1', yBase: -0.9, size: 4.1, height: 0.36, mat: matCeladon.clone(), label: 'L1 · Decentralized Peer Mesh (~1,000 TPS)' },
      { key: 'l2', yBase: 0.15, size: 3.4, height: 0.30, mat: matPrussian.clone(), label: 'L2 · Proof Rollup Tier (20,000+ TPS)' },
      { key: 'l3', yBase: 1.15, size: 2.7, height: 0.26, mat: matCopper.clone(), label: 'L3 · Execution App-Shards (100,000+ TPS)' }
    ];
    var layerPlates = [];
    for (var lc = 0; lc < layerConfigs.length; lc++) {
      var cfg = layerConfigs[lc];
      var plateGroup = new THREE.Group();
      plateGroup.position.y = cfg.yBase;
      var slab = new THREE.Mesh(new THREE.BoxGeometry(cfg.size, cfg.height, cfg.size), cfg.mat);
      registerPickable(slab, cfg.label, 'layer', cfg.key);
      plateGroup.add(slab);
      plateGroup.add(new THREE.Mesh(new THREE.BoxGeometry(cfg.size + 0.14, cfg.height + 0.08, cfg.size + 0.14), matCoreWire));
      st3Group.add(plateGroup);
      layerPlates.push({ key: cfg.key, group: plateGroup, slab: slab, mat: cfg.mat, baseEmissive: cfg.mat.emissiveIntensity, index: lc });
    }

    var opticalPackets = [];
    var packetGeo = new THREE.BoxGeometry(0.18, 0.28, 0.18);
    for (var op = 0; op < 9; op++) {
      var pkt = new THREE.Mesh(packetGeo, op % 2 === 0 ? matPrussian : matBrass);
      var pAngle = (op / 9) * Math.PI * 2;
      pkt.position.x = Math.cos(pAngle) * 1.1;
      pkt.position.z = Math.sin(pAngle) * 1.1;
      pkt.userData.phase = op / 9;
      st3Group.add(pkt);
      opticalPackets.push(pkt);
    }

    var vaultOrbitGroup = new THREE.Group();
    vaultOrbitGroup.rotation.set(0.32, 0.15, -0.22);
    vaultOrbitGroup.add(new THREE.Mesh(new THREE.TorusGeometry(3.65, 0.045, 10, 64), matBrass));
    var depKeyMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), matBrass);
    registerPickable(depKeyMesh, 'Cold Safe Vault · Offline Principal Custody', 'chapter', 3);
    vaultOrbitGroup.add(depKeyMesh);
    var valKeyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), matCeladon);
    registerPickable(valKeyMesh, 'Validator Attestation Key (10,000 Quanthreum Bond)', 'chapter', 3);
    vaultOrbitGroup.add(valKeyMesh);
    st3Group.add(vaultOrbitGroup);

    // Station 4: Stargate Portal & Emblem
    var st4Center = new THREE.Vector3(2.4, 2.2, -114);
    var st4Group = new THREE.Group();
    st4Group.position.copy(st4Center);
    scene.add(st4Group);

    var portalOuter = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.13, 18, 84), matBrass);
    st4Group.add(portalOuter);
    var portalInner = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.09, 16, 72), matPrussian);
    st4Group.add(portalInner);
    var roadmapLogoCrest = buildLogoMedallion(1.55, 'Quanthreum 2026-2030 Emblem');
    st4Group.add(roadmapLogoCrest);
    for (var gb = 0; gb < 24; gb++) {
      var gAng = (gb / 24) * Math.PI * 2;
      var pip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), gb % 4 === 0 ? matCopper : matBrass);
      pip.position.set(Math.cos(gAng) * 4.2, Math.sin(gAng) * 4.2, 0);
      portalOuter.add(pip);
    }

    var stationCenters = [st0Center, st1Center, st2Center, st3Center, st4Center];
    var camCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.4, 2.2, 11.4),
      new THREE.Vector3(-7.4, 2.5, -16.2),
      new THREE.Vector3(6.6, 3.8, -43.2),
      new THREE.Vector3(-6.2, 3.2, -71.2),
      new THREE.Vector3(0.2, 2.6, -99.5)
    ]);
    var targetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.5, 1.0, 0.0),
      new THREE.Vector3(-8.2, 1.0, -28.0),
      new THREE.Vector3(7.4, 0.8, -56.0),
      new THREE.Vector3(-7.0, 1.0, -84.0),
      new THREE.Vector3(0.4, 1.9, -114.0)
    ]);

    return {
      camCurve: camCurve,
      targetCurve: targetCurve,
      stationCenters: stationCenters,
      animate: function (simTime) {
        var pulseBoost = state.pulseTimer > 0 ? 1 + Math.sin(state.pulseTimer * 14) * 0.14 : 1;
        coreMesh.rotation.y = simTime * 0.45;
        coreMesh.rotation.x = simTime * 0.28;
        coreShellWire.rotation.y = -simTime * 0.3;
        coreLogoMedallion.rotation.y = simTime * 0.52;
        coreLogoMedallion.position.y = 1.9 + Math.sin(simTime * 1.1) * 0.18;
        shieldBubble.scale.setScalar(pulseBoost);
        shieldBubble.rotation.y = simTime * 0.12;
        for (var rg = 0; rg < gimbalRings.length; rg++) {
          gimbalRings[rg].rotation.z = simTime * (0.42 + rg * 0.18) * (rg % 2 === 0 ? 1 : -1);
          gimbalRings[rg].scale.setScalar(pulseBoost);
        }
        for (var vs = 0; vs < validatorSats.length; vs++) {
          var vAng = simTime * 0.72 + (vs * Math.PI) * 0.5;
          validatorSats[vs].position.set(
            Math.cos(vAng) * 3.35 * pulseBoost,
            Math.sin(vAng * 1.3) * 1.15,
            Math.sin(vAng) * 3.35 * pulseBoost
          );
          validatorSats[vs].rotation.y = simTime * 1.4;
        }

        var normQ = (state.qubits - 50) / (4096 - 50);
        var burstMult = state.burstTimer > 0 ? 2.4 : 1.0;
        var shakeAmp = (0.04 + normQ * 0.22) * burstMult;
        legacyKnot.rotation.x = simTime * 0.9;
        legacyKnot.rotation.y = simTime * 1.3;
        legacyKnot.position.x = -1.3 + Math.sin(simTime * 28) * shakeAmp * 0.45;
        legacyKnot.position.y = 0.25 + Math.cos(simTime * 23) * shakeAmp * 0.35;
        legacyKnot.scale.setScalar(1.0 + normQ * 0.14);

        for (var fs = 0; fs < fractureShards.length; fs++) {
          var sh = fractureShards[fs];
          var spread = 0.55 + normQ * 1.95 + (state.burstTimer > 0 ? 0.5 : 0);
          sh.position.set(-1.3 + sh.userData.dir.x * spread, 0.25 + sh.userData.dir.y * spread, 0.4 + sh.userData.dir.z * spread);
          sh.rotation.x = simTime * (1.2 + fs * 0.08);
          sh.rotation.y = simTime * 1.6;
          sh.scale.setScalar(0.35 + normQ * 0.85);
        }

        for (var ph = 0; ph < photons.length; ph++) {
          var pm = photons[ph];
          var t = (pm.userData.phase + simTime * 0.58 * burstMult) % 1;
          if (t < 0.72) {
            var fracFly = t / 0.72;
            pm.position.set(-3.6 + fracFly * 5.25, 0.2 + pm.userData.spreadY * fracFly, 0.7 + (pm.userData.spreadZ - 0.5) * fracFly);
          } else {
            var fracRic = (t - 0.72) / 0.28;
            pm.position.set(1.65 - fracRic * 1.8, 0.2 + pm.userData.spreadY * (1 + fracRic * 2.2), 0.2 + pm.userData.spreadZ * (1 + fracRic * 2.2));
          }
        }

        for (var sw = 0; sw < shockwaves.length; sw++) {
          var swm = shockwaves[sw];
          var st = (swm.userData.phase + simTime * 0.85 * burstMult) % 1;
          swm.scale.setScalar(0.4 + st * 4.2);
          swm.material.opacity = Math.max(0, (1 - st) * 0.65);
        }

        st2Group.rotation.y = simTime * 0.14;
        for (var p = 0; p < pillarMeshes.length; p++) {
          var pil = pillarMeshes[p];
          var wave = state.pulseTimer > 0 ? Math.max(0, Math.sin(simTime * 10 - p * 0.18) * 0.65) : 0;
          var targetScaleY = 0.38 + (state.nibbles[p] || 0) * 0.21 + wave;
          pil.scale.y += (targetScaleY - pil.scale.y) * 0.14;
          if (p === state.selectedPillar || wave > 0.3) {
            pil.material.emissiveIntensity = 1.45;
            pil.scale.x = 1.3;
            pil.scale.z = 1.3;
          } else {
            pil.material.emissiveIntensity = p >= 64 ? 0.58 : 0.42;
            pil.scale.x = 1.0;
            pil.scale.z = 1.0;
          }
        }

        var expY = state.explode * 1.65;
        for (var l = 0; l < layerPlates.length; l++) {
          var lp = layerPlates[l];
          var targetY = 0.15 + (lp.index - 1) * (0.95 + expY);
          lp.group.position.y += (targetY - lp.group.position.y) * 0.14;
          lp.group.rotation.y = Math.sin(simTime * 0.4 + lp.index * 0.6) * 0.12;
          var selected = state.activeLayer === 'all' || state.activeLayer === lp.key;
          lp.mat.emissiveIntensity = selected ? lp.baseEmissive * (state.activeLayer === lp.key ? 1.8 : 1.0) : lp.baseEmissive * 0.22;
          lp.mat.opacity = selected ? 1.0 : 0.35;
          lp.mat.transparent = !selected;
        }

        var spanBottom = -0.8 - expY;
        var spanHeight = 2.1 + expY * 2.0;
        for (var op = 0; op < opticalPackets.length; op++) {
          var pkt = opticalPackets[op];
          var ptFrac = (pkt.userData.phase + simTime * 0.45) % 1;
          pkt.position.y = spanBottom + ptFrac * spanHeight;
          pkt.rotation.y = simTime * 2.0;
        }

        var vOrbitAng = simTime * 0.62;
        depKeyMesh.position.set(Math.cos(vOrbitAng) * 3.65, Math.sin(vOrbitAng) * 3.65, 0);
        valKeyMesh.position.set(Math.cos(vOrbitAng + Math.PI) * 3.65, Math.sin(vOrbitAng + Math.PI) * 3.65, 0);
        depKeyMesh.rotation.y = simTime * 1.1;
        valKeyMesh.rotation.x = simTime * 1.2;

        portalOuter.rotation.z = simTime * 0.22;
        portalInner.rotation.z = -simTime * 0.34;
        roadmapLogoCrest.rotation.y = simTime * 0.58;
        roadmapLogoCrest.rotation.z = Math.cos(simTime * 0.35) * 0.05;

        for (var sp = 0; sp < spinePulses.length; sp++) {
          var rawU = spinePulses[sp].userData.offset + simTime * 0.045;
          corridorCurve.getPointAt(Math.max(0, Math.min(0.9999, ((rawU % 1) + 1) % 1)), spinePulses[sp].position);
        }
      }
    };
  }

  // =========================================================================
  // WORLD 2: ROADMAP (Ascending Chronological Helix 2026 -> 2030+ Y2Q)
  // =========================================================================
  function buildRoadmapWorld() {
    var epochPositions = [
      new THREE.Vector3(3.4, 1.4, 0),      // M0: Q4 2026 Genesis (Right of Left Hero)
      new THREE.Vector3(-8.5, 5.2, -23),   // M1: Q3-Q4 2027 Exchanges (Left of Right Panel)
      new THREE.Vector3(8.8, 9.6, -47),    // M2: Q1-Q2 2028 L2 STARK (Right of Left Panel)
      new THREE.Vector3(-8.2, 14.0, -71),  // M3: Q4 2028 L3 & Use Cases (Left of Right Panel)
      new THREE.Vector3(8.4, 18.4, -95),   // M4: 2029 Bridges (Right of Left Panel)
      new THREE.Vector3(-3.8, 22.8, -119)  // M5: 2029-2030+ Y2Q Mesh (Left of Right Panel)
    ];

    var camCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.4, 2.5, 11.4),
      new THREE.Vector3(-5.2, 6.4, -11.8),
      new THREE.Vector3(5.4, 10.8, -35.8),
      new THREE.Vector3(-4.8, 15.3, -59.8),
      new THREE.Vector3(5.0, 19.6, -83.8),
      new THREE.Vector3(-0.4, 24.0, -107.8)
    ]);

    var targetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.1, 1.1, 0),
      new THREE.Vector3(-6.1, 5.0, -23),
      new THREE.Vector3(6.4, 9.4, -47),
      new THREE.Vector3(-5.8, 13.8, -71),
      new THREE.Vector3(6.0, 18.2, -95),
      new THREE.Vector3(-1.4, 22.6, -119)
    ]);

    // Dedicated accent lighting ascending across all 6 timeline altitudes
    var altLight0 = new THREE.PointLight(0xd9a84e, 3.6, 52, 1.3);
    altLight0.position.set(2, 4, 4);
    scene.add(altLight0);
    var altLight1 = new THREE.PointLight(0x638ec9, 3.4, 58, 1.3);
    altLight1.position.set(-4, 10, -45);
    scene.add(altLight1);
    var altLight2 = new THREE.PointLight(0x459e85, 3.4, 62, 1.3);
    altLight2.position.set(4, 18, -90);
    scene.add(altLight2);
    var altLight3 = new THREE.PointLight(0xd9a84e, 3.8, 56, 1.3);
    altLight3.position.set(-2, 25, -115);
    scene.add(altLight3);

    // Ascending Golden Chrono-Ribbon Spine linking Q4 2026 -> 2030+
    var helixPts = [
      new THREE.Vector3(3.4, -1.2, 2),
      new THREE.Vector3(-8.5, 2.8, -23),
      new THREE.Vector3(8.8, 7.2, -47),
      new THREE.Vector3(-8.2, 11.6, -71),
      new THREE.Vector3(8.4, 16.0, -95),
      new THREE.Vector3(-3.8, 20.4, -119)
    ];
    var helixCurve = new THREE.CatmullRomCurve3(helixPts);
    var helixTube = new THREE.Mesh(
      new THREE.TubeGeometry(helixCurve, 180, 0.09, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xd4a656, transparent: true, opacity: 0.42 })
    );
    scene.add(helixTube);

    var epochPulses = [];
    var epPulseGeo = new THREE.SphereGeometry(0.19, 12, 12);
    for (var ep = 0; ep < 16; ep++) {
      var epMesh = new THREE.Mesh(epPulseGeo, new THREE.MeshBasicMaterial({ color: ep % 2 === 0 ? 0x459e85 : 0xe3b868 }));
      epMesh.userData.offset = ep / 16;
      scene.add(epMesh);
      epochPulses.push(epMesh);
    }

    // M0: Q4 2026 Genesis Clockwork Astrolabe & Official Hexagon Shield
    var m0Group = new THREE.Group();
    m0Group.position.copy(epochPositions[0]);
    scene.add(m0Group);
    var m0Medallion = buildLogoMedallion(1.42, 'Q4 2026 · Mainnet Genesis Emblem');
    m0Group.add(m0Medallion);
    var astrolabeRings = [];
    for (var ar = 0; ar < 3; ar++) {
      var aRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.25 + ar * 0.55, 0.06, 14, 72),
        ar === 1 ? matCeladon : matBrass
      );
      aRing.rotation.set(ar * 0.7, ar * 0.45, 0.2);
      m0Group.add(aRing);
      astrolabeRings.push(aRing);
    }
    var genesisDial = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.62, 48), matCoreWire);
    genesisDial.rotation.x = Math.PI * 0.42;
    m0Group.add(genesisDial);

    // M1: Q3 to Q4 2027 Global Exchange Listings — Orderbook Tower & Tri-Pair Orbits
    var m1Group = new THREE.Group();
    m1Group.position.copy(epochPositions[1]);
    scene.add(m1Group);
    var exBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.25, 36), matMetalSlate);
    exBase.position.y = -1.8;
    m1Group.add(exBase);
    var orderBars = [];
    var barGeo = new THREE.BoxGeometry(0.32, 1.0, 0.32);
    barGeo.translate(0, 0.5, 0);
    for (var ob = 0; ob < 24; ob++) {
      var ang = (ob / 24) * Math.PI * 2;
      var rad = 1.3 + (ob % 3) * 0.58;
      var isAsk = ob % 2 === 0;
      var bar = new THREE.Mesh(barGeo, (isAsk ? matCeladon : matCopper).clone());
      bar.position.set(Math.cos(ang) * rad, -1.65, Math.sin(ang) * rad);
      bar.rotation.y = -ang;
      registerPickable(bar, 'Q3-Q4 2027 Liquidity Depth Node #' + (ob + 1), 'chapter', 1);
      m1Group.add(bar);
      orderBars.push(bar);
    }
    var pairOrbitRing = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.045, 10, 64), matBrass);
    pairOrbitRing.rotation.x = Math.PI * 0.38;
    pairOrbitRing.position.y = 0.85;
    m1Group.add(pairOrbitRing);
    var pairNodes = [];
    var pairLabels = ['Quanthreum / USDT Pair', 'Quanthreum / USDC Pair', 'Quanthreum / BTC Pair'];
    var pairMats = [matCeladon, matPrussian, matBrass];
    for (var pn = 0; pn < 3; pn++) {
      var pNode = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), pairMats[pn]);
      registerPickable(pNode, pairLabels[pn] + ' · Q3-Q4 2027', 'chapter', 1);
      m1Group.add(pNode);
      pairNodes.push(pNode);
    }

    // M2: Q1 to Q2 2028 L2 STARK Rollups — Compressing Spiral Tunnel
    var m2Group = new THREE.Group();
    m2Group.position.copy(epochPositions[2]);
    scene.add(m2Group);
    var rollupTiers = [];
    for (var rt = 0; rt < 5; rt++) {
      var rRadius = 2.6 - rt * 0.36;
      var tRing = new THREE.Mesh(
        new THREE.TorusGeometry(rRadius, 0.065, 12, 6),
        rt % 2 === 0 ? matPrussian : matBrass
      );
      tRing.position.y = -1.4 + rt * 0.72;
      tRing.rotation.x = Math.PI * 0.5;
      registerPickable(tRing, 'Q1-Q2 2028 L2 Rollup Stage ' + (rt + 1), 'chapter', 2);
      m2Group.add(tRing);
      rollupTiers.push(tRing);
    }
    var dexCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), matCeladon);
    dexCore.position.y = 1.9;
    registerPickable(dexCore, 'Q1-Q2 2028 Quantum DEX · 20,000+ TPS', 'chapter', 2);
    m2Group.add(dexCore);

    // M3: Q4 2028 Layer 3 & Use Cases — Hub & Spoke Ecosystem Constellation
    var m3Group = new THREE.Group();
    m3Group.position.copy(epochPositions[3]);
    scene.add(m3Group);
    var ecoHub = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), matBrass);
    registerPickable(ecoHub, 'Q4 2028 L3 Execution Hub · 100,000+ TPS', 'chapter', 3);
    m3Group.add(ecoHub);
    var ecoSatellites = [];
    for (var es = 0; es < 8; es++) {
      var eAng = (es / 8) * Math.PI * 2;
      var eY = Math.sin(es * 1.4) * 1.3;
      var ePos = new THREE.Vector3(Math.cos(eAng) * 2.9, eY, Math.sin(eAng) * 2.9);
      var satMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), es % 2 === 0 ? matCeladon : matPrussian);
      satMesh.position.copy(ePos);
      registerPickable(satMesh, 'Enterprise & RWA dApp Shards #' + (es + 1), 'chapter', 3);
      m3Group.add(satMesh);
      ecoSatellites.push(satMesh);

      var spokeDir = ePos.clone();
      var spokeLen = spokeDir.length();
      var spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, spokeLen, 6), matCoreWire);
      spoke.position.copy(ePos.clone().multiplyScalar(0.5));
      spoke.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spokeDir.normalize());
      m3Group.add(spoke);
    }

    // M4: 2028 to 2029 Inter-Chain Bridges — Twin Safe-Harbor Portals & Shuttles
    var m4Group = new THREE.Group();
    m4Group.position.copy(epochPositions[4]);
    scene.add(m4Group);
    var btcArch = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.14, 14, 48, Math.PI * 1.4), matCopper);
    btcArch.position.set(-2.0, 0, 0);
    btcArch.rotation.y = Math.PI * 0.45;
    registerPickable(btcArch, 'BTC Quantum Safe-Harbor Bridge', 'chapter', 4);
    m4Group.add(btcArch);

    var ethArch = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.14, 14, 48, Math.PI * 1.4), matPrussian);
    ethArch.position.set(2.0, 0, 0);
    ethArch.rotation.y = -Math.PI * 0.45;
    registerPickable(ethArch, 'ETH Post-Quantum Bridge Gateway', 'chapter', 4);
    m4Group.add(ethArch);

    var bridgeBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.1, 12), matBrass);
    bridgeBeam.rotation.z = Math.PI * 0.5;
    m4Group.add(bridgeBeam);

    var shuttles = [];
    for (var bs = 0; bs < 6; bs++) {
      var sMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.22), bs % 2 === 0 ? matCopper : matPrussian);
      sMesh.userData.phase = bs / 6;
      sMesh.userData.dir = bs % 2 === 0 ? 1 : -1;
      sMesh.userData.yOff = bs % 2 === 0 ? 0.42 : -0.42;
      m4Group.add(sMesh);
      shuttles.push(sMesh);
    }

    // M5: 2029 to 2030+ Y2Q Horizon — Satellite Validator Mesh & Sovereign Crown Emblem
    var m5Group = new THREE.Group();
    m5Group.position.copy(epochPositions[5]);
    scene.add(m5Group);
    var m5Logo = buildLogoMedallion(1.48, '2030+ Sovereign Governance Crown');
    m5Group.add(m5Logo);
    var y2qMeshWire = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 1), matCoreWire);
    m5Group.add(y2qMeshWire);
    var y2qRing = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.08, 14, 84), matBrass);
    y2qRing.rotation.x = Math.PI * 0.32;
    m5Group.add(y2qRing);
    var sats = [];
    for (var sIdx = 0; sIdx < 12; sIdx++) {
      var satOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sIdx % 3 === 0 ? matCeladon : matBrass);
      satOrb.userData.angOffset = (sIdx / 12) * Math.PI * 2;
      satOrb.userData.inc = (sIdx % 3 - 1) * 0.55;
      registerPickable(satOrb, 'Satellite Relay Node #' + (sIdx + 1), 'chapter', 5);
      m5Group.add(satOrb);
      sats.push(satOrb);
    }

    return {
      camCurve: camCurve,
      targetCurve: targetCurve,
      stationCenters: epochPositions,
      animate: function (simTime) {
        m0Medallion.rotation.y = simTime * 0.55;
        for (var ar = 0; ar < astrolabeRings.length; ar++) {
          astrolabeRings[ar].rotation.z = simTime * (0.38 + ar * 0.14) * (ar % 2 === 0 ? 1 : -1);
          astrolabeRings[ar].rotation.x = ar * 0.7 + simTime * 0.14 * (ar + 1);
        }
        genesisDial.rotation.z = -simTime * 0.25;

        for (var rt = 0; rt < rollupTiers.length; rt++) {
          var tier = rollupTiers[rt];
          tier.rotation.z = simTime * (0.5 + rt * 0.26) * (rt % 2 === 0 ? 1 : -1);
        }
        dexCore.rotation.y = simTime * 1.4;
        dexCore.position.y = 1.95 + Math.sin(simTime * 2.2) * 0.25;

        for (var ob = 0; ob < orderBars.length; ob++) {
          var b = orderBars[ob];
          b.scale.y = 0.75 + Math.sin(simTime * 2.6 + ob * 0.45) * 0.45 + (ob % 4) * 0.3;
        }
        pairOrbitRing.rotation.z = simTime * 0.25;
        for (var pn = 0; pn < pairNodes.length; pn++) {
          var pa = simTime * 0.85 + (pn / 3) * Math.PI * 2;
          pairNodes[pn].position.set(Math.cos(pa) * 2.85, 0.85 + Math.sin(pa * 2) * 0.35, Math.sin(pa) * 2.85);
          pairNodes[pn].rotation.y = simTime * 1.3;
        }

        ecoHub.rotation.y = simTime * 0.42;
        m3Group.rotation.y = simTime * 0.22;
        for (var es = 0; es < ecoSatellites.length; es++) {
          ecoSatellites[es].rotation.y = simTime * 1.5;
        }

        btcArch.rotation.z = Math.sin(simTime * 0.5) * 0.14;
        ethArch.rotation.z = -Math.sin(simTime * 0.5) * 0.14;
        for (var bs = 0; bs < shuttles.length; bs++) {
          var sh = shuttles[bs];
          var prog = (sh.userData.phase + simTime * 0.42) % 1;
          var xSpan = -1.8 + prog * 3.6;
          sh.position.set(xSpan * sh.userData.dir, sh.userData.yOff, Math.sin(prog * Math.PI) * 0.45);
          sh.rotation.x = simTime * 2.0;
        }

        m5Logo.rotation.y = simTime * 0.52;
        y2qMeshWire.rotation.y = -simTime * 0.18;
        y2qRing.rotation.z = simTime * 0.24;
        for (var sIdx = 0; sIdx < sats.length; sIdx++) {
          var orb = sats[sIdx];
          var oAng = orb.userData.angOffset + simTime * 0.65;
          orb.position.set(Math.cos(oAng) * 3.5, Math.sin(oAng) * Math.sin(orb.userData.inc) * 2.5, Math.sin(oAng) * 3.5);
          orb.rotation.y = simTime * 1.4;
        }

        for (var ep = 0; ep < epochPulses.length; ep++) {
          var u = (epochPulses[ep].userData.offset + simTime * 0.04) % 1;
          helixCurve.getPointAt(u, epochPulses[ep].position);
        }
      }
    };
  }

  // =========================================================================
  // WORLD 3: WHITEPAPER (360-Deg Hexagonal Spec Arena — 6 Formal Monuments)
  // =========================================================================
  function buildWhitepaperWorld() {
    var arenaR = 25;
    var camDist = 11.4;
    var latOffset = 2.45;
    var stationCenters = [];
    var camPts = [];
    var targetPts = [];
    var orbitCamPts = [];

    for (var k = 0; k < 6; k++) {
      var alpha = k * (Math.PI / 3);
      var sinA = Math.sin(alpha);
      var cosA = Math.cos(alpha);
      var mPos = new THREE.Vector3(sinA * arenaR, 1.4, cosA * arenaR);
      stationCenters.push(mPos);

      // Outward radial unit u, inward forward F = -u, screen-right R = F x Y = (cosA, 0, -sinA)
      var cPos = new THREE.Vector3(mPos.x + sinA * camDist, mPos.y + 1.35, mPos.z + cosA * camDist);
      camPts.push(cPos);
      orbitCamPts.push(cPos.clone());

      // Even chapters (0,2,4) have UI panel LEFT -> target offset LEFT (-R) so object frames RIGHT
      // Odd chapters (1,3,5) have UI panel RIGHT -> target offset RIGHT (+R) so object frames LEFT
      var sign = k % 2 === 0 ? -1 : 1;
      var tPos = new THREE.Vector3(
        mPos.x + sign * cosA * latOffset,
        mPos.y - 0.2,
        mPos.z - sign * sinA * latOffset
      );
      targetPts.push(tPos);
    }

    // Illuminating Arena Perimeter Lights
    var lightAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
    var lightColors = [0xd9a84e, 0x638ec9, 0x459e85, 0xc97349];
    for (var la = 0; la < lightAngles.length; la++) {
      var pLight = new THREE.PointLight(lightColors[la], 3.8, 72, 1.3);
      pLight.position.set(Math.sin(lightAngles[la]) * 30, 7, Math.cos(lightAngles[la]) * 30);
      scene.add(pLight);
    }

    // Closed Hexagonal Brass Proof Conduit + Central Vertical Hash Obelisk
    var hexRingPts = stationCenters.map(function (v) { return new THREE.Vector3(v.x, -1.85, v.z); });
    hexRingPts.push(new THREE.Vector3(stationCenters[0].x, -1.85, stationCenters[0].z));
    var hexCurve = new THREE.CatmullRomCurve3(hexRingPts, true);
    scene.add(new THREE.Mesh(
      new THREE.TubeGeometry(hexCurve, 180, 0.085, 8, true),
      new THREE.MeshBasicMaterial({ color: 0xc99c4e, transparent: true, opacity: 0.36 })
    ));

    var arenaPackets = [];
    var apGeo = new THREE.SphereGeometry(0.2, 12, 12);
    for (var ap = 0; ap < 16; ap++) {
      var apMesh = new THREE.Mesh(apGeo, new THREE.MeshBasicMaterial({ color: ap % 2 === 0 ? 0x628ec9 : 0xe3b868 }));
      apMesh.userData.offset = ap / 16;
      scene.add(apMesh);
      arenaPackets.push(apMesh);
    }

    var centralAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 18, 6), matCoreWire);
    centralAxis.position.y = 4;
    scene.add(centralAxis);

    // Helper: create oriented local group centered cleanly at vertex k facing camera inward
    function makeVertexGroup(k) {
      var g = new THREE.Group();
      g.position.copy(stationCenters[k]);
      g.rotation.y = k * (Math.PI / 3);
      scene.add(g);
      return g;
    }

    // Section 01: Abstract & Stateful Merkle Hash-Tree Canopy (LMS / AC-SHT) + Brand Emblem
    var s0 = makeVertexGroup(0);
    var wpLogo0 = buildLogoMedallion(1.18, 'Quanthreum Whitepaper Root Seal');
    wpLogo0.position.set(0, 2.35, 0);
    s0.add(wpLogo0);

    var rootNode = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), matBrass);
    rootNode.position.set(0, 0.65, 0);
    registerPickable(rootNode, 'Quanthreum Symmetric Root Hash (512-Bit Entropy)', 'chapter', 0);
    s0.add(rootNode);

    var midNodes = [];
    var leafNodes = [];
    for (var m = 0; m < 4; m++) {
      var mx = (m - 1.5) * 1.45;
      var mz = m % 2 === 0 ? 0.55 : -0.55;
      var mPos = new THREE.Vector3(mx, -0.55, mz);
      var mBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), matCeladon);
      mBox.position.copy(mPos);
      registerPickable(mBox, 'Intermediate SHA3-256 Digest #' + (m + 1), 'chapter', 0);
      s0.add(mBox);
      midNodes.push(mBox);

      var bDir = mPos.clone().sub(rootNode.position);
      var bCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, bDir.length(), 6), matBrass);
      bCyl.position.copy(rootNode.position.clone().lerp(mPos, 0.5));
      bCyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.normalize());
      s0.add(bCyl);

      for (var lf = 0; lf < 2; lf++) {
        var lPos = new THREE.Vector3(mx + (lf === 0 ? -0.38 : 0.38), -1.75, mz + (lf === 0 ? 0.25 : -0.25));
        var lOrb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), matCopper);
        lOrb.position.copy(lPos);
        s0.add(lOrb);
        leafNodes.push(lOrb);

        var lDir = lPos.clone().sub(mPos);
        var lCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, lDir.length(), 6), matCoreWire);
        lCyl.position.copy(mPos.clone().lerp(lPos, 0.5));
        lCyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lDir.normalize());
        s0.add(lCyl);
      }
    }

    // Section 02: 4-Suite Cryptographic Agility Gyroscope
    var s1 = makeVertexGroup(1);
    var suiteCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 0), matCeladon);
    registerPickable(suiteCore, 'Quanthreum Core Security Engine', 'chapter', 1);
    s1.add(suiteCore);
    var gyroRings = [];
    var gyroMats = [matBrass, matCeladon, matPrussian, matCopper];
    var gyroLabels = ['Symmetric Hash Trees', 'Stateless Backup Tier', 'Fast Payment Signatures', 'Encrypted P2P Mesh'];
    for (var gr = 0; gr < 4; gr++) {
      var gRing = new THREE.Mesh(new THREE.TorusGeometry(1.65 + gr * 0.48, 0.06, 12, 64), gyroMats[gr]);
      gRing.rotation.set(gr * 0.55, gr * 0.85, 0.2);
      registerPickable(gRing, gyroLabels[gr], 'chapter', 1);
      s1.add(gRing);
      gyroRings.push(gRing);
    }

    // Section 03: Recursive STARK Folding Funnel & H-DAS
    var s2 = makeVertexGroup(2);
    var friRoot = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), matCeladon);
    friRoot.position.y = -1.35;
    registerPickable(friRoot, '64-Byte Compact Proof Root · O(1) Sync', 'chapter', 2);
    s2.add(friRoot);
    var funnelRings = [];
    for (var fr = 0; fr < 3; fr++) {
      var fMesh = new THREE.Mesh(new THREE.TorusGeometry(2.85 - fr * 0.75, 0.05, 12, 6), fr === 1 ? matPrussian : matBrass);
      fMesh.rotation.x = Math.PI * 0.5;
      fMesh.position.y = 1.65 - fr * 1.1;
      s2.add(fMesh);
      funnelRings.push(fMesh);
    }
    var rawSigs = [];
    for (var rs = 0; rs < 16; rs++) {
      var sBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), rs % 2 === 0 ? matCopper : matPrussian);
      sBar.userData.phase = rs / 16;
      sBar.userData.angOffset = (rs / 16) * Math.PI * 2;
      registerPickable(sBar, 'Folded PQ Signature Trace #' + (rs + 1), 'chapter', 2);
      s2.add(sBar);
      rawSigs.push(sBar);
    }

    // Section 04: PQ-VDF Sequencer & 67% Quorum Certificate Amphitheater
    var s3 = makeVertexGroup(3);
    var vdfCollars = [];
    for (var vc = 0; vc < 8; vc++) {
      var colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.58 - vc * 0.03, 0.58 - vc * 0.03, 0.22, 16), matPrussian.clone());
      colMesh.position.y = -1.2 + vc * 0.38;
      registerPickable(colMesh, 'Parallel Ordering Round #' + (vc + 1), 'chapter', 3);
      s3.add(colMesh);
      vdfCollars.push(colMesh);
    }
    var quorumNodes = [];
    for (var qn = 0; qn < 12; qn++) {
      var qAng = (qn / 12) * Math.PI * 2;
      var qMat = (qn < 8 ? matCeladon : matMetalSlate).clone();
      var qMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), qMat);
      qMesh.position.set(Math.cos(qAng) * 2.95, -0.45, Math.sin(qAng) * 2.95);
      registerPickable(qMesh, 'Peer Mesh Validator #' + (qn + 1) + (qn < 8 ? ' (Peer Verified)' : ' (Syncing)'), 'chapter', 3);
      s3.add(qMesh);
      quorumNodes.push(qMesh);
    }

    // Section 05: Cold Safe Vault Isolator
    var s4 = makeVertexGroup(4);
    var coldCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 0), matBrass);
    registerPickable(coldCore, 'Cold Safe Vault · Air-Gapped Principal Custody', 'chapter', 4);
    s4.add(coldCore);
    var vaultShields = [];
    for (var vsIdx = 0; vsIdx < 4; vsIdx++) {
      var vAng = (vsIdx / 4) * Math.PI * 2;
      var armor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.75, 0.18), matMetalSlate);
      armor.position.set(Math.cos(vAng) * 1.95, 0, Math.sin(vAng) * 1.95);
      armor.rotation.y = -vAng + Math.PI * 0.5;
      registerPickable(armor, 'Dual-Key Isolation Armor Shield #' + (vsIdx + 1), 'chapter', 4);
      s4.add(armor);
      vaultShields.push(armor);
    }
    var hotTrack = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.045, 10, 64), matCeladon);
    hotTrack.rotation.x = Math.PI * 0.45;
    s4.add(hotTrack);
    var hotSigner = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), matCeladon);
    registerPickable(hotSigner, 'Hot RAM Attestation Key (Zero Withdrawal Access)', 'chapter', 4);
    s4.add(hotSigner);

    // Section 06: 100M Supply Centrifuge & EIP-1559 Burn Crucible + Brand Emblem
    var s5 = makeVertexGroup(5);
    var burnCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.88, 1), matCopper.clone());
    burnCore.position.y = -0.35;
    registerPickable(burnCore, '100% Protocol Base-Fee Burn Crucible', 'chapter', 5);
    s5.add(burnCore);
    var wpLogo5 = buildLogoMedallion(1.22, '100,000,000 Quanthreum Supply Emblem');
    wpLogo5.position.y = 2.15;
    s5.add(wpLogo5);

    var allocArcs = [];
    var arcConfigs = [
      { rad: 2.0, arc: Math.PI * 0.8, mat: matBrass, label: '40% Institutional Reserve (40M Quanthreum)' },
      { rad: 2.55, arc: Math.PI * 0.6, mat: matCeladon, label: '30% Validator Pool (30M Quanthreum)' },
      { rad: 3.1, arc: Math.PI * 0.4, mat: matPrussian, label: '20% Ecosystem Grants (20M Quanthreum)' },
      { rad: 3.6, arc: Math.PI * 0.25, mat: matCopper, label: '10% Genesis Onboarding (10M Quanthreum)' }
    ];
    for (var ac = 0; ac < arcConfigs.length; ac++) {
      var acfg = arcConfigs[ac];
      var arcMesh = new THREE.Mesh(new THREE.TorusGeometry(acfg.rad, 0.085, 12, 48, acfg.arc), acfg.mat);
      arcMesh.position.y = -0.35;
      arcMesh.rotation.set(0.28 + ac * 0.14, ac * 0.42, 0);
      registerPickable(arcMesh, acfg.label, 'chapter', 5);
      s5.add(arcMesh);
      allocArcs.push(arcMesh);
    }

    var camCurve = new THREE.CatmullRomCurve3(camPts);
    var targetCurve = new THREE.CatmullRomCurve3(targetPts);

    return {
      camCurve: camCurve,
      targetCurve: targetCurve,
      stationCenters: stationCenters,
      orbitCamPositions: orbitCamPts,
      animate: function (simTime) {
        wpLogo0.rotation.y = simTime * 0.54;
        rootNode.rotation.y = simTime * 0.72;
        for (var m = 0; m < midNodes.length; m++) {
          midNodes[m].rotation.y = simTime * 0.9 + m;
        }
        for (var lf = 0; lf < leafNodes.length; lf++) {
          leafNodes[lf].rotation.x = simTime * 1.1 + lf * 0.4;
        }

        suiteCore.rotation.y = simTime * 0.55;
        for (var gr = 0; gr < gyroRings.length; gr++) {
          gyroRings[gr].rotation.z = simTime * (0.45 + gr * 0.16) * (gr % 2 === 0 ? 1 : -1);
          gyroRings[gr].rotation.x = gr * 0.55 + simTime * 0.22 * (gr + 1);
        }

        friRoot.rotation.y = simTime * 1.5;
        friRoot.scale.setScalar(1.0 + Math.sin(simTime * 3.2) * 0.12);
        for (var fr = 0; fr < funnelRings.length; fr++) {
          funnelRings[fr].rotation.z = simTime * (0.4 + fr * 0.25) * (fr % 2 === 0 ? 1 : -1);
        }
        for (var rs = 0; rs < rawSigs.length; rs++) {
          var sb = rawSigs[rs];
          var fProg = (sb.userData.phase + simTime * 0.36) % 1;
          var rad = (1 - fProg) * 2.75 + 0.15;
          var ang = sb.userData.angOffset + fProg * 3.8 + simTime * 0.9;
          sb.position.set(Math.cos(ang) * rad, 1.85 - fProg * 3.1, Math.sin(ang) * rad);
          sb.scale.setScalar(1.0 - fProg * 0.75);
        }

        var vdfBeat = Math.floor((simTime * 2.5) % 8);
        for (var vc = 0; vc < vdfCollars.length; vc++) {
          vdfCollars[vc].material.emissiveIntensity = vc <= vdfBeat ? 1.35 : 0.25;
        }
        for (var qn = 0; qn < quorumNodes.length; qn++) {
          quorumNodes[qn].rotation.y = simTime * (qn < 8 ? 1.8 : 0.4);
          quorumNodes[qn].position.y = -0.45 + (qn < 8 ? Math.sin(simTime * 3 + qn) * 0.18 : 0);
        }

        coldCore.rotation.y = -simTime * 0.45;
        for (var vsIdx = 0; vsIdx < vaultShields.length; vsIdx++) {
          vaultShields[vsIdx].position.y = Math.sin(simTime * 1.4 + vsIdx * 1.5) * 0.14;
        }
        var hAng = simTime * 1.15;
        hotSigner.position.set(Math.cos(hAng) * 3.35, Math.sin(hAng * 2) * 0.45, Math.sin(hAng) * 3.35);
        hotSigner.rotation.y = simTime * 2.2;

        wpLogo5.rotation.y = simTime * 0.56;
        burnCore.rotation.y = -simTime * 0.65;
        burnCore.material.emissiveIntensity = 0.72 + Math.sin(simTime * 3.4) * 0.3;
        for (var ac = 0; ac < allocArcs.length; ac++) {
          allocArcs[ac].rotation.z = simTime * (0.35 + ac * 0.18) * (ac % 2 === 0 ? 1 : -1);
        }

        for (var ap = 0; ap < arenaPackets.length; ap++) {
          var u = (arenaPackets[ap].userData.offset + simTime * 0.032) % 1;
          hexCurve.getPointAt(u, arenaPackets[ap].position);
        }
      }
    };
  }

  // =========================================================================
  // WORLD 4: COMPARE (2-Segment Spatial Arena: Left-Card Right-3D -> Right-Card Left-3D)
  // =========================================================================
  function buildCompareWorld() {
    var lLeft = new THREE.PointLight(0x638ec9, 2.4, 54, 1.4);
    lLeft.position.set(-2.5, 4.5, 2);
    scene.add(lLeft);
    var lRight = new THREE.PointLight(0xd9a84e, 3.8, 62, 1.3);
    lRight.position.set(5.2, 5.5, 5);
    scene.add(lRight);
    var lTrade = new THREE.PointLight(0x4cb896, 3.4, 58, 1.3);
    lTrade.position.set(-4.5, 4.5, -18);
    scene.add(lTrade);

    // Segment 1 (Right-of-card open stage): Legacy Lattice Drift vs Quanthreum STARK Spire
    var s0Group = new THREE.Group();
    s0Group.position.set(3.2, 1.0, -0.8);
    scene.add(s0Group);

    var driftGroup = new THREE.Group();
    driftGroup.position.set(-2.6, 0.2, -3.2);
    s0Group.add(driftGroup);

    var driftMat = matThreatKnot.clone();
    driftMat.opacity = 0.72;
    driftMat.transparent = true;
    var legacyKnot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.88, 0.18, 72, 12, 2, 3), driftMat);
    registerPickable(legacyKnot, 'Legacy Curves & Unhedged Lattices', 'chapter', 0);
    driftGroup.add(legacyKnot);

    var driftCubes = [];
    var cubeGeo = new THREE.BoxGeometry(0.36, 0.36, 0.36);
    for (var dc = 0; dc < 12; dc++) {
      var cb = new THREE.Mesh(cubeGeo, dc % 2 === 0 ? matMetalSlate : matCoreWire);
      cb.userData.ang = (dc / 12) * Math.PI * 2;
      cb.userData.rad = 1.45 + (dc % 3) * 0.5;
      cb.userData.spd = 0.3 + (dc % 4) * 0.12;
      driftGroup.add(cb);
      driftCubes.push(cb);
    }

    var qthGroup = new THREE.Group();
    qthGroup.position.set(1.8, 0.15, 0.8);
    s0Group.add(qthGroup);

    var qthCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 1), matCeladon);
    registerPickable(qthCrystal, 'Quanthreum Compact 64-Byte Proof Root', 'pulse', 0);
    qthGroup.add(qthCrystal);

    var qthCage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), matCoreWire);
    qthGroup.add(qthCage);

    var qthLogo = buildLogoMedallion(1.06, 'Quanthreum Sovereign Standard');
    qthLogo.position.set(1.4, 2.25, 1.2);
    qthGroup.add(qthLogo);

    var qthRings = [];
    var ringSpecs = [
      { r: 2.3, tube: 0.05, mat: matBrass, tilt: [0.55, 0.2, 0] },
      { r: 2.85, tube: 0.045, mat: matPrussian, tilt: [-0.65, 0.85, 0.3] },
      { r: 3.35, tube: 0.04, mat: matBrass, tilt: [1.1, -0.4, 0.5] }
    ];
    for (var qr = 0; qr < ringSpecs.length; qr++) {
      var rs = ringSpecs[qr];
      var qRing = new THREE.Mesh(new THREE.TorusGeometry(rs.r, rs.tube, 14, 64), rs.mat);
      qRing.rotation.set(rs.tilt[0], rs.tilt[1], rs.tilt[2]);
      qthGroup.add(qRing);
      qthRings.push(qRing);
    }

    var foldParticles = [];
    var fpGeo = new THREE.OctahedronGeometry(0.14, 0);
    for (var fp = 0; fp < 10; fp++) {
      var fpm = new THREE.Mesh(fpGeo, fp % 2 === 0 ? matBrass : matPhoton);
      fpm.userData.phase = fp / 10;
      fpm.userData.angOff = fp * 0.628;
      qthGroup.add(fpm);
      foldParticles.push(fpm);
    }

    // Segment 2 (Left-of-card open stage): Architecture Tradeoffs Vault & Core
    var s1Group = new THREE.Group();
    s1Group.position.set(-4.6, 1.1, -24.0);
    scene.add(s1Group);

    var tradeVault = new THREE.Mesh(new THREE.OctahedronGeometry(1.45, 0), matCeladon);
    registerPickable(tradeVault, 'Decentralized Peer Mesh & Offline Cold Safe Vault', 'chapter', 1);
    s1Group.add(tradeVault);

    var tradeLogo = buildLogoMedallion(1.12, 'Quanthreum Sovereign Vault Seal');
    tradeLogo.position.set(-1.5, 2.35, 1.1);
    s1Group.add(tradeLogo);

    var tradeRings = [];
    for (var tr = 0; tr < 3; tr++) {
      var tRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.3 + tr * 0.55, 0.055, 14, 64),
        tr === 1 ? matPrussian : matBrass
      );
      tRing.rotation.set(0.4 + tr * 0.45, tr * 0.6, 0.2);
      s1Group.add(tRing);
      tradeRings.push(tRing);
    }

    // Corridor Arc connecting Segment 1 and Segment 2
    var bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(3.2, -1.8, -0.8),
      new THREE.Vector3(0.4, -2.4, -12.0),
      new THREE.Vector3(-4.6, -1.8, -24.0)
    ]);
    var bridgeTube = new THREE.Mesh(
      new THREE.TubeGeometry(bridgeCurve, 80, 0.06, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xd9a84e, transparent: true, opacity: 0.34 })
    );
    scene.add(bridgeTube);

    var bridgePulses = [];
    var bpGeo = new THREE.SphereGeometry(0.15, 10, 10);
    for (var bp = 0; bp < 8; bp++) {
      var bpm = new THREE.Mesh(bpGeo, new THREE.MeshBasicMaterial({ color: bp % 2 === 0 ? 0xe3b868 : 0x52c49e }));
      bpm.userData.offset = bp / 8;
      scene.add(bpm);
      bridgePulses.push(bpm);
    }

    var stationCenters = [
      new THREE.Vector3(3.2, 1.0, -0.8),
      new THREE.Vector3(-4.6, 1.1, -24.0)
    ];
    var camPts = [
      new THREE.Vector3(0.4, 2.2, 11.4),
      new THREE.Vector3(-1.8, 2.3, -12.2)
    ];
    var targetPts = [
      new THREE.Vector3(1.2, 1.0, -0.8),
      new THREE.Vector3(-2.6, 1.0, -24.0)
    ];

    return {
      camCurve: new THREE.CatmullRomCurve3(camPts),
      targetCurve: new THREE.CatmullRomCurve3(targetPts),
      stationCenters: stationCenters,
      orbitCamPositions: camPts,
      animate: function (simTime) {
        var pulseBoost = state.pulseTimer > 0 ? 1 + Math.sin(state.pulseTimer * 12) * 0.12 : 1;

        legacyKnot.rotation.x = simTime * 0.38;
        legacyKnot.rotation.y = -simTime * 0.48;
        legacyKnot.position.y = Math.sin(simTime * 0.9) * 0.24;
        for (var dc = 0; dc < driftCubes.length; dc++) {
          var cb = driftCubes[dc];
          var a = cb.userData.ang + simTime * cb.userData.spd;
          cb.position.set(
            Math.cos(a) * cb.userData.rad,
            Math.sin(simTime * 0.8 + dc) * 0.95,
            Math.sin(a) * cb.userData.rad
          );
          cb.rotation.x = simTime * 0.7 + dc;
          cb.rotation.y = simTime * 0.5;
        }

        qthCrystal.rotation.y = simTime * 0.62;
        qthCrystal.scale.setScalar(pulseBoost);
        qthCage.rotation.y = -simTime * 0.32;
        qthLogo.rotation.y = simTime * 0.58;
        qthLogo.position.y = 2.25 + Math.sin(simTime * 1.15) * 0.16;

        for (var qr = 0; qr < qthRings.length; qr++) {
          qthRings[qr].rotation.z = simTime * (0.44 + qr * 0.16) * (qr % 2 === 0 ? 1 : -1);
          qthRings[qr].scale.setScalar(pulseBoost);
        }
        for (var fp = 0; fp < foldParticles.length; fp++) {
          var fpm = foldParticles[fp];
          var t = (fpm.userData.phase + simTime * 0.38) % 1;
          var r = (1 - t) * 3.0 + 0.25;
          var ang = fpm.userData.angOff + t * 4.2 + simTime * 0.85;
          fpm.position.set(Math.cos(ang) * r, (1 - t) * 1.5 - 0.25, Math.sin(ang) * r);
          fpm.scale.setScalar(1.0 - t * 0.65);
          fpm.rotation.y = simTime * 2.0;
        }

        tradeVault.rotation.y = -simTime * 0.52;
        tradeVault.scale.setScalar(pulseBoost);
        tradeLogo.rotation.y = simTime * 0.55;
        tradeLogo.position.y = 2.35 + Math.sin(simTime * 1.1) * 0.15;
        for (var tr = 0; tr < tradeRings.length; tr++) {
          tradeRings[tr].rotation.z = simTime * (0.38 + tr * 0.14) * (tr % 2 === 0 ? 1 : -1);
          tradeRings[tr].scale.setScalar(pulseBoost);
        }

        for (var bp = 0; bp < bridgePulses.length; bp++) {
          var u = (bridgePulses[bp].userData.offset + simTime * 0.14) % 1;
          bridgeCurve.getPointAt(u, bridgePulses[bp].position);
        }
      }
    };
  }

  // =========================================================================
  // WORLD 5: CONTACT (Global Comms Constellation & Trust Verification Tower)
  // =========================================================================
  function buildContactWorld() {
    var lGlobe = new THREE.PointLight(0x638ec9, 3.6, 60, 1.3);
    lGlobe.position.set(4.5, 5.0, 5.0);
    scene.add(lGlobe);
    var lWarm = new THREE.PointLight(0xd9a84e, 3.4, 56, 1.3);
    lWarm.position.set(2.0, 3.5, -6.0);
    scene.add(lWarm);
    var lTower = new THREE.PointLight(0x4cb896, 3.8, 58, 1.3);
    lTower.position.set(-4.6, 4.8, -19.0);
    scene.add(lTower);

    // Segment 1 (Right-of-card open stage): Geodesic Relay Globe + 3 Channel Arcs
    var c0Group = new THREE.Group();
    c0Group.position.set(3.4, 0.9, -0.8);
    scene.add(c0Group);

    var globeWire = new THREE.Mesh(new THREE.IcosahedronGeometry(2.05, 2), matCoreWire);
    registerPickable(globeWire, 'Quanthreum Global Support Mesh', 'pulse', 0);
    c0Group.add(globeWire);

    var globeGlow = new THREE.Mesh(new THREE.SphereGeometry(1.18, 24, 24), matGlassDome);
    c0Group.add(globeGlow);

    var eqRing = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.036, 12, 64), matBrass);
    eqRing.rotation.x = Math.PI * 0.42;
    c0Group.add(eqRing);

    var polRing = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.03, 12, 64), matPrussian);
    polRing.rotation.y = Math.PI * 0.35;
    c0Group.add(polRing);

    // 3 Dedicated Channel Relay Nodes (Email, X, Telegram) with Signal Arcs
    var relayEndpoints = [
      new THREE.Vector3(-2.6, 2.2, 1.4),
      new THREE.Vector3(2.9, 2.1, -0.6),
      new THREE.Vector3(0.4, -2.1, 2.3)
    ];
    var relayLabels = [
      'Official Support · support@quanthreum.com',
      'Official X · @quanthreum',
      'Official Telegram · t.me/quanthreum'
    ];
    var channelDishes = [];
    var arcPackets = [];
    var arcCurves = [];
    var pktGeo = new THREE.SphereGeometry(0.11, 10, 10);

    for (var rn = 0; rn < 3; rn++) {
      var ep = relayEndpoints[rn];
      var dish = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.42, 6),
        rn === 0 ? matBrass : (rn === 1 ? matPrussian : matCeladon)
      );
      dish.position.copy(ep);
      dish.lookAt(0, 0, 0);
      registerPickable(dish, relayLabels[rn], 'pulse', rn);
      c0Group.add(dish);
      channelDishes.push(dish);

      var midPt = ep.clone().multiplyScalar(0.55);
      midPt.y += 1.05;
      var arcCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), midPt, ep]);
      arcCurves.push(arcCurve);
      var arcTube = new THREE.Mesh(
        new THREE.TubeGeometry(arcCurve, 32, 0.028, 6, false),
        new THREE.MeshBasicMaterial({ color: rn === 1 ? 0x638ec9 : 0xe3b868, transparent: true, opacity: 0.46 })
      );
      c0Group.add(arcTube);

      for (var pk = 0; pk < 2; pk++) {
        var pkt = new THREE.Mesh(pktGeo, new THREE.MeshBasicMaterial({ color: rn === 2 ? 0x52c49e : 0xf4d28a }));
        pkt.userData.curveIdx = rn;
        pkt.userData.offset = pk * 0.5 + rn * 0.17;
        c0Group.add(pkt);
        arcPackets.push(pkt);
      }
    }

    // Segment 2 (Left-of-card open stage): Stacked Trust Seal Verification Tower
    var c1Group = new THREE.Group();
    c1Group.position.set(-4.6, 0.7, -24.0);
    scene.add(c1Group);

    var beamCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 3.6, 16),
      new THREE.MeshBasicMaterial({ color: 0x52c49e, transparent: true, opacity: 0.52 })
    );
    beamCore.position.y = -0.3;
    c1Group.add(beamCore);

    var towerCapRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.045, 10, 24),
      matBrass
    );
    towerCapRing.rotation.x = Math.PI * 0.5;
    towerCapRing.position.y = 1.52;
    c1Group.add(towerCapRing);

    var sealPlates = [];
    var plateLabels = [
      'Quantum-Safe Hash & Security Verification',
      'TLSv1.3, HSTS & Strict CSP Transport Guard',
      'DNS TXT & Hostinger SPF Mail Authentication'
    ];
    for (var sp = 0; sp < 3; sp++) {
      var plate = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75 - sp * 0.28, 1.75 - sp * 0.28, 0.22, 6),
        sp === 1 ? matPrussian : (sp === 0 ? matMetalSlate : matBrass)
      );
      plate.position.y = -1.1 + sp * 1.25;
      registerPickable(plate, plateLabels[sp], 'chapter', 1);
      c1Group.add(plate);

      var rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.88 - sp * 0.28, 0.04, 10, 6),
        matBrass
      );
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = plate.position.y;
      c1Group.add(rim);
      sealPlates.push({ plate: plate, rim: rim, baseY: plate.position.y, idx: sp });
    }

    var verifyLogo = buildLogoMedallion(1.06, 'Quanthreum Verified Domain Seal');
    verifyLogo.position.set(0.0, 2.85, 0.16);
    c1Group.add(verifyLogo);

    // Subtle Bridge Fiber connecting Relay Globe to Verification Tower
    var relayCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(3.4, -1.8, -0.8),
      new THREE.Vector3(0.2, -2.5, -12.0),
      new THREE.Vector3(-4.6, -1.8, -24.0)
    ]);
    var relayTube = new THREE.Mesh(
      new THREE.TubeGeometry(relayCurve, 80, 0.048, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x638ec9, transparent: true, opacity: 0.34 })
    );
    scene.add(relayTube);

    var relayPulses = [];
    var rpGeo = new THREE.SphereGeometry(0.14, 10, 10);
    for (var rp = 0; rp < 8; rp++) {
      var rpm = new THREE.Mesh(rpGeo, new THREE.MeshBasicMaterial({ color: rp % 2 === 0 ? 0xe3b868 : 0x52c49e }));
      rpm.userData.offset = rp / 8;
      scene.add(rpm);
      relayPulses.push(rpm);
    }

    var stationCenters = [
      new THREE.Vector3(3.4, 0.9, -0.8),
      new THREE.Vector3(-4.6, 1.0, -24.0)
    ];
    var camPts = [
      new THREE.Vector3(0.4, 2.2, 11.4),
      new THREE.Vector3(-1.8, 2.3, -12.2)
    ];
    var targetPts = [
      new THREE.Vector3(1.2, 0.9, -0.8),
      new THREE.Vector3(-2.6, 1.0, -24.0)
    ];

    return {
      camCurve: new THREE.CatmullRomCurve3(camPts),
      targetCurve: new THREE.CatmullRomCurve3(targetPts),
      stationCenters: stationCenters,
      orbitCamPositions: camPts,
      animate: function (simTime) {
        var pulseBoost = state.pulseTimer > 0 ? 1 + Math.sin(state.pulseTimer * 12) * 0.12 : 1;

        globeWire.rotation.y = simTime * 0.28;
        globeWire.rotation.x = Math.sin(simTime * 0.35) * 0.12;
        globeGlow.scale.setScalar(pulseBoost);
        eqRing.rotation.z = simTime * 0.45;
        polRing.rotation.x = -simTime * 0.38;

        for (var cd = 0; cd < channelDishes.length; cd++) {
          var ds = channelDishes[cd];
          ds.scale.setScalar(pulseBoost);
          ds.position.y = relayEndpoints[cd].y + Math.sin(simTime * 1.4 + cd * 2.1) * 0.16;
        }
        for (var ap = 0; ap < arcPackets.length; ap++) {
          var pk = arcPackets[ap];
          var t = (pk.userData.offset + simTime * 0.42) % 1;
          arcCurves[pk.userData.curveIdx].getPointAt(t, pk.position);
        }

        for (var sp = 0; sp < sealPlates.length; sp++) {
          var sItem = sealPlates[sp];
          var dir = sp % 2 === 0 ? 1 : -1;
          sItem.plate.rotation.y = simTime * (0.48 + sp * 0.18) * dir;
          sItem.rim.rotation.z = simTime * (0.48 + sp * 0.18) * dir;
          var bob = Math.sin(simTime * 1.3 + sp * 1.2) * 0.12;
          sItem.plate.position.y = sItem.baseY + bob;
          sItem.rim.position.y = sItem.baseY + bob;
          sItem.rim.scale.setScalar(pulseBoost);
        }
        verifyLogo.rotation.y = simTime * 0.56;
        verifyLogo.position.y = 3.05 + Math.sin(simTime * 1.15) * 0.14;

        for (var rp = 0; rp < relayPulses.length; rp++) {
          var u = (relayPulses[rp].userData.offset + simTime * 0.16) % 1;
          relayCurve.getPointAt(u, relayPulses[rp].position);
        }
      }
    };
  }

  var activeWorld = sceneMode === 'roadmap'
    ? buildRoadmapWorld()
    : (sceneMode === 'whitepaper'
      ? buildWhitepaperWorld()
      : (sceneMode === 'compare'
        ? buildCompareWorld()
        : (sceneMode === 'contact' ? buildContactWorld() : buildOverviewWorld())));

  function applySceneTheme(isLight) {
    state.lightTheme = isLight;
    document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
    try {
      localStorage.setItem('quanthreum_theme', isLight ? 'light' : 'dark');
    } catch (_) {
      // Ignore under restricted origin
    }
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(isLight));
      themeBtn.textContent = isLight ? 'Dark' : 'Light';
    }
    if (isLight) {
      fog.color.setHex(0xf1ece1);
      fog.density = sceneMode === 'whitepaper' ? 0.0085 : 0.011;
      ambientLight.intensity = 1.15;
      keyLight.intensity = 2.35;
      pMat.color.setHex(0x8c5728);
      pMat.blending = THREE.NormalBlending;
      pMat.opacity = 0.42;
      matMetalSlate.color.setHex(0xd6cfc2);
      matLogoDisc.emissiveIntensity = 0.1;
      gridMain.visible = false;
      gridLight.visible = true;
    } else {
      fog.color.setHex(0x110e0c);
      fog.density = sceneMode === 'whitepaper' ? 0.011 : 0.0155;
      ambientLight.intensity = 0.72;
      keyLight.intensity = 2.25;
      pMat.color.setHex(0xe2bc72);
      pMat.blending = THREE.AdditiveBlending;
      pMat.opacity = 0.65;
      matMetalSlate.color.setHex(0x24201c);
      matLogoDisc.emissiveIntensity = 0.28;
      gridMain.visible = true;
      gridLight.visible = false;
    }
    pMat.needsUpdate = true;
  }

  applySceneTheme(state.lightTheme);

  // Pointer Orbit Dragging + 3D Raycast Hover & Click
  var raycaster = new THREE.Raycaster();
  var pointerNdc = new THREE.Vector2(-9, -9);
  var dragActive = false;
  var dragMoved = false;
  var dragStartX = 0;
  var dragStartY = 0;
  var startYaw = 0;
  var startPitch = 0;

  function updatePointerNdc(clientX, clientY) {
    pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    dragActive = true;
    dragMoved = false;
    dragStartX = ev.clientX;
    dragStartY = ev.clientY;
    startYaw = state.dragYaw;
    startPitch = state.dragPitch;
    canvas.classList.add('is-dragging');
    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch (_) {}
  });

  window.addEventListener('pointermove', function (ev) {
    updatePointerNdc(ev.clientX, ev.clientY);
    if (!dragActive) return;
    var dx = ev.clientX - dragStartX;
    var dy = ev.clientY - dragStartY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragMoved = true;
    state.dragYaw = startYaw - dx * 0.0055;
    state.dragPitch = Math.max(-0.62, Math.min(0.68, startPitch + dy * 0.0045));
  });

  window.addEventListener('pointerup', function (ev) {
    if (!dragActive) return;
    dragActive = false;
    canvas.classList.remove('is-dragging');
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch (_) {}

    if (!dragMoved && state.hoveredTarget) {
      handlePickAction(state.hoveredTarget);
    }
  });

  function handlePickAction(mesh) {
    var type = mesh.userData.actionType;
    var payload = mesh.userData.actionPayload;
    if (type === 'pulse') {
      state.pulseTimer = 1.6;
    } else if (type === 'burst') {
      state.burstTimer = 1.8;
    } else if (type === 'pillar') {
      state.selectedPillar = Number(payload) || 0;
      updateSelectedPillarText();
    } else if (type === 'layer') {
      state.activeLayer = String(payload);
      syncLayerUI();
    } else if (type === 'phase') {
      state.selectedPhase = Number(payload) || 0;
      syncPhaseUI();
    } else if (type === 'chapter' && typeof payload === 'number') {
      var targetSec = chapters[payload];
      if (targetSec) targetSec.scrollIntoView({ behavior: state.motionPaused ? 'auto' : 'smooth' });
    }
  }

  window.QthSceneBridge = {
    getMode: function () { return sceneMode; },
    triggerBurst: function () { state.burstTimer = 2.0; },
    triggerPulse: function () { state.pulseTimer = 1.8; },
    focusStation: function (idx) {
      state.orbitMode = true;
      state.chapter = Math.max(0, Math.min(activeWorld.stationCenters.length - 1, Number(idx) || 0));
      syncOrbitUI();
    }
  };

  if (orbitBtn) {
    orbitBtn.addEventListener('click', function () {
      state.orbitMode = !state.orbitMode;
      syncOrbitUI();
    });
  }

  if (toggleTourEndBtn) {
    toggleTourEndBtn.addEventListener('click', function () {
      state.orbitMode = !state.orbitMode;
      syncOrbitUI();
    });
  }

  if (pauseBtn) {
    pauseBtn.addEventListener('click', function () {
      state.motionPaused = !state.motionPaused;
      syncPauseUI();
    });
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      applySceneTheme(!state.lightTheme);
    });
  }

  if (heroPulseBtn) {
    heroPulseBtn.addEventListener('click', function () {
      state.pulseTimer = 1.8;
    });
  }

  if (qubitSlider) {
    qubitSlider.addEventListener('input', function () {
      state.qubits = Number(qubitSlider.value) || 2048;
      syncShorUI();
    });
  }

  if (fireBurstBtn) {
    fireBurstBtn.addEventListener('click', function () {
      state.burstTimer = 2.0;
      fireBurstBtn.disabled = true;
      var oldLabel = fireBurstBtn.textContent;
      fireBurstBtn.textContent = 'Running Quantum Simulation…';
      setTimeout(function () {
        fireBurstBtn.disabled = false;
        fireBurstBtn.textContent = oldLabel;
      }, 1200);
    });
  }

  if (wotComputeBtn) wotComputeBtn.addEventListener('click', syncWinternitzUI);
  if (wotAnimateBtn) {
    wotAnimateBtn.addEventListener('click', function () {
      state.pulseTimer = 2.2;
      syncWinternitzUI();
    });
  }
  if (wotInput) wotInput.addEventListener('input', syncWinternitzUI);
  presetBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var preset = btn.getAttribute('data-wot-preset') || '';
      if (wotInput) wotInput.value = preset;
      syncWinternitzUI();
    });
  });

  if (explodeSlider) {
    explodeSlider.addEventListener('input', function () {
      var val = Number(explodeSlider.value) || 0;
      state.explode = val / 100;
      if (explodeValEl) explodeValEl.textContent = val + '%';
    });
  }

  if (nodesSlider) nodesSlider.addEventListener('input', syncStakingCalcUI);

  layerBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.activeLayer = btn.getAttribute('data-layer') || 'all';
      syncLayerUI();
    });
  });

  phaseBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.selectedPhase = Number(btn.getAttribute('data-roadmap-phase')) || 0;
      syncPhaseUI();
    });
  });

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  var lastTime = performance.now();
  var simTime = 0;
  var camOffsetVec = new THREE.Vector3();
  var camPosDesired = new THREE.Vector3();
  var targetDesired = new THREE.Vector3();
  var tempProjVec = new THREE.Vector3();

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      lastTime = performance.now();
    }
  });

  function animate(now) {
    requestAnimationFrame(animate);
    if (document.hidden) return;

    var dt = Math.max(0, Math.min(0.05, (now - lastTime) * 0.001));
    lastTime = now;

    if (!state.motionPaused) {
      simTime += dt;
    }

    if (state.pulseTimer > 0) state.pulseTimer = Math.max(0, state.pulseTimer - dt);
    if (state.burstTimer > 0) state.burstTimer = Math.max(0, state.burstTimer - dt);

    var diff = state.targetScrollProgress - state.scrollProgress;
    state.scrollProgress = Math.max(
      0,
      Math.min(1, state.scrollProgress + diff * (state.motionPaused ? 1.0 : Math.min(1, dt * 8.5)))
    );

    var isDesktop = window.innerWidth >= 960;
    var numStops = Math.max(2, activeWorld.stationCenters.length);
    if (state.orbitMode) {
      var stIdx = Math.min(numStops - 1, state.chapter);
      var center = activeWorld.stationCenters[stIdx] || activeWorld.stationCenters[0];
      targetDesired.copy(center);
      if (!isDesktop) targetDesired.y -= 1.5;
      if (activeWorld.orbitCamPositions && activeWorld.orbitCamPositions[stIdx]) {
        camPosDesired.copy(activeWorld.orbitCamPositions[stIdx]);
      } else {
        camPosDesired.set(center.x, center.y + 1.6, center.z + 10.8);
      }
    } else {
      var safeT = Math.max(0, Math.min(0.9999, state.scrollProgress));
      activeWorld.camCurve.getPointAt(safeT, camPosDesired);
      activeWorld.targetCurve.getPointAt(safeT, targetDesired);
      if (!isDesktop) {
        var mobIdx = Math.min(numStops - 1, Math.round(safeT * (numStops - 1)));
        var stCenter = activeWorld.stationCenters[mobIdx] || activeWorld.stationCenters[0];
        var dxMob = (stCenter.x - targetDesired.x) * 0.85;
        var dzMob = (stCenter.z - targetDesired.z) * 0.85;
        targetDesired.x += dxMob;
        targetDesired.z += dzMob;
        targetDesired.y = stCenter.y - 1.55;
        if (sceneMode === 'whitepaper') {
          camPosDesired.x += dxMob;
          camPosDesired.z += dzMob;
        } else {
          camPosDesired.x += (stCenter.x - camPosDesired.x) * 0.5;
        }
      }
    }

    camOffsetVec.copy(camPosDesired).sub(targetDesired);
    camOffsetVec.multiplyScalar(state.zoomScale);
    var dist = camOffsetVec.length();
    var baseAzimuth = Math.atan2(camOffsetVec.x, camOffsetVec.z);
    var basePolar = Math.acos(Math.max(-0.98, Math.min(0.98, camOffsetVec.y / Math.max(0.01, dist))));
    var azimuth = baseAzimuth + state.dragYaw + (state.motionPaused ? 0 : Math.sin(simTime * 0.35) * 0.04);
    var polar = Math.max(0.35, Math.min(1.45, basePolar + state.dragPitch));

    camera.position.set(
      targetDesired.x + dist * Math.sin(polar) * Math.sin(azimuth),
      targetDesired.y + dist * Math.cos(polar),
      targetDesired.z + dist * Math.sin(polar) * Math.cos(azimuth)
    );
    camera.lookAt(targetDesired);

    activeWorld.animate(simTime, dt);

    if (!dragActive && pointerNdc.x > -1.1) {
      raycaster.setFromCamera(pointerNdc, camera);
      var hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0 && hits[0].distance < 54) {
        var hitMesh = hits[0].object;
        state.hoveredTarget = hitMesh;
        canvas.classList.add('is-targeting');
        if (calloutEl) {
          calloutEl.hidden = false;
          calloutEl.textContent = hitMesh.userData.pickLabel || '';
          tempProjVec.copy(hits[0].point).project(camera);
          var sx = (tempProjVec.x * 0.5 + 0.5) * window.innerWidth;
          var sy = (-tempProjVec.y * 0.5 + 0.5) * window.innerHeight;
          calloutEl.style.setProperty('--cx', sx.toFixed(1) + 'px');
          calloutEl.style.setProperty('--cy', sy.toFixed(1) + 'px');
        }
      } else {
        state.hoveredTarget = null;
        canvas.classList.remove('is-targeting');
        if (calloutEl) calloutEl.hidden = true;
      }
    }

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
})();
