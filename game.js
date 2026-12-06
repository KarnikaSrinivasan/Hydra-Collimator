/* ==========================================================================
   PROJECT G0691 - HYDRA COLLIMATOR
   Complete 2D Space Puzzle Game (HTML5 Canvas + CSS3 + Vanilla JS)
   ========================================================================== */

(() => {
  'use strict';

  const WORLD_W = 1120;
  const WORLD_H = 660;
  const STORAGE_KEY = 'hydra_collimator_g0691_v1';

  // ==================== UTILITY MATH ====================
  
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const degToRad = (d) => (d * Math.PI) / 180;
  const normAngle = (d) => ((d % 360) + 360) % 360;
  const angleDiff = (a, b) => {
    const d = Math.abs(normAngle(a) - normAngle(b));
    return d > 180 ? 360 - d : d;
  };

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function rayCircleIntersect(ox, oy, dx, dy, cx, cy, r) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) return null;
    const sqrtD = Math.sqrt(disc);
    const t1 = (-b - sqrtD) / 2;
    const t2 = (-b + sqrtD) / 2;
    if (t1 > 0.5) return t1;
    if (t2 > 0.5) return t2;
    return null;
  }

  function rayRectIntersect(ox, oy, dx, dy, rx, ry, rw, rh) {
    let tmin = -Infinity;
    let tmax = Infinity;

    if (Math.abs(dx) > 1e-8) {
      const tx1 = (rx - ox) / dx;
      const tx2 = (rx + rw - ox) / dx;
      tmin = Math.max(tmin, Math.min(tx1, tx2));
      tmax = Math.min(tmax, Math.max(tx1, tx2));
    } else if (ox < rx || ox > rx + rw) {
      return null;
    }

    if (Math.abs(dy) > 1e-8) {
      const ty1 = (ry - oy) / dy;
      const ty2 = (ry + rh - oy) / dy;
      tmin = Math.max(tmin, Math.min(ty1, ty2));
      tmax = Math.min(tmax, Math.max(ty1, ty2));
    } else if (oy < ry || oy > ry + rh) {
      return null;
    }

    if (tmax < Math.max(0.5, tmin)) return null;
    const t = tmin > 0.5 ? tmin : tmax;
    return t > 0.5 ? t : null;
  }

  function pointToRayPerpDist(px, py, ox, oy, dx, dy) {
    return Math.abs((px - ox) * dy - (py - oy) * dx);
  }

  function circleOverlapsRect(cx, cy, cr, r) {
    const closestX = clamp(cx, r.x, r.x + r.w);
    const closestY = clamp(cy, r.y, r.y + r.h);
    return dist(cx, cy, closestX, closestY) < cr;
  }

  // ==================== WEB AUDIO SOUND ENGINE ====================
  class SoundEngine {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.musicStarted = false;
      this.arpTimer = null;
      this.droneOscs = [];
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.5 : 0;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.22;
      this.musicGain.connect(this.masterGain);

      this.startSpaceMusic();
    }

    setEnabled(val) {
      this.enabled = val;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(val ? 0.5 : 0, this.ctx.currentTime, 0.06);
      }
      if (val && !this.ctx) {
        this.init();
      }
    }

    startSpaceMusic() {
      if (!this.ctx || this.musicStarted) return;
      this.musicStarted = true;

      // Deep ambient space pad drone
      const freqs = [55, 82.41, 110.3];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        filter.type = 'lowpass';
        filter.frequency.value = 240 + idx * 80;
        gain.gain.value = idx === 0 ? 0.25 : 0.1;

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);
        osc.start();
        this.droneOscs.push(osc);
      });

      // Subtle space pentatonic shimmer
      const notes = [220, 261.63, 329.63, 392.0, 440, 523.25];
      let step = 0;
      this.arpTimer = setInterval(() => {
        if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = notes[(step * 2 + (step % 3)) % notes.length];
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.045, now + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 2.5);
        step++;
      }, 1900);
    }

    tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    playClick() {
      this.tone(680, 0.07, 'triangle', 0.14, 920);
    }

    playRotate() {
      this.tone(420, 0.08, 'sine', 0.14, 620);
    }

    playBeamToggle(on) {
      if (on) {
        this.tone(240, 0.25, 'sawtooth', 0.12, 760);
        setTimeout(() => this.tone(880, 0.18, 'sine', 0.11, 1120), 60);
      } else {
        this.tone(540, 0.2, 'triangle', 0.12, 160);
      }
    }

    playGateToggle(open) {
      this.tone(open ? 280 : 190, 0.18, 'square', 0.08, open ? 520 : 110);
    }

    playApertureLock() {
      this.tone(587.33, 0.14, 'sine', 0.14);
      setTimeout(() => this.tone(880, 0.22, 'sine', 0.14), 70);
    }

    playBalanceChime() {
      this.tone(523.25, 0.14, 'triangle', 0.13);
      setTimeout(() => this.tone(659.25, 0.18, 'triangle', 0.13), 80);
      setTimeout(() => this.tone(1046.5, 0.26, 'sine', 0.14), 160);
    }

    playLevelComplete() {
      const seq = [523.25, 659.25, 783.99, 1046.5];
      seq.forEach((f, i) => {
        setTimeout(() => this.tone(f, 0.34, 'triangle', 0.16), i * 110);
      });
    }

    playGameOver() {
      const seq = [330, 277.18, 220, 164.81];
      seq.forEach((f, i) => {
        setTimeout(() => this.tone(f, 0.28, 'sawtooth', 0.1), i * 130);
      });
    }

    playError() {
      this.tone(180, 0.15, 'sawtooth', 0.1, 120);
    }
  }

  const sound = new SoundEngine();

  // ==================== ANIMATED SPACE BACKGROUND ====================
  class SpaceBackground {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.stars = [];
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
      const count = Math.floor((this.canvas.width * this.canvas.height) / 9000);
      this.stars = Array.from({ length: count }, () => ({
        x: Math.random() * this.canvas.width,
        y: Math.random() * this.canvas.height,
        r: Math.random() * 1.8 + 0.3,
        speed: Math.random() * 14 + 4,
        alpha: Math.random() * 0.7 + 0.25,
        twinkle: Math.random() * Math.PI * 2,
      }));
    }

    updateAndDraw(dt, time) {
      const { ctx, canvas } = this;
      const w = canvas.width;
      const h = canvas.height;

      const grad = ctx.createRadialGradient(w * 0.5, h * 0.4, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
      grad.addColorStop(0, '#091a38');
      grad.addColorStop(0.55, '#050d20');
      grad.addColorStop(1, '#02050e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle glowing nebula blobs
      ctx.save();
      ctx.globalAlpha = 0.14;
      const n1 = ctx.createRadialGradient(w * 0.22, h * 0.3, 10, w * 0.22, h * 0.3, w * 0.3);
      n1.addColorStop(0, '#00b0ff');
      n1.addColorStop(1, 'transparent');
      ctx.fillStyle = n1;
      ctx.fillRect(0, 0, w, h);

      const n2 = ctx.createRadialGradient(w * 0.8, h * 0.72, 10, w * 0.8, h * 0.72, w * 0.32);
      n2.addColorStop(0, '#00e5ff');
      n2.addColorStop(1, 'transparent');
      ctx.fillStyle = n2;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      for (const s of this.stars) {
        s.x -= s.speed * dt;
        if (s.x < -4) {
          s.x = w + 4;
          s.y = Math.random() * h;
        }
        const a = s.alpha * (0.65 + 0.35 * Math.sin(time * 2 + s.twinkle));
        ctx.fillStyle = `rgba(180, 235, 255, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ==================== LEVEL BLUEPRINTS ====================
  function createLevelConfig(levelNum) {
    if (levelNum === 1) {
      return {
        num: 1,
        name: 'LEVEL 1 – THE BEGINNER AQUEDUCT',
        difficulty: 'EASY',
        diffClass: 'easy',
        timeLimit: null, // No countdown timer
        energyMax: 100,
        particleSpeed: 120, // Slow-moving particle beams for Level 1
        hasCanalShift: false,
        hasHydraCore: false,
        targetBalanceText: '50% / 50% (≥40 U/s)',
        minChuteFlow: 40,
        balanceTolerance: 6,
        canals: [
          // Visual canal paths (polylines)
          { pts: [[70, 330], [440, 330], [440, 480], [800, 480]], width: 58 },
          { pts: [[800, 480], [885, 480], [965, 360], [1045, 360]], width: 32 },
          { pts: [[800, 480], [885, 480], [965, 580], [1045, 580]], width: 32 },
        ],
        obstacles: [
          { x: 416, y: 100, w: 48, h: 130, label: 'Bulkhead' },
          { x: 540, y: 270, w: 170, h: 52, label: 'Aqueduct Wall' },
          { x: 185, y: 440, w: 150, h: 74, label: 'Silt Pillar' },
        ],
        movingObstacles: [],
        dynamicWalls: [],
        floodgates: [],
        switches: [],
        sources: [
          {
            id: 'S1',
            label: 'Beam Emitter Alpha',
            x: 110,
            y: 330,
            angle: 0,
            flow: 100,
            energyCost: 25,
            active: false,
          },
        ],
        collimators: [
          {
            id: 'C1',
            label: 'Collimator C-01',
            x: 310,
            y: 205,
            angle: 0,
            movable: true,
            type: 'standard',
            guidePos: { x: 440, y: 330 },
            guideAngle: 90,
          },
          {
            id: 'C2',
            label: 'Collimator C-02',
            x: 440,
            y: 480,
            angle: 180,
            movable: false,
            type: 'standard',
            guideAngle: 0,
          },
        ],
        apertures: [
          {
            id: 'A1',
            label: 'Target Aperture Alpha',
            x: 800,
            y: 480,
            acceptTravelAngle: 0,
            angleTolerance: 22,
            centerTolerance: 18,
            chute: 'V1',
          },
        ],
        diverters: [
          {
            id: 'V1',
            label: 'Delta Chute Diverter',
            x: 885,
            y: 480,
            modes: [
              { a: 0.8, b: 0.2, label: '80% A / 20% B' },
              { a: 0.5, b: 0.5, label: '50% A / 50% B' },
              { a: 0.2, b: 0.8, label: '20% A / 80% B' },
            ],
            modeIndex: 0,
          },
        ],
        chutePositions: {
          A: { x: 1045, y: 360 },
          B: { x: 1045, y: 580 },
        },
        guides: [
          { from: [145, 330], to: [410, 330], text: '1. Activate Emitter (SPACE / Click)' },
          { from: [310, 232], to: [440, 305], text: '2. Drag C-01 into canal & point DOWN (90°)' },
          { from: [475, 480], to: [765, 480], text: '3. Point C-02 RIGHT (0°) & set Diverter 50/50' },
        ],
      };
    }

    if (levelNum === 2) {
      return {
        num: 2,
        name: 'LEVEL 2 – THE BRAIDED DELTA AQUEDUCT',
        difficulty: 'MEDIUM',
        diffClass: 'medium',
        timeLimit: 300, // 5 minutes
        energyMax: 100,
        particleSpeed: 195,
        hasCanalShift: false,
        hasHydraCore: false,
        targetBalanceText: '50% / 50% (≥55 U/s)',
        minChuteFlow: 55,
        balanceTolerance: 6,
        canals: [
          // North braided bypass around moving bulkhead
          { pts: [[65, 160], [240, 160], [240, 80], [670, 80], [670, 160], [835, 160]], width: 48 },
          { pts: [[240, 160], [670, 160]], width: 40 },
          // Center canal
          { pts: [[65, 340], [835, 340]], width: 48 },
          // South diagonal braided canal
          { pts: [[65, 520], [280, 520], [370, 430], [610, 430], [700, 520], [835, 520]], width: 48 },
          // Output feeds
          { pts: [[835, 160], [950, 160], [1045, 210]], width: 28 },
          { pts: [[835, 340], [905, 340], [965, 210], [1045, 210]], width: 24 },
          { pts: [[835, 340], [905, 340], [965, 460], [1045, 460]], width: 24 },
          { pts: [[835, 520], [950, 460], [1045, 460]], width: 28 },
        ],
        obstacles: [
          { x: 445, y: 492, w: 54, h: 56, label: 'Delta Reef' },
          { x: 350, y: 215, w: 180, h: 36, label: 'Divider' },
        ],
        movingObstacles: [
          { x: 455, y: 160, baseY: 160, w: 32, h: 66, amp: 42, speed: 1.8, axis: 'y', label: 'Patrol Bulkhead' },
        ],
        dynamicWalls: [],
        floodgates: [
          {
            id: 'FG1',
            label: 'Manual Silt Lock FG-1',
            x: 410,
            y: 54,
            w: 22,
            h: 52,
            isOpen: false,
            periodic: false,
            purgeTimer: 0,
            cycleTime: 0,
          },
          {
            id: 'FG2',
            label: 'Auto-Silting Lock FG-2',
            x: 520,
            y: 314,
            w: 22,
            h: 52,
            isOpen: false,
            periodic: true,
            openDur: 7,
            closedDur: 5,
            cycleTimer: 1.5,
            purgeTimer: 0,
          },
        ],
        switches: [
          {
            id: 'SW1',
            label: 'Lock Control SW-1 (Manual)',
            x: 421,
            y: 26,
            gateId: 'FG1',
            energyCost: 0,
            mode: 'toggle',
          },
          {
            id: 'SW2',
            label: 'Silt Purge SW-2 (10 Energy)',
            x: 531,
            y: 282,
            gateId: 'FG2',
            energyCost: 10,
            mode: 'purge',
            purgeDuration: 26,
          },
        ],
        sources: [
          { id: 'S1', label: 'Emitter North', x: 90, y: 160, angle: 0, flow: 40, energyCost: 30, active: false },
          { id: 'S2', label: 'Emitter Core', x: 90, y: 340, angle: 0, flow: 40, energyCost: 30, active: false },
          { id: 'S3', label: 'Emitter South', x: 90, y: 520, angle: 0, flow: 40, energyCost: 30, active: false },
        ],
        collimators: [
          { id: 'C1', label: 'Collimator C-01', x: 240, y: 222, angle: 0, movable: true, type: 'standard' },
          { id: 'C2', label: 'Collimator C-02', x: 240, y: 80, angle: 90, movable: false, type: 'standard' },
          { id: 'C3', label: 'Collimator C-03', x: 670, y: 80, angle: 180, movable: false, type: 'standard' },
          { id: 'C4', label: 'Collimator C-04', x: 670, y: 160, angle: 270, movable: false, type: 'standard' },
          { id: 'C5', label: 'Collimator C-05', x: 300, y: 340, angle: 45, movable: false, type: 'standard' },
          { id: 'C6', label: 'Collimator C-06', x: 280, y: 520, angle: 0, movable: false, type: 'standard' },
          { id: 'C7', label: 'Collimator C-07', x: 370, y: 430, angle: 90, movable: false, type: 'standard' },
          { id: 'C8', label: 'Collimator C-08', x: 610, y: 486, angle: 0, movable: true, type: 'standard' },
          { id: 'C9', label: 'Collimator C-09', x: 700, y: 520, angle: 270, movable: false, type: 'standard' },
        ],
        apertures: [
          { id: 'A1', label: 'Aperture North', x: 835, y: 160, acceptTravelAngle: 0, angleTolerance: 14, centerTolerance: 14, chute: 'A' },
          { id: 'A2', label: 'Aperture Center', x: 835, y: 340, acceptTravelAngle: 0, angleTolerance: 14, centerTolerance: 14, chute: 'V1' },
          { id: 'A3', label: 'Aperture South', x: 835, y: 520, acceptTravelAngle: 0, angleTolerance: 14, centerTolerance: 14, chute: 'B' },
        ],
        diverters: [
          {
            id: 'V1',
            label: 'Delta Diverter V-01',
            x: 905,
            y: 340,
            modes: [
              { a: 0.8, b: 0.2, label: '80% A / 20% B' },
              { a: 0.5, b: 0.5, label: '50% A / 50% B' },
              { a: 0.2, b: 0.8, label: '20% A / 80% B' },
            ],
            modeIndex: 0,
          },
        ],
        chutePositions: {
          A: { x: 1045, y: 210 },
          B: { x: 1045, y: 460 },
        },
        guides: [],
      };
    }

    // LEVEL 3 - HARD: The Hydra Core - Final Challenge
    return {
      num: 3,
      name: 'LEVEL 3 – THE HYDRA CORE',
      difficulty: 'HARD',
      diffClass: 'hard',
      timeLimit: 240, // 4 minutes
      energyMax: 120,
      particleSpeed: 235,
      hasCanalShift: true,
      canalShiftPeriod: 22, // Switches between ALPHA and BETA every 22s
      hasHydraCore: true,
      hydraCorePos: { x: 930, y: 330 },
      targetBalanceText: '50% / 50% (60 / 60 U/s)',
      minChuteFlow: 55,
      balanceTolerance: 4,
      canals: [
        // Top canal (S1 -> A1)
        { pts: [[55, 115], [210, 115], [210, 55], [640, 55], [640, 115], [825, 115]], width: 42 },
        // Braided crossover (S2 <-> S3)
        { pts: [[55, 255], [260, 255], [410, 405], [825, 405]], width: 40 },
        { pts: [[55, 405], [260, 405], [410, 255], [825, 255]], width: 40 },
        { pts: [[260, 255], [410, 255]], width: 30 },
        { pts: [[260, 405], [410, 405]], width: 30 },
        // Dynamic bottom canal (S4 -> A4 with Phase A/B branch)
        { pts: [[55, 545], [825, 545]], width: 42 },
        { pts: [[240, 545], [240, 605], [670, 605], [670, 545]], width: 38 },
        // Hydra Core & Chutes
        { pts: [[825, 115], [930, 330]], width: 22 },
        { pts: [[825, 255], [930, 330]], width: 22 },
        { pts: [[825, 405], [930, 330]], width: 22 },
        { pts: [[825, 545], [930, 330]], width: 22 },
        { pts: [[930, 330], [1045, 200]], width: 30 },
        { pts: [[930, 330], [1045, 460]], width: 30 },
      ],
      obstacles: [
        { x: 350, y: 92, w: 50, h: 46, label: 'Core Pylon' },
        // Narrow pathway walls for A2 (y=255) & A3 (y=405)
        { x: 615, y: 215, w: 150, h: 18, label: 'Narrow Slit Wall' },
        { x: 615, y: 277, w: 150, h: 18, label: 'Narrow Slit Wall' },
        { x: 615, y: 365, w: 150, h: 18, label: 'Narrow Slit Wall' },
        { x: 615, y: 427, w: 150, h: 18, label: 'Narrow Slit Wall' },
      ],
      movingObstacles: [
        { x: 680, y: 330, baseY: 330, w: 26, h: 36, amp: 24, speed: 2.3, axis: 'y', label: 'Mid Sentinel' },
        { x: 745, y: 492, baseY: 492, w: 26, h: 36, amp: 20, speed: 2.5, axis: 'y', label: 'Lower Sentinel' },
      ],
      dynamicWalls: [
        // Blocks y=545 during BETA, opens during ALPHA
        { x: 465, y: 522, w: 28, h: 46, activeInPhase: 'BETA', label: 'Canal Shift Gate (BETA)' },
        // Blocks y=605 during ALPHA, opens during BETA
        { x: 465, y: 582, w: 28, h: 46, activeInPhase: 'ALPHA', label: 'Canal Shift Gate (ALPHA)' },
      ],
      floodgates: [
        {
          id: 'FG1',
          label: 'Auto-Silting Lock FG-1',
          x: 390,
          y: 32,
          w: 22,
          h: 46,
          isOpen: false,
          periodic: true,
          openDur: 6,
          closedDur: 6,
          cycleTimer: 0,
          purgeTimer: 0,
        },
        {
          id: 'FG2',
          label: 'Auto-Silting Lock FG-2',
          x: 550,
          y: 232,
          w: 22,
          h: 46,
          isOpen: false,
          periodic: true,
          openDur: 6,
          closedDur: 6,
          cycleTimer: 2,
          purgeTimer: 0,
        },
        {
          id: 'FG3',
          label: 'Manual Silt Lock FG-3',
          x: 550,
          y: 382,
          w: 22,
          h: 46,
          isOpen: false,
          periodic: false,
          purgeTimer: 0,
        },
      ],
      switches: [
        { id: 'SW1', label: 'Purge Lock SW-1 (10E)', x: 401, y: 15, gateId: 'FG1', energyCost: 10, mode: 'purge', purgeDuration: 30 },
        { id: 'SW2', label: 'Purge Lock SW-2 (10E)', x: 561, y: 206, gateId: 'FG2', energyCost: 10, mode: 'purge', purgeDuration: 30 },
        { id: 'SW3', label: 'Manual Lock SW-3 (Free)', x: 561, y: 356, gateId: 'FG3', energyCost: 0, mode: 'toggle' },
      ],
      sources: [
        { id: 'S1', label: 'Emitter I (40 U/s)', x: 80, y: 115, angle: 0, flow: 40, energyCost: 25, active: false },
        { id: 'S2', label: 'Emitter II (40 U/s)', x: 80, y: 255, angle: 0, flow: 40, energyCost: 25, active: false },
        { id: 'S3', label: 'Emitter III (20 U/s)', x: 80, y: 405, angle: 0, flow: 20, energyCost: 25, active: false },
        { id: 'S4', label: 'Emitter IV (20 U/s)', x: 80, y: 545, angle: 0, flow: 20, energyCost: 25, active: false },
      ],
      collimators: [
        { id: 'C1', label: 'Collimator C-01', x: 210, y: 115, angle: 0, movable: false, type: 'standard' },
        { id: 'C2', label: 'Collimator C-02', x: 210, y: 55, angle: 180, movable: false, type: 'standard' },
        { id: 'C3', label: 'Collimator C-03', x: 640, y: 165, angle: 0, movable: true, type: 'standard' },
        { id: 'C4', label: 'Collimator C-04', x: 640, y: 115, angle: 270, movable: false, type: 'standard' },
        { id: 'C5', label: 'Crossover C-05', x: 260, y: 255, angle: 0, movable: false, type: 'standard' },
        { id: 'C6', label: 'Crossover C-06', x: 260, y: 405, angle: 0, movable: false, type: 'standard' },
        { id: 'C7', label: 'Collimator C-07', x: 410, y: 255, angle: 90, movable: false, type: 'standard' },
        { id: 'C8', label: 'Collimator C-08', x: 410, y: 405, angle: 270, movable: false, type: 'standard' },
        { id: 'C9', label: 'Phase Switch C-09', x: 240, y: 545, angle: 0, movable: false, type: 'standard' },
        { id: 'C10', label: 'Bypass C-10', x: 325, y: 605, angle: 0, movable: true, type: 'standard' },
        { id: 'C11', label: 'Collimator C-11', x: 670, y: 545, angle: 0, movable: false, type: 'standard' },
        { id: 'C12', label: 'Collimator C-12', x: 670, y: 605, angle: 270, movable: false, type: 'standard' },
      ],
      apertures: [
        { id: 'A1', label: 'Aperture I (Chute A)', x: 825, y: 115, acceptTravelAngle: 0, angleTolerance: 11, centerTolerance: 11, chute: 'A' },
        { id: 'A2', label: 'Aperture II (Chute A)', x: 825, y: 255, acceptTravelAngle: 0, angleTolerance: 11, centerTolerance: 11, chute: 'A' },
        { id: 'A3', label: 'Aperture III (Chute B)', x: 825, y: 405, acceptTravelAngle: 0, angleTolerance: 11, centerTolerance: 11, chute: 'B' },
        { id: 'A4', label: 'Aperture IV (Chute B)', x: 825, y: 545, acceptTravelAngle: 0, angleTolerance: 11, centerTolerance: 11, chute: 'B' },
      ],
      diverters: [],
      chutePositions: {
        A: { x: 1045, y: 200 },
        B: { x: 1045, y: 460 },
      },
      guides: [],
    };
  }

  // ==================== GAME CONTROLLER ====================
  class HydraCollimatorGame {
    constructor() {
      this.bg = new SpaceBackground(document.getElementById('bg-canvas'));
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');

      this.screenState = 'menu'; // menu | playing | paused | complete | gameover
      this.unlockedLevel = 1;
      this.completedLevels = new Set();
      this.levelScores = { 1: 0, 2: 0, 3: 0 };
      this.levelTimes = { 1: 0, 2: 0, 3: 0 };
      this.loadProgress();

      this.currentLevelNum = 1;
      this.level = null;
      this.elapsedTime = 0;
      this.timeRemaining = null;
      this.simTime = 0;
      this.canalPhase = 'ALPHA';
      this.canalPhaseTimer = 22;

      this.energyUsed = 0;
      this.chuteA = 0;
      this.chuteB = 0;
      this.isBalanced = false;
      this.wasBalanced = false;
      this.hydraCharge = 0;
      this.winHoldTimer = 0;

      this.raySegments = [];
      this.sparks = [];
      this.selectedEntity = null; // { kind: 'collimator'|'source'|'switch'|'diverter', ref }
      this.lastSourceId = null;

      this.keysHeld = new Set();
      this.dragState = null;

      this.lastFrame = performance.now();
      this.bindUI();
      this.bindInput();
      this.refreshMenuProgress();
      requestAnimationFrame((ts) => this.loop(ts));
    }

    loadProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const data = JSON.parse(raw);
          this.unlockedLevel = clamp(data.unlockedLevel || 1, 1, 3);
          this.completedLevels = new Set(data.completedLevels || []);
          if (data.levelScores) this.levelScores = { ...this.levelScores, ...data.levelScores };
          if (data.levelTimes) this.levelTimes = { ...this.levelTimes, ...data.levelTimes };
        }
      } catch (_) {}
    }

    saveProgress() {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            unlockedLevel: this.unlockedLevel,
            completedLevels: Array.from(this.completedLevels),
            levelScores: this.levelScores,
            levelTimes: this.levelTimes,
          })
        );
      } catch (_) {}
    }

    // ==================== UI & SCREEN NAVIGATION ====================
    showScreen(id) {
      document.querySelectorAll('.screen').forEach((el) => el.classList.add('hidden'));
      document.getElementById(id).classList.remove('hidden');
    }

    hideOverlays() {
      document.querySelectorAll('.game-overlay').forEach((el) => el.classList.add('hidden'));
    }

    refreshMenuProgress() {
      for (let i = 1; i <= 3; i++) {
        const card = document.getElementById(`level-card-${i}`);
        const status = document.getElementById(`status-level-${i}`);
        const btn = card.querySelector('.btn-start-level');
        const unlocked = i <= this.unlockedLevel;
        const done = this.completedLevels.has(i);

        card.classList.toggle('locked', !unlocked);
        btn.disabled = !unlocked;
        if (done) {
          status.textContent = '✓ COMPLETED';
          status.className = 'lock-status completed';
          btn.textContent = `REPLAY SECTOR ${i}`;
        } else if (unlocked) {
          status.textContent = 'UNLOCKED';
          status.className = 'lock-status unlocked';
          btn.textContent = `LAUNCH SECTOR ${i}`;
        } else {
          status.textContent = '🔒 LOCKED';
          status.className = 'lock-status locked';
          btn.textContent = 'LOCKED';
        }
      }
    }

    toggleSound() {
      const next = !sound.enabled;
      sound.setEnabled(next);
      sound.playClick();
      const label = next ? 'ON' : 'OFF';
      document.getElementById('sound-menu-label').textContent = label;
      const hudBtn = document.getElementById('btn-sound-hud');
      hudBtn.textContent = `SOUND: ${label}`;
      document.getElementById('btn-sound-menu').classList.toggle('sound-off', !next);
      hudBtn.classList.toggle('sound-off', !next);
    }

    bindUI() {
      document.getElementById('btn-play').addEventListener('click', () => {
        sound.init();
        sound.playClick();
        this.startLevel(this.unlockedLevel);
      });

      document.getElementById('btn-level-select').addEventListener('click', () => {
        sound.init();
        sound.playClick();
        this.refreshMenuProgress();
        this.showScreen('level-select-screen');
      });

      document.getElementById('btn-close-levels').addEventListener('click', () => {
        sound.playClick();
        this.showScreen('main-menu');
      });

      document.getElementById('btn-how-to-play').addEventListener('click', () => {
        sound.init();
        sound.playClick();
        this.showScreen('how-to-play-screen');
      });

      document.getElementById('btn-close-howto').addEventListener('click', () => {
        sound.playClick();
        this.showScreen('main-menu');
      });

      document.getElementById('btn-howto-play-now').addEventListener('click', () => {
        sound.init();
        sound.playClick();
        this.startLevel(1);
      });

      document.getElementById('btn-sound-menu').addEventListener('click', () => this.toggleSound());
      document.getElementById('btn-sound-hud').addEventListener('click', () => this.toggleSound());

      document.querySelectorAll('.btn-start-level').forEach((btn) => {
        btn.addEventListener('click', () => {
          const lvl = Number(btn.dataset.level);
          if (lvl <= this.unlockedLevel) {
            sound.init();
            sound.playClick();
            this.startLevel(lvl);
          }
        });
      });

      // HUD Buttons
      document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-restart').addEventListener('click', () => this.restartLevel());
      document.getElementById('btn-menu').addEventListener('click', () => this.returnToMenu());

      // Inspector quick action buttons
      document.getElementById('btn-sel-rotate').addEventListener('click', () => this.interactSelected());
      document.getElementById('btn-sel-beam').addEventListener('click', () => this.toggleSelectedBeam());

      // Overlays
      document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-pause-restart').addEventListener('click', () => this.restartLevel());
      document.getElementById('btn-pause-menu').addEventListener('click', () => this.returnToMenu());

      document.getElementById('btn-next-level').addEventListener('click', () => {
        sound.playClick();
        this.startLevel(Math.min(3, this.currentLevelNum + 1));
      });
      document.getElementById('btn-complete-replay').addEventListener('click', () => this.restartLevel());
      document.getElementById('btn-complete-menu').addEventListener('click', () => this.returnToMenu());

      document.getElementById('btn-final-restart').addEventListener('click', () => {
        sound.playClick();
        this.levelScores = { 1: 0, 2: 0, 3: 0 };
        this.levelTimes = { 1: 0, 2: 0, 3: 0 };
        this.startLevel(1);
      });
      document.getElementById('btn-final-menu').addEventListener('click', () => this.returnToMenu());

      document.getElementById('btn-gameover-retry').addEventListener('click', () => this.restartLevel());
      document.getElementById('btn-gameover-menu').addEventListener('click', () => this.returnToMenu());
    }

    // ==================== LEVEL LIFECYCLE ====================
    startLevel(num) {
      this.currentLevelNum = num;
      this.level = createLevelConfig(num);
      this.elapsedTime = 0;
      this.timeRemaining = this.level.timeLimit;
      this.simTime = 0;
      this.canalPhase = 'ALPHA';
      this.canalPhaseTimer = this.level.canalShiftPeriod || 22;
      this.hydraCharge = 0;
      this.winHoldTimer = 0;
      this.wasBalanced = false;
      this.sparks = [];
      this.dragState = null;

      // Default selection: first source or first collimator so SPACE/WASD work right away
      this.lastSourceId = this.level.sources[0]?.id || null;
      if (this.level.collimators[0]) {
        this.selectedEntity = { kind: 'collimator', ref: this.level.collimators[0] };
      } else if (this.level.sources[0]) {
        this.selectedEntity = { kind: 'source', ref: this.level.sources[0] };
      } else {
        this.selectedEntity = null;
      }

      this.hideOverlays();
      this.showScreen('game-screen');
      this.screenState = 'playing';

      const phaseBanner = document.getElementById('canal-phase-banner');
      phaseBanner.classList.toggle('hidden', !this.level.hasCanalShift);

      this.recomputeBeamsAndState(true);
      this.updateHUD();
    }

    restartLevel() {
      sound.playClick();
      this.startLevel(this.currentLevelNum);
    }

    returnToMenu() {
      sound.playClick();
      this.hideOverlays();
      this.screenState = 'menu';
      this.refreshMenuProgress();
      this.showScreen('main-menu');
    }

    togglePause() {
      if (this.screenState === 'playing') {
        sound.playClick();
        this.screenState = 'paused';
        document.getElementById('overlay-pause').classList.remove('hidden');
      } else if (this.screenState === 'paused') {
        sound.playClick();
        this.screenState = 'playing';
        document.getElementById('overlay-pause').classList.add('hidden');
      }
    }

    // ==================== INPUT HANDLING ====================
    bindInput() {
      window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
          if (this.screenState === 'playing' || this.screenState === 'paused') {
            e.preventDefault();
          }
        }

        if (key === 'escape') {
          if (this.screenState !== 'menu') {
            this.returnToMenu();
          }
          return;
        }

        if (this.screenState === 'menu') return;

        if (key === 'p') {
          if (this.screenState === 'playing' || this.screenState === 'paused') {
            this.togglePause();
          }
          return;
        }

        if (key === 'r') {
          if (this.screenState === 'playing' || this.screenState === 'paused' || this.screenState === 'gameover') {
            this.restartLevel();
          }
          return;
        }

        if (this.screenState !== 'playing') return;

        this.keysHeld.add(key);

        if (key === 'e') {
          this.interactSelected();
        } else if (key === ' ') {
          this.toggleSelectedBeam();
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keysHeld.delete(e.key.toLowerCase());
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (this.screenState !== 'playing') return;
        sound.init();
        const pt = this.getCanvasPoint(e);
        const hit = this.hitTest(pt.x, pt.y);
        if (!hit) {
          this.selectedEntity = null;
          this.updateHUD();
          return;
        }

        this.selectedEntity = hit;
        if (hit.kind === 'source') {
          this.lastSourceId = hit.ref.id;
        }

        this.dragState = {
          hit,
          startX: pt.x,
          startY: pt.y,
          origX: hit.ref.x,
          origY: hit.ref.y,
          moved: false,
        };
        this.updateHUD();
      });

      window.addEventListener('mousemove', (e) => {
        if (!this.dragState || this.screenState !== 'playing') return;
        const pt = this.getCanvasPoint(e);
        const dx = pt.x - this.dragState.startX;
        const dy = pt.y - this.dragState.startY;
        if (Math.hypot(dx, dy) > 5) {
          this.dragState.moved = true;
        }

        const { hit, origX, origY } = this.dragState;
        if (this.dragState.moved && hit.kind === 'collimator' && hit.ref.movable) {
          let nx = clamp(origX + dx, 48, WORLD_W - 140);
          let ny = clamp(origY + dy, 38, WORLD_H - 38);

          // Gentle snap to 5px grid for clean alignment
          nx = Math.round(nx / 5) * 5;
          ny = Math.round(ny / 5) * 5;

          if (!this.collidesWithWalls(nx, ny, 22)) {
            hit.ref.x = nx;
            hit.ref.y = ny;
            this.recomputeBeamsAndState();
            this.updateHUD();
          }
        }
      });

      window.addEventListener('mouseup', () => {
        if (!this.dragState) return;
        const { hit, moved } = this.dragState;
        this.dragState = null;

        if (!moved && this.screenState === 'playing') {
          // Click without drag -> rotate or toggle!
          this.activateEntityAction(hit);
        }
      });
    }

    getCanvasPoint(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * WORLD_W,
        y: ((e.clientY - rect.top) / rect.height) * WORLD_H,
      };
    }

    hitTest(x, y) {
      if (!this.level) return null;
      for (const c of this.level.collimators) {
        if (dist(x, y, c.x, c.y) <= 27) return { kind: 'collimator', ref: c };
      }
      for (const s of this.level.sources) {
        if (dist(x, y, s.x, s.y) <= 27) return { kind: 'source', ref: s };
      }
      for (const sw of this.level.switches) {
        if (dist(x, y, sw.x, sw.y) <= 22) return { kind: 'switch', ref: sw };
      }
      for (const dv of this.level.diverters) {
        if (dist(x, y, dv.x, dv.y) <= 26) return { kind: 'diverter', ref: dv };
      }
      return null;
    }

    collidesWithWalls(x, y, r) {
      for (const ob of this.level.obstacles) {
        if (circleOverlapsRect(x, y, r, ob)) return true;
      }
      for (const dw of this.getActiveDynamicWalls()) {
        if (circleOverlapsRect(x, y, r, dw)) return true;
      }
      for (const fg of this.level.floodgates) {
        if (!fg.isOpen && circleOverlapsRect(x, y, r, fg)) return true;
      }
      return false;
    }

    activateEntityAction(entity) {
      if (!entity) return;
      if (entity.kind === 'collimator') {
        entity.ref.angle = normAngle(entity.ref.angle + 45);
        sound.playRotate();
      } else if (entity.kind === 'source') {
        this.toggleSource(entity.ref);
      } else if (entity.kind === 'switch') {
        this.activateSwitch(entity.ref);
      } else if (entity.kind === 'diverter') {
        entity.ref.modeIndex = (entity.ref.modeIndex + 1) % entity.ref.modes.length;
        sound.playRotate();
      }
      this.recomputeBeamsAndState();
      this.updateHUD();
    }

    interactSelected() {
      if (!this.selectedEntity) return;
      this.activateEntityAction(this.selectedEntity);
    }

    toggleSelectedBeam() {
      if (!this.level) return;
      let targetSource = null;
      if (this.selectedEntity && this.selectedEntity.kind === 'source') {
        targetSource = this.selectedEntity.ref;
      } else if (this.lastSourceId) {
        targetSource = this.level.sources.find((s) => s.id === this.lastSourceId) || this.level.sources[0];
      } else {
        targetSource = this.level.sources[0];
      }
      if (!targetSource) return;

      // In multi-source levels, if user presses SPACE when a collimator is selected and the current source is already ON,
      // cycle or toggle conveniently — wait: prompt says "SPACE - Activate or deactivate selected beam".
      // Toggling the selected (or primary/last-selected) beam source cleanly fulfills this!
      this.toggleSource(targetSource);
      this.recomputeBeamsAndState();
      this.updateHUD();
    }

    toggleSource(src) {
      if (src.active) {
        src.active = false;
        sound.playBeamToggle(false);
      } else {
        const projected = this.computeEnergyUsed() + src.energyCost;
        if (projected > this.level.energyMax) {
          sound.playError();
          return;
        }
        src.active = true;
        this.lastSourceId = src.id;
        sound.playBeamToggle(true);
      }
    }

    activateSwitch(sw) {
      const gate = this.level.floodgates.find((g) => g.id === sw.gateId);
      if (!gate) return;

      if (sw.mode === 'toggle') {
        gate.isOpen = !gate.isOpen;
        sound.playGateToggle(gate.isOpen);
      } else if (sw.mode === 'purge') {
        if (gate.purgeTimer > 0) {
          // Deactivate purge to refund energy
          gate.purgeTimer = 0;
          gate.isOpen = false;
          sound.playGateToggle(false);
        } else {
          if (this.computeEnergyUsed() + sw.energyCost > this.level.energyMax) {
            sound.playError();
            return;
          }
          gate.purgeTimer = sw.purgeDuration || 25;
          gate.isOpen = true;
          sound.playGateToggle(true);
        }
      }
    }

    // ==================== SIMULATION & RAYCASTING ====================
    computeEnergyUsed() {
      if (!this.level) return 0;
      let total = 0;
      for (const s of this.level.sources) {
        if (s.active) total += s.energyCost;
      }
      for (const sw of this.level.switches) {
        if (sw.mode === 'purge') {
          const gate = this.level.floodgates.find((g) => g.id === sw.gateId);
          if (gate && gate.purgeTimer > 0) total += sw.energyCost;
        }
      }
      return total;
    }

    getMovingObstacleRects() {
      return this.level.movingObstacles.map((m) => {
        const offset = Math.sin(this.simTime * m.speed) * m.amp;
        const cy = m.axis === 'y' ? m.baseY + offset : m.y;
        return {
          x: m.x - m.w / 2,
          y: cy - m.h / 2,
          w: m.w,
          h: m.h,
          label: m.label,
        };
      });
    }

    getActiveDynamicWalls() {
      return this.level.dynamicWalls.filter((dw) => dw.activeInPhase === this.canalPhase);
    }

    recomputeBeamsAndState(silent = false) {
      if (!this.level) return;

      const prevAligned = new Set(
        this.level.apertures.filter((a) => a.aligned).map((a) => a.id)
      );

      for (const ap of this.level.apertures) {
        ap.aligned = false;
        ap.flowReceived = 0;
        ap.status = 'IDLE';
      }
      for (const c of this.level.collimators) {
        c.energized = false;
      }

      this.energyUsed = this.computeEnergyUsed();
      this.raySegments = [];

      const solidRects = [
        ...this.level.obstacles.map((o) => ({ ...o, kind: 'wall' })),
        ...this.getMovingObstacleRects().map((o) => ({ ...o, kind: 'moving' })),
        ...this.getActiveDynamicWalls().map((o) => ({ ...o, kind: 'dynamic' })),
        ...this.level.floodgates
          .filter((g) => !g.isOpen)
          .map((g) => ({ x: g.x, y: g.y, w: g.w, h: g.h, kind: 'floodgate', gate: g })),
      ];

      for (const src of this.level.sources) {
        if (!src.active) continue;
        this.traceRay(src.x, src.y, src.angle, false, src.flow, src.id, 0, solidRects);
      }

      // Play chime for newly aligned apertures
      if (!silent) {
        for (const ap of this.level.apertures) {
          if (ap.aligned && !prevAligned.has(ap.id)) {
            sound.playApertureLock();
          }
        }
      }

      // Compute Output Chute A & B throughput
      let aFlow = 0;
      let bFlow = 0;
      for (const ap of this.level.apertures) {
        if (!ap.aligned || ap.flowReceived <= 0) continue;
        if (ap.chute === 'A') {
          aFlow += ap.flowReceived;
        } else if (ap.chute === 'B') {
          bFlow += ap.flowReceived;
        } else {
          const dv = this.level.diverters.find((d) => d.id === ap.chute);
          if (dv) {
            const mode = dv.modes[dv.modeIndex];
            aFlow += ap.flowReceived * mode.a;
            bFlow += ap.flowReceived * mode.b;
          }
        }
      }

      this.chuteA = Math.round(aFlow);
      this.chuteB = Math.round(bFlow);
      const hasFlow = this.chuteA > 0 || this.chuteB > 0;
      this.isBalanced =
        hasFlow &&
        this.chuteA >= this.level.minChuteFlow &&
        this.chuteB >= this.level.minChuteFlow &&
        Math.abs(this.chuteA - this.chuteB) <= this.level.balanceTolerance;

      if (!silent && this.isBalanced && !this.wasBalanced && this.allAperturesAligned()) {
        sound.playBalanceChime();
      }
      this.wasBalanced = this.isBalanced;
    }

    traceRay(ox, oy, angleDeg, collimated, flow, ignoreId, depth, solidRects) {
      if (depth > 18) return;

      const rad = degToRad(angleDeg);
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);

      let bestT = Infinity;
      let hitInfo = null;

      // World bounds
      const boundT = rayRectIntersect(ox, oy, dx, dy, 0, 0, WORLD_W, WORLD_H);
      if (boundT !== null && boundT < bestT) {
        bestT = boundT;
        hitInfo = { type: 'bound' };
      }

      // Solid obstacles & closed floodgates
      for (const rect of solidRects) {
        const t = rayRectIntersect(ox, oy, dx, dy, rect.x, rect.y, rect.w, rect.h);
        if (t !== null && t < bestT) {
          bestT = t;
          hitInfo = { type: rect.kind, rect };
        }
      }

      // Collimators
      for (const col of this.level.collimators) {
        if (col.id === ignoreId) continue;
        const t = rayCircleIntersect(ox, oy, dx, dy, col.x, col.y, 22);
        if (t !== null && t < bestT) {
          bestT = t;
          hitInfo = { type: 'collimator', col };
        }
      }

      // Target Apertures
      for (const ap of this.level.apertures) {
        const t = rayCircleIntersect(ox, oy, dx, dy, ap.x, ap.y, 24);
        if (t !== null && t < bestT) {
          bestT = t;
          hitInfo = { type: 'aperture', ap };
        }
      }

      if (!hitInfo || !Number.isFinite(bestT)) return;

      const ex = ox + dx * bestT;
      const ey = oy + dy * bestT;

      this.raySegments.push({
        x1: ox,
        y1: oy,
        x2: ex,
        y2: ey,
        dx,
        dy,
        collimated,
        flow,
        blocked: hitInfo.type === 'floodgate' || hitInfo.type === 'wall' || hitInfo.type === 'moving' || hitInfo.type === 'dynamic',
        blockedByGate: hitInfo.type === 'floodgate',
      });

      if (hitInfo.type === 'collimator') {
        const col = hitInfo.col;
        col.energized = true;
        // Collimator centers, collimates into parallel rays, and redirects along col.angle
        this.traceRay(col.x, col.y, col.angle, true, flow, col.id, depth + 1, solidRects);
      } else if (hitInfo.type === 'aperture') {
        const ap = hitInfo.ap;
        const pDist = pointToRayPerpDist(ap.x, ap.y, ox, oy, dx, dy);
        const aDiff = angleDiff(angleDeg, ap.acceptTravelAngle);

        if (collimated && aDiff <= ap.angleTolerance && pDist <= ap.centerTolerance) {
          ap.aligned = true;
          ap.flowReceived += flow;
          ap.status = 'ALIGNED';
        } else {
          ap.status = !collimated ? 'UNCOLLIMATED' : 'MISALIGNED';
        }
      }
    }

    allAperturesAligned() {
      return this.level && this.level.apertures.every((a) => a.aligned);
    }

    // ==================== UPDATE LOOP ====================
    loop(ts) {
      const dt = Math.min(0.05, (ts - this.lastFrame) / 1000);
      this.lastFrame = ts;

      this.bg.updateAndDraw(dt, ts / 1000);

      if (this.screenState === 'playing' && this.level) {
        this.updateGameplay(dt);
        this.renderGameplay(ts / 1000);
      } else if (this.screenState === 'paused' && this.level) {
        this.renderGameplay(ts / 1000);
      }

      requestAnimationFrame((n) => this.loop(n));
    }

    updateGameplay(dt) {
      this.simTime += dt;
      this.elapsedTime += dt;

      // Keyboard continuous movement for movable selected collimator
      if (this.selectedEntity && this.selectedEntity.kind === 'collimator' && this.selectedEntity.ref.movable) {
        let mx = 0;
        let my = 0;
        if (this.keysHeld.has('w') || this.keysHeld.has('arrowup')) my -= 1;
        if (this.keysHeld.has('s') || this.keysHeld.has('arrowdown')) my += 1;
        if (this.keysHeld.has('a') || this.keysHeld.has('arrowleft')) mx -= 1;
        if (this.keysHeld.has('d') || this.keysHeld.has('arrowright')) mx += 1;

        if (mx !== 0 || my !== 0) {
          const len = Math.hypot(mx, my);
          const speed = 185 * dt;
          const c = this.selectedEntity.ref;
          const nx = clamp(c.x + (mx / len) * speed, 48, WORLD_W - 140);
          const ny = clamp(c.y + (my / len) * speed, 38, WORLD_H - 38);
          if (!this.collidesWithWalls(nx, c.y, 22)) c.x = nx;
          if (!this.collidesWithWalls(c.x, ny, 22)) c.y = ny;
        }
      }

      // Countdown timer (Levels 2 & 3)
      if (this.timeRemaining !== null) {
        this.timeRemaining -= dt;
        if (this.timeRemaining <= 0) {
          this.timeRemaining = 0;
          this.triggerGameOver();
          return;
        }
      }

      // Dynamic canal geometry shift (Level 3)
      if (this.level.hasCanalShift) {
        this.canalPhaseTimer -= dt;
        if (this.canalPhaseTimer <= 0) {
          this.canalPhase = this.canalPhase === 'ALPHA' ? 'BETA' : 'ALPHA';
          this.canalPhaseTimer = this.level.canalShiftPeriod;
          sound.playGateToggle(this.canalPhase === 'ALPHA');
        }
        document.getElementById('canal-phase-text').textContent = this.canalPhase;
        document.getElementById('canal-phase-timer').textContent = `${Math.ceil(this.canalPhaseTimer)}s`;
      }

      // Periodic & purged floodgates
      for (const fg of this.level.floodgates) {
        if (fg.purgeTimer > 0) {
          fg.purgeTimer = Math.max(0, fg.purgeTimer - dt);
          fg.isOpen = true;
          if (fg.purgeTimer === 0 && fg.periodic) {
            fg.cycleTimer = 0;
            fg.isOpen = false;
            sound.playGateToggle(false);
          }
        } else if (fg.periodic) {
          fg.cycleTimer += dt;
          const period = fg.openDur + fg.closedDur;
          const phase = fg.cycleTimer % period;
          const shouldOpen = phase < fg.openDur;
          if (shouldOpen !== fg.isOpen) {
            fg.isOpen = shouldOpen;
          }
        }
      }

      this.recomputeBeamsAndState();

      // Check win condition
      const allAligned = this.allAperturesAligned();
      if (allAligned && this.isBalanced) {
        if (this.level.hasHydraCore) {
          this.hydraCharge = Math.min(1, this.hydraCharge + dt * 1.4);
          if (this.hydraCharge >= 1) {
            this.triggerLevelComplete();
            return;
          }
        } else {
          this.winHoldTimer += dt;
          if (this.winHoldTimer >= 0.45) {
            this.triggerLevelComplete();
            return;
          }
        }
      } else {
        this.hydraCharge = Math.max(0, this.hydraCharge - dt * 1.8);
        this.winHoldTimer = 0;
      }

      this.updateHUD();
    }

    triggerLevelComplete() {
      this.screenState = 'complete';
      sound.playLevelComplete();

      const timeBonus = this.timeRemaining !== null ? Math.round(this.timeRemaining * 12) : Math.max(200, 1200 - Math.round(this.elapsedTime * 8));
      const baseScore = this.currentLevelNum * 1000;
      const levelScore = baseScore + timeBonus;

      this.completedLevels.add(this.currentLevelNum);
      this.levelScores[this.currentLevelNum] = Math.max(this.levelScores[this.currentLevelNum], levelScore);
      this.levelTimes[this.currentLevelNum] = Math.round(this.elapsedTime);

      if (this.currentLevelNum === 1 && this.unlockedLevel < 2) this.unlockedLevel = 2;
      if (this.currentLevelNum === 2 && this.unlockedLevel < 3) this.unlockedLevel = 3;
      this.saveProgress();
      this.updateHUD();

      if (this.currentLevelNum === 3) {
        const totalScore = this.levelScores[1] + this.levelScores[2] + this.levelScores[3];
        const totalTime = this.levelTimes[1] + this.levelTimes[2] + this.levelTimes[3];
        document.getElementById('final-total-score').textContent = totalScore.toLocaleString();
        document.getElementById('final-total-time').textContent = formatTime(totalTime);
        document.getElementById('overlay-mission-complete').classList.remove('hidden');
      } else {
        document.getElementById('complete-title').textContent = `LEVEL ${this.currentLevelNum} COMPLETED!`;
        document.getElementById('complete-subtitle').textContent =
          this.currentLevelNum === 1
            ? 'Level 2 – The Braided Delta Aqueduct is now unlocked.'
            : 'Level 3 – The Hydra Core is now unlocked.';
        document.getElementById('complete-score').textContent = levelScore.toLocaleString();
        document.getElementById('complete-time').textContent = formatTime(this.elapsedTime);
        document.getElementById('complete-balance').textContent = `${this.chuteA} / ${this.chuteB} U/s`;
        document.getElementById('overlay-level-complete').classList.remove('hidden');
      }
    }

    triggerGameOver() {
      this.screenState = 'gameover';
      sound.playGameOver();
      document.getElementById('overlay-gameover').classList.remove('hidden');
    }

    // ==================== HUD UPDATE ====================
    updateHUD() {
      if (!this.level) return;

      document.getElementById('hud-level-name').textContent = this.level.name;
      const diffEl = document.getElementById('hud-difficulty');
      diffEl.textContent = this.level.difficulty;
      diffEl.className = `diff-pill ${this.level.diffClass}`;

      const activeBeams = this.level.sources.filter((s) => s.active).length;
      document.getElementById('hud-beams-status').textContent = `${activeBeams} / ${this.level.sources.length}`;

      const alignedAps = this.level.apertures.filter((a) => a.aligned).length;
      document.getElementById('hud-apertures-status').textContent = `${alignedAps} / ${this.level.apertures.length}`;

      const energyRem = Math.max(0, this.level.energyMax - this.energyUsed);
      const energyPct = (energyRem / this.level.energyMax) * 100;
      const energyBar = document.getElementById('hud-energy-bar');
      energyBar.style.width = `${energyPct}%`;
      energyBar.classList.toggle('low', energyPct <= 20);
      document.getElementById('hud-energy-text').textContent = `${energyRem} / ${this.level.energyMax}`;

      const timerEl = document.getElementById('hud-timer');
      if (this.timeRemaining === null) {
        timerEl.textContent = '∞';
        timerEl.classList.remove('urgent');
      } else {
        timerEl.textContent = formatTime(this.timeRemaining);
        timerEl.classList.toggle('urgent', this.timeRemaining <= 30);
      }

      const runningTotalScore = this.levelScores[1] + this.levelScores[2] + this.levelScores[3];
      document.getElementById('hud-score').textContent = runningTotalScore.toLocaleString();

      // Chutes
      const maxChuteVisual = Math.max(80, this.level.minChuteFlow * 1.6);
      document.getElementById('chute-a-bar').style.width = `${clamp((this.chuteA / maxChuteVisual) * 100, 0, 100)}%`;
      document.getElementById('chute-b-bar').style.width = `${clamp((this.chuteB / maxChuteVisual) * 100, 0, 100)}%`;
      document.getElementById('chute-a-val').textContent = `${this.chuteA} U/s`;
      document.getElementById('chute-b-val').textContent = `${this.chuteB} U/s`;
      document.getElementById('chute-target-text').textContent = this.level.targetBalanceText;

      const balBadge = document.getElementById('chute-balance-badge');
      if (this.chuteA === 0 && this.chuteB === 0) {
        balBadge.textContent = 'NO FLOW';
        balBadge.className = 'balance-badge idle';
      } else if (this.isBalanced) {
        balBadge.textContent = 'BALANCED';
        balBadge.className = 'balance-badge balanced';
      } else {
        balBadge.textContent = 'UNBALANCED';
        balBadge.className = 'balance-badge unbalanced';
      }

      // Selected Component Inspector
      const selName = document.getElementById('sel-name');
      const selMeta = document.getElementById('sel-meta');
      const btnRot = document.getElementById('btn-sel-rotate');
      const btnBeam = document.getElementById('btn-sel-beam');

      if (!this.selectedEntity) {
        selName.textContent = 'None Selected';
        selMeta.textContent = 'Click any collimator, emitter, or switch to control.';
        btnRot.disabled = true;
        btnBeam.disabled = true;
      } else {
        const { kind, ref } = this.selectedEntity;
        btnBeam.disabled = false;
        if (kind === 'collimator') {
          selName.textContent = ref.label;
          selMeta.textContent = `Angle: ${ref.angle}° | ${ref.movable ? 'Movable (WASD / Drag)' : 'Fixed Mount'} | ${ref.energized ? 'Beam Locked' : 'Idle'}`;
          btnRot.disabled = false;
          btnRot.textContent = 'ROTATE +45° (E)';
        } else if (kind === 'source') {
          selName.textContent = ref.label;
          selMeta.textContent = `Status: ${ref.active ? 'ACTIVE' : 'OFFLINE'} | Flow: ${ref.flow} U/s | Energy: ${ref.energyCost}`;
          btnRot.disabled = false;
          btnRot.textContent = 'TOGGLE BEAM (E)';
        } else if (kind === 'switch') {
          const g = this.level.floodgates.find((fg) => fg.id === ref.gateId);
          selName.textContent = ref.label;
          selMeta.textContent = g ? `Gate ${g.isOpen ? 'OPEN' : 'SILTED/CLOSED'}${g.purgeTimer > 0 ? ` (${Math.ceil(g.purgeTimer)}s)` : ''}` : '';
          btnRot.disabled = false;
          btnRot.textContent = 'ACTIVATE SWITCH (E)';
        } else if (kind === 'diverter') {
          selName.textContent = ref.label;
          selMeta.textContent = `Split Mode: ${ref.modes[ref.modeIndex].label}`;
          btnRot.disabled = false;
          btnRot.textContent = 'CYCLE SPLIT (E)';
        }
      }

      // Mission Objectives
      const objs = [
        {
          done: activeBeams >= this.level.sources.length,
          text: `Activate particle beam ${this.level.sources.length > 1 ? `sources (${activeBeams}/${this.level.sources.length})` : 'source'}`,
        },
        {
          done: alignedAps >= this.level.apertures.length,
          text: `Align collimated parallel rays into target apertures (${alignedAps}/${this.level.apertures.length})`,
        },
        {
          done: this.isBalanced,
          text: 'Balance Chute A & Chute B throughput (50% / 50%)',
        },
      ];
      if (this.level.floodgates.length > 0) {
        const openCount = this.level.floodgates.filter((g) => g.isOpen).length;
        objs.push({
          done: openCount === this.level.floodgates.length,
          text: `Clear silted floodgate locks (${openCount}/${this.level.floodgates.length} open)`,
        });
      }
      if (this.level.hasHydraCore) {
        objs.push({
          done: this.hydraCharge >= 1,
          text: `Ignite the Hydra Core (${Math.round(this.hydraCharge * 100)}%)`,
        });
      }

      const ul = document.getElementById('objectives-list');
      ul.innerHTML = objs
        .map(
          (o) =>
            `<li class="${o.done ? 'done' : ''}"><span class="obj-icon">${o.done ? '✔' : '○'}</span><span>${o.text}</span></li>`
        )
        .join('');
    }

    // ==================== CANVAS RENDERING ====================
    renderGameplay(time) {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, WORLD_W, WORLD_H);

      // Background dark tech grid
      ctx.fillStyle = '#040b1a';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.strokeStyle = 'rgba(0, 195, 255, 0.055)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= WORLD_W; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_H);
        ctx.stroke();
      }
      for (let y = 0; y <= WORLD_H; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_W, y);
        ctx.stroke();
      }

      this.drawCanals(ctx);
      this.drawGuides(ctx, time);
      this.drawObstacles(ctx, time);
      this.drawFloodgates(ctx, time);
      this.drawChutesAndCore(ctx, time);
      this.drawRayBeams(ctx, time);
      this.drawApertures(ctx, time);
      this.drawDiverters(ctx);
      this.drawSwitches(ctx);
      this.drawSources(ctx, time);
      this.drawCollimators(ctx, time);
    }

    drawCanals(ctx) {
      for (const canal of this.level.canals) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Outer metallic aqueduct casing
        ctx.strokeStyle = '#0f2447';
        ctx.lineWidth = canal.width + 10;
        ctx.beginPath();
        canal.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();

        // Inner dark vacuum channel bed
        ctx.strokeStyle = '#07142b';
        ctx.lineWidth = canal.width;
        ctx.stroke();

        // Subtle glowing cyan canal centerline
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.16)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 10]);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawGuides(ctx, time) {
      if (!this.level.guides || this.level.guides.length === 0) return;
      ctx.save();
      ctx.font = '12px Consolas, monospace';
      for (const g of this.level.guides) {
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(g.from[0], g.from[1]);
        ctx.lineTo(g.to[0], g.to[1]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(125, 249, 255, 0.85)';
        ctx.fillText(g.text, g.from[0], g.from[1] - 28);
      }

      // Highlight hint drop zone for C1 in Level 1 until placed
      const c1 = this.level.collimators.find((c) => c.guidePos);
      if (c1 && dist(c1.x, c1.y, c1.guidePos.x, c1.guidePos.y) > 16) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 4);
        ctx.strokeStyle = `rgba(0, 230, 118, ${0.35 + pulse * 0.45})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(c1.guidePos.x, c1.guidePos.y, 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawObstacles(ctx, time) {
      const drawBlock = (r, color, border, label) => {
        ctx.save();
        ctx.fillStyle = color;
        ctx.strokeStyle = border;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, 6);
        ctx.fill();
        ctx.stroke();

        // Diagonal hazard hash
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        for (let i = 6; i < r.w + r.h; i += 12) {
          ctx.beginPath();
          ctx.moveTo(r.x + Math.min(i, r.w), r.y + Math.max(0, i - r.w));
          ctx.lineTo(r.x + Math.max(0, i - r.h), r.y + Math.min(i, r.h));
          ctx.stroke();
        }
        if (label) {
          ctx.fillStyle = 'rgba(180,210,245,0.5)';
          ctx.font = '10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 3);
        }
        ctx.restore();
      };

      for (const ob of this.level.obstacles) {
        drawBlock(ob, '#13233e', '#2d4c7c');
      }

      for (const mo of this.getMovingObstacleRects()) {
        drawBlock(mo, '#2b1b2e', '#ff7043', 'MOVING');
      }

      // Dynamic canal walls
      for (const dw of this.level.dynamicWalls) {
        const active = dw.activeInPhase === this.canalPhase;
        if (active) {
          drawBlock(dw, '#33220a', '#ffb300', 'SHIFT');
        } else {
          ctx.save();
          ctx.strokeStyle = `rgba(255, 179, 0, ${0.22 + 0.1 * Math.sin(time * 4)})`;
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(dw.x, dw.y, dw.w, dw.h);
          ctx.restore();
        }
      }
    }

    drawFloodgates(ctx, time) {
      for (const fg of this.level.floodgates) {
        ctx.save();
        if (fg.isOpen) {
          ctx.fillStyle = 'rgba(0, 230, 118, 0.12)';
          ctx.strokeStyle = '#00e676';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(fg.x, fg.y, fg.w, fg.h);
          ctx.setLineDash([]);
          ctx.fillStyle = '#00e676';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(fg.purgeTimer > 0 ? `PURGED ${Math.ceil(fg.purgeTimer)}s` : 'OPEN', fg.x + fg.w / 2, fg.y + fg.h + 13);
        } else {
          // Closed silted lock with warning stripes
          ctx.fillStyle = '#4a2610';
          ctx.strokeStyle = '#ff6d00';
          ctx.lineWidth = 2.5;
          ctx.fillRect(fg.x, fg.y, fg.w, fg.h);
          ctx.strokeRect(fg.x, fg.y, fg.w, fg.h);

          // Animated silt particles inside lock
          ctx.fillStyle = `rgba(255, 179, 0, ${0.55 + 0.35 * Math.sin(time * 6)})`;
          for (let i = 0; i < 4; i++) {
            const sy = fg.y + 8 + ((i * 11 + time * 18) % (fg.h - 14));
            ctx.fillRect(fg.x + 4, sy, fg.w - 8, 3);
          }

          ctx.fillStyle = '#ffb300';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('SILTED BLOCKED', fg.x + fg.w / 2, fg.y + fg.h + 13);
        }
        ctx.restore();
      }
    }

    drawSwitches(ctx) {
      for (const sw of this.level.switches) {
        const gate = this.level.floodgates.find((g) => g.id === sw.gateId);
        const isSel = this.selectedEntity?.kind === 'switch' && this.selectedEntity.ref.id === sw.id;
        const active = gate && (gate.purgeTimer > 0 || (!gate.periodic && gate.isOpen));

        ctx.save();
        ctx.fillStyle = active ? '#0b3b2c' : '#2a1c08';
        ctx.strokeStyle = isSel ? '#ffffff' : active ? '#00e676' : '#ffb300';
        ctx.lineWidth = isSel ? 3 : 2;
        ctx.beginPath();
        ctx.roundRect(sw.x - 16, sw.y - 11, 32, 22, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = active ? '#00e676' : '#ffd54f';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(sw.id, sw.x, sw.y + 3);
        ctx.restore();
      }
    }

    drawRayBeams(ctx, time) {
      const pSpeed = this.level.particleSpeed;

      for (const seg of this.raySegments) {
        const segLen = dist(seg.x1, seg.y1, seg.x2, seg.y2);
        const nx = -seg.dy;
        const ny = seg.dx;

        ctx.save();
        // Outer glow
        ctx.strokeStyle = seg.collimated ? 'rgba(0, 229, 255, 0.28)' : 'rgba(41, 121, 255, 0.25)';
        ctx.lineWidth = seg.collimated ? 12 : 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        if (seg.collimated) {
          // 3 crisp parallel collimated rays!
          const offsets = [-5, 0, 5];
          offsets.forEach((off, idx) => {
            ctx.strokeStyle = idx === 1 ? '#b2faff' : '#00d8ff';
            ctx.lineWidth = idx === 1 ? 2.4 : 1.3;
            ctx.beginPath();
            ctx.moveTo(seg.x1 + nx * off, seg.y1 + ny * off);
            ctx.lineTo(seg.x2 + nx * off, seg.y2 + ny * off);
            ctx.stroke();
          });
        } else {
          // Uncollimated diverging rays!
          const spread = Math.min(22, segLen * 0.05);
          [-1, 0, 1].forEach((dir) => {
            ctx.strokeStyle = dir === 0 ? '#7ab8ff' : 'rgba(80, 165, 255, 0.65)';
            ctx.lineWidth = dir === 0 ? 2.2 : 1.4;
            ctx.beginPath();
            ctx.moveTo(seg.x1, seg.y1);
            ctx.lineTo(seg.x2 + nx * spread * dir, seg.y2 + ny * spread * dir);
            ctx.stroke();
          });
        }

        // Animated traveling particles showing beam flow direction
        const spacing = 36;
        const offset = (time * pSpeed) % spacing;
        ctx.fillStyle = '#ffffff';
        for (let d = offset; d < segLen; d += spacing) {
          const px = seg.x1 + seg.dx * d;
          const py = seg.y1 + seg.dy * d;
          ctx.beginPath();
          ctx.arc(px, py, seg.collimated ? 2.6 : 2.2, 0, Math.PI * 2);
          ctx.fill();

          // Tiny directional chevron
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(px - seg.dx * 5 + nx * 3.5, py - seg.dy * 5 + ny * 3.5);
          ctx.lineTo(px + seg.dx * 2, py + seg.dy * 2);
          ctx.lineTo(px - seg.dx * 5 - nx * 3.5, py - seg.dy * 5 - ny * 3.5);
          ctx.stroke();
        }

        // Impact spark if blocked
        if (seg.blocked) {
          ctx.fillStyle = seg.blockedByGate ? '#ffb300' : '#ff5252';
          ctx.beginPath();
          ctx.arc(seg.x2, seg.y2, 5 + Math.sin(time * 16) * 2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    drawSources(ctx, time) {
      for (const s of this.level.sources) {
        const isSel = this.selectedEntity?.kind === 'source' && this.selectedEntity.ref.id === s.id;
        ctx.save();
        ctx.translate(s.x, s.y);

        // Selection ring
        if (isSel) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(0, 0, 29, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.rotate(degToRad(s.angle));
        ctx.fillStyle = s.active ? '#0b355c' : '#131d31';
        ctx.strokeStyle = s.active ? '#00e5ff' : '#506a92';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-20, -18, 38, 36, 8);
        ctx.fill();
        ctx.stroke();

        // Emitter nozzle
        ctx.fillStyle = s.active ? '#7df9ff' : '#3d5170';
        ctx.fillRect(14, -7, 10, 14);

        // Pulsing core
        ctx.fillStyle = s.active ? `rgba(0, 229, 255, ${0.7 + 0.3 * Math.sin(time * 6)})` : '#2a3954';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Label
        ctx.save();
        ctx.fillStyle = s.active ? '#7df9ff' : '#8aa4c8';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${s.id} ${s.active ? 'ON' : 'OFF'}`, s.x, s.y + 32);
        ctx.restore();
      }
    }

    drawCollimators(ctx, time) {
      for (const c of this.level.collimators) {
        const isSel = this.selectedEntity?.kind === 'collimator' && this.selectedEntity.ref.id === c.id;
        ctx.save();
        ctx.translate(c.x, c.y);

        if (isSel) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, 30, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Outer ring indicates movable (bright cyan dashed/double) vs fixed (slate)
        ctx.fillStyle = c.energized ? '#082c4d' : '#0f1c33';
        ctx.strokeStyle = c.energized ? '#00e676' : c.movable ? '#00e5ff' : '#58749e';
        ctx.lineWidth = c.movable ? 2.8 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (c.movable) {
          ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Rotating lens & directional arrow
        ctx.rotate(degToRad(c.angle));
        ctx.strokeStyle = c.energized ? '#7df9ff' : '#8eb8e5';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-10, -10);
        ctx.lineTo(14, 0);
        ctx.lineTo(-10, 10);
        ctx.stroke();

        // Parallel slit bars
        ctx.strokeStyle = c.energized ? '#00e676' : '#4a6b96';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, -13);
        ctx.lineTo(8, -13);
        ctx.moveTo(-4, 13);
        ctx.lineTo(8, 13);
        ctx.stroke();

        if (c.energized) {
          ctx.fillStyle = `rgba(0, 230, 118, ${0.45 + 0.25 * Math.sin(time * 7)})`;
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        ctx.save();
        ctx.fillStyle = c.energized ? '#00e676' : '#9ab4d6';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${c.id} (${c.angle}°)`, c.x, c.y - 28);
        ctx.restore();
      }
    }

    drawApertures(ctx, time) {
      for (const ap of this.level.apertures) {
        ctx.save();
        ctx.translate(ap.x, ap.y);

        const color = ap.aligned ? '#00e676' : ap.status === 'IDLE' ? '#3b5c85' : '#ffb300';
        ctx.fillStyle = ap.aligned ? 'rgba(0, 230, 118, 0.18)' : 'rgba(12, 26, 52, 0.9)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glowing target rings
        ctx.strokeStyle = ap.aligned ? `rgba(125, 249, 255, ${0.6 + 0.3 * Math.sin(time * 6)})` : 'rgba(138, 164, 200, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.stroke();

        // Acceptance slit facing left (acceptTravelAngle = 0)
        ctx.fillStyle = color;
        ctx.fillRect(-26, -5, 10, 10);

        ctx.restore();

        ctx.save();
        ctx.fillStyle = color;
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(ap.aligned ? `${ap.id}: ALIGNED` : `${ap.id}: ${ap.status}`, ap.x, ap.y - 30);
        ctx.restore();
      }
    }

    drawDiverters(ctx) {
      for (const dv of this.level.diverters) {
        const isSel = this.selectedEntity?.kind === 'diverter' && this.selectedEntity.ref.id === dv.id;
        const mode = dv.modes[dv.modeIndex];
        const balanced = mode.a === 0.5;

        ctx.save();
        ctx.fillStyle = balanced ? '#09342b' : '#2f2009';
        ctx.strokeStyle = isSel ? '#ffffff' : balanced ? '#00e676' : '#ffb300';
        ctx.lineWidth = isSel ? 3 : 2.2;
        ctx.beginPath();
        ctx.arc(dv.x, dv.y, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = balanced ? '#00e676' : '#ffd54f';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(mode.a * 100)}/${Math.round(mode.b * 100)}`, dv.x, dv.y + 4);
        ctx.fillText('DIVERTER', dv.x, dv.y - 27);
        ctx.restore();
      }
    }

    drawChutesAndCore(ctx, time) {
      // Optional Hydra Core in Level 3
      if (this.level.hasHydraCore && this.level.hydraCorePos) {
        const { x, y } = this.level.hydraCorePos;
        ctx.save();
        const glow = this.hydraCharge > 0 ? 0.5 + this.hydraCharge * 0.5 : 0.2;
        ctx.fillStyle = `rgba(0, 229, 255, ${glow * 0.3})`;
        ctx.strokeStyle = this.hydraCharge > 0 ? '#00e676' : '#00b0ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Spinning inner core ring
        ctx.translate(x, y);
        ctx.rotate(time * (1 + this.hydraCharge * 5));
        ctx.strokeStyle = '#7df9ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(-16, -16, 32, 32);
        ctx.restore();

        ctx.save();
        ctx.fillStyle = '#7df9ff';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('HYDRA CORE', x, y + 48);
        ctx.restore();
      }

      // Output Chutes A and B
      const drawChute = (key, pos, val, color) => {
        ctx.save();
        ctx.fillStyle = '#071832';
        ctx.strokeStyle = this.isBalanced ? '#00e676' : color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(pos.x - 42, pos.y - 30, 84, 60, 10);
        ctx.fill();
        ctx.stroke();

        // Animated flow level bar inside chute tank
        const fillPct = clamp(val / Math.max(60, this.level.minChuteFlow * 1.4), 0, 1);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.28 + 0.1 * Math.sin(time * 5);
        const h = 48 * fillPct;
        ctx.fillRect(pos.x - 36, pos.y + 24 - h, 72, h);
        ctx.globalAlpha = 1;

        ctx.fillStyle = '#e8f4ff';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`CHUTE ${key}`, pos.x, pos.y - 8);
        ctx.fillStyle = '#7df9ff';
        ctx.fillText(`${val} U/s`, pos.x, pos.y + 12);
        ctx.restore();
      };

      drawChute('A', this.level.chutePositions.A, this.chuteA, '#00b0ff');
      drawChute('B', this.level.chutePositions.B, this.chuteB, '#00e676');
    }
  }

  // ==================== BOOTSTRAP ====================
  window.addEventListener('DOMContentLoaded', () => {
    window.hydraGame = new HydraCollimatorGame();
  });
})();
