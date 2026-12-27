// =============================================================
//  AI Air Pencil Drawer v2 — app.js
//  Dynamic edition: brush modes, particles, gestures, smooth
// =============================================================

// ── DOM refs ──────────────────────────────────────────────────
const splashEl      = document.getElementById('splash');
const appEl         = document.getElementById('app');
const video         = document.getElementById('videoEl');
const bgCanvas      = document.getElementById('bgCanvas');
const drawCanvas    = document.getElementById('drawCanvas');
const particleCanvas= document.getElementById('particleCanvas');
const overlayCanvas = document.getElementById('overlay');
const dot           = document.getElementById('dot');
const statusText    = document.getElementById('statusText');
const gestureHint   = document.getElementById('gestureHint');
const gestureLabel  = document.getElementById('gestureLabel');
const coordLabel    = document.getElementById('coordLabel');
const strokeCountEl = document.getElementById('strokeCount');
const pointCountEl  = document.getElementById('pointCount');
const fpsCountEl    = document.getElementById('fpsCount');
const sizeVal       = document.getElementById('sizeVal');
const opacityVal    = document.getElementById('opacityVal');

const bgc  = bgCanvas.getContext('2d');
const dc   = drawCanvas.getContext('2d');
const pc   = particleCanvas.getContext('2d');
const oc   = overlayCanvas.getContext('2d');

// ── State ─────────────────────────────────────────────────────
let currentColor  = '#4FC3F7';
let currentSize   = 6;
let currentOpacity= 1;
let brushMode     = 'pen';      // pen | neon | spray | rainbow | calligraphy | stars
let bgTheme       = 'dark';
let isEraser      = false;

let isDrawing     = false;
let lastX = null, lastY = null;
let prevX = null, prevY = null;  // for Bézier smoothing

let strokes       = [];          // { color, size, mode, eraser, points[] }
let redoStack     = [];
let currentStroke = [];

let particles     = [];          // live particle pool
let rainbowHue    = 0;
let hintTimeout   = null;
let cameraStarted = false;
let canvasInitialized = false;
let currentStrokeStyle = null;

// FPS tracking
let frameCount = 0, lastFpsTime = performance.now();

// Total point counter
let totalPoints = 0;

// Gesture hold timer (for fist/rock)
let gestureHoldTimer = null;
let lastGesture = '';

// Background themes
const BG_THEMES = {
  dark:     () => { bgc.fillStyle = '#111827'; bgc.fillRect(0,0,bgCanvas.width,bgCanvas.height); },
  light:    () => { bgc.fillStyle = '#f0f4ff'; bgc.fillRect(0,0,bgCanvas.width,bgCanvas.height); },
  midnight: () => {
    const g = bgc.createLinearGradient(0,0,bgCanvas.width,bgCanvas.height);
    g.addColorStop(0,'#0d0221'); g.addColorStop(1,'#1a0533');
    bgc.fillStyle = g; bgc.fillRect(0,0,bgCanvas.width,bgCanvas.height);
  },
  forest: () => {
    const g = bgc.createLinearGradient(0,0,0,bgCanvas.height);
    g.addColorStop(0,'#0a1f0a'); g.addColorStop(1,'#0d2b0d');
    bgc.fillStyle = g; bgc.fillRect(0,0,bgCanvas.width,bgCanvas.height);
  },
  ocean: () => {
    const g = bgc.createLinearGradient(0,0,0,bgCanvas.height);
    g.addColorStop(0,'#001a33'); g.addColorStop(1,'#003366');
    bgc.fillStyle = g; bgc.fillRect(0,0,bgCanvas.width,bgCanvas.height);
  },
  gradient: () => {
    const g = bgc.createLinearGradient(0,0,bgCanvas.width,bgCanvas.height);
    g.addColorStop(0,'#1a0533'); g.addColorStop(0.5,'#0d2b4e'); g.addColorStop(1,'#001a1a');
    bgc.fillStyle = g; bgc.fillRect(0,0,bgCanvas.width,bgCanvas.height);
  }
};

// ── Canvas sizing ──────────────────────────────────────────────
function resizeAll() {
  const wrap = document.getElementById('canvas-wrap');
  const w = wrap.offsetWidth, h = wrap.offsetHeight;
  [bgCanvas, drawCanvas, particleCanvas, overlayCanvas].forEach(c => {
    c.width = w; c.height = h;
  });
  drawBg();
  redrawAll();
}

function drawBg() {
  BG_THEMES[bgTheme]?.();
}

// ── Smooth Bézier redraw ───────────────────────────────────────
function redrawAll() {
  dc.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
  strokes.forEach(drawStroke);
}

function drawStroke(stroke) {
  if (!stroke.points || stroke.points.length < 2) return;
  const pts = stroke.points;

  dc.save();
  dc.globalAlpha = stroke.opacity ?? 1;

  if (stroke.eraser) {
    dc.globalCompositeOperation = 'destination-out';
    dc.strokeStyle = 'rgba(0,0,0,1)';
    dc.lineWidth   = stroke.size * 3;
    dc.lineCap     = 'round'; dc.lineJoin = 'round';
    dc.beginPath();
    dc.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) dc.lineTo(pts[i].x, pts[i].y);
    dc.stroke();
    dc.restore();
    return;
  }

  dc.globalCompositeOperation = stroke.mode === 'neon' ? 'screen' : 'source-over';

  switch (stroke.mode) {
    case 'pen':
    case 'rainbow':
      drawSmoothLine(pts, stroke.color, stroke.size, stroke.colors);
      break;
    case 'neon':
      drawNeon(pts, stroke.color, stroke.size);
      break;
    case 'calligraphy':
      drawCalligraphy(pts, stroke.color, stroke.size);
      break;
    case 'spray':
    case 'stars':
      // spray/stars are stored as individual dot groups — render as-is
      pts.forEach((p, i) => {
        if (stroke.mode === 'spray') {
          drawSprayDot(p.x, p.y, stroke.color, stroke.size);
        } else {
          drawStarDot(p.x, p.y, stroke.color, stroke.size);
        }
      });
      break;
  }
  dc.restore();
}

function drawSmoothLine(pts, color, size, colors) {
  if (pts.length < 2) return;
  dc.lineCap = 'round'; dc.lineJoin = 'round'; dc.lineWidth = size;
  for (let i = 1; i < pts.length; i++) {
    dc.beginPath();
    if (colors && colors[i]) dc.strokeStyle = colors[i];
    else dc.strokeStyle = color;
    const mx = (pts[i-1].x + pts[i].x) / 2;
    const my = (pts[i-1].y + pts[i].y) / 2;
    if (i === 1) {
      dc.moveTo(pts[0].x, pts[0].y);
      dc.lineTo(mx, my);
    } else {
      const pmx = (pts[i-2].x + pts[i-1].x) / 2;
      const pmy = (pts[i-2].y + pts[i-1].y) / 2;
      dc.moveTo(pmx, pmy);
      dc.quadraticCurveTo(pts[i-1].x, pts[i-1].y, mx, my);
    }
    dc.stroke();
  }
}

function drawNeon(pts, color, size) {
  // 3-layer glow effect
  const blurs = [size * 4, size * 2, size * 0.5];
  const alphas = [0.2, 0.4, 1.0];
  blurs.forEach((blur, idx) => {
    dc.save();
    dc.shadowColor = color;
    dc.shadowBlur  = blur;
    dc.strokeStyle = color;
    dc.lineWidth   = size * (idx === 2 ? 0.5 : 1.5);
    dc.globalAlpha = alphas[idx];
    dc.lineCap = 'round'; dc.lineJoin = 'round';
    dc.beginPath();
    dc.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) dc.lineTo(pts[i].x, pts[i].y);
    dc.stroke();
    dc.restore();
  });
}

function drawCalligraphy(pts, color, size) {
  dc.strokeStyle = color; dc.fillStyle = color;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i-1].x;
    const dy = pts[i].y - pts[i-1].y;
    const angle = Math.atan2(dy, dx);
    const w = size * (1 + 0.5 * Math.abs(Math.cos(angle)));
    const h = size * 0.3;
    dc.save();
    dc.translate((pts[i-1].x + pts[i].x) / 2, (pts[i-1].y + pts[i].y) / 2);
    dc.rotate(angle);
    dc.beginPath();
    dc.ellipse(0, 0, Math.hypot(dx, dy) / 2 + 1, Math.max(h, 1), 0, 0, Math.PI * 2);
    dc.fill();
    dc.restore();
  }
}

function drawSprayDot(x, y, color, size) {
  const drops = 12;
  dc.fillStyle = color;
  for (let i = 0; i < drops; i++) {
    const r = Math.random() * size * 2;
    const a = Math.random() * Math.PI * 2;
    dc.globalAlpha = Math.random() * 0.5 + 0.1;
    dc.beginPath();
    dc.arc(x + Math.cos(a)*r, y + Math.sin(a)*r, Math.random()*1.5+0.5, 0, Math.PI*2);
    dc.fill();
  }
  dc.globalAlpha = 1;
}

function drawStarDot(x, y, color, size) {
  dc.fillStyle = color;
  dc.save();
  dc.translate(x, y);
  dc.rotate(Math.random() * Math.PI);
  const s = (Math.random() * size * 0.5 + size * 0.3);
  drawStar(dc, 0, 0, 5, s, s * 0.4);
  dc.fill();
  dc.restore();
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR) {
  let rot = (Math.PI / 2) * 3, x, y, step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    x = cx + Math.cos(rot) * outerR; y = cy + Math.sin(rot) * outerR;
    ctx.lineTo(x, y); rot += step;
    x = cx + Math.cos(rot) * innerR; y = cy + Math.sin(rot) * innerR;
    ctx.lineTo(x, y); rot += step;
  }
  ctx.lineTo(cx, cy - outerR); ctx.closePath();
}

// ── Particle system ────────────────────────────────────────────
class Particle {
  constructor(x, y, color) {
    this.x = x; this.y = y;
    this.vx = (Math.random() - 0.5) * 3;
    this.vy = (Math.random() - 0.5) * 3 - 1;
    this.alpha = 1;
    this.size = Math.random() * 4 + 1;
    this.color = color;
    this.life = 1;
  }
  update() {
    this.x += this.vx; this.y += this.vy;
    this.vy += 0.08; // gravity
    this.life -= 0.03;
    this.alpha = this.life;
  }
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.alpha);
    ctx.fillStyle   = this.color;
    ctx.shadowColor = this.color;
    ctx.shadowBlur  = 6;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function spawnParticles(x, y, color, count = 3) {
  for (let i = 0; i < count; i++) particles.push(new Particle(x, y, color));
}

function animateParticles() {
  pc.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => { p.update(); p.draw(pc); });
  requestAnimationFrame(animateParticles);
}

// ── Gesture detection ──────────────────────────────────────────
function fingerUp(lm, tip, pip) { return lm[tip].y < lm[pip].y; }

function detectGesture(lm) {
  const idx    = fingerUp(lm, 8, 6);
  const mid    = fingerUp(lm, 12, 10);
  const ring   = fingerUp(lm, 16, 14);
  const pinky  = fingerUp(lm, 20, 18);

  if ( idx && !mid && !ring && !pinky) return 'draw';     // ☝️
  if ( idx &&  mid && !ring && !pinky) return 'peace';    // ✌️ pause
  if (!idx && !mid && !ring && !pinky) return 'fist';     // 👊 clear (hold)
  if ( idx && !mid && !ring &&  pinky) return 'rock';     // 🤟 undo (hold)
  if ( idx &&  mid &&  ring &&  pinky) return 'open';     // 🖐 all up = pause
  return 'other';
}

// ── MediaPipe onResults ────────────────────────────────────────
let gestureHoldStart = {};

function onResults(results) {
  // FPS
  frameCount++;
  const now = performance.now();
  if (now - lastFpsTime >= 1000) {
    fpsCountEl.textContent = frameCount;
    frameCount = 0; lastFpsTime = now;
  }

  oc.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

  if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
    finaliseStroke();
    setStatus('', 'No hand detected — show your hand');
    gestureLabel.textContent = '';
    return;
  }

  const lm = results.multiHandLandmarks[0];
  const W = overlayCanvas.width, H = overlayCanvas.height;
  const x = (1 - lm[8].x) * W;
  const y = lm[8].y * H;

  const gesture = detectGesture(lm);
  gestureLabel.textContent = gestureName(gesture);
  coordLabel.textContent   = `${Math.round(x)}, ${Math.round(y)}`;

  // ── Hold gestures (fist = clear, rock = undo) ──
  if (gesture === 'fist' || gesture === 'rock') {
    if (!gestureHoldStart[gesture]) gestureHoldStart[gesture] = Date.now();
    const held = Date.now() - gestureHoldStart[gesture];
    const needed = 800; // ms to hold
    const pct = Math.min(held / needed, 1);

    // Draw progress ring
    oc.beginPath();
    oc.arc(x, y, 28, -Math.PI/2, -Math.PI/2 + pct * Math.PI * 2);
    oc.strokeStyle = gesture === 'fist' ? '#EF5350' : '#FFA726';
    oc.lineWidth = 4; oc.lineCap = 'round'; oc.stroke();

    if (held >= needed) {
      gestureHoldStart[gesture] = null;
      if (gesture === 'fist') {
        strokes = []; redoStack = []; redrawAll();
        updateStats();
        showToast('🗑 Canvas cleared!');
      } else {
        doUndo();
        showToast('↩ Undo!');
      }
    }
    setStatus('active', gesture === 'fist' ? 'Hold to clear…' : 'Hold to undo…');
    drawCursor(x, y, gesture === 'fist' ? '#EF5350' : '#FFA726', false);
    return;
  } else {
    gestureHoldStart['fist'] = null;
    gestureHoldStart['rock'] = null;
  }

  // ── Drawing ──
  if (gesture === 'draw') {
    const col = brushMode === 'rainbow' ? `hsl(${rainbowHue},100%,60%)` : currentColor;
    rainbowHue = (rainbowHue + 2) % 360;

    setStatus('drawing', isEraser ? 'Erasing 🧹' : `Drawing (${brushMode}) ✏️`);
    drawCursor(x, y, isEraser ? '#FFA726' : col, true);

    if (isDrawing && currentStrokeStyle &&
        (currentStrokeStyle.color !== currentColor || currentStrokeStyle.size !== currentSize ||
         currentStrokeStyle.opacity !== currentOpacity || currentStrokeStyle.mode !== brushMode ||
         currentStrokeStyle.eraser !== isEraser)) {
      finaliseStroke();
    }
    if (!isDrawing) {
      isDrawing = true; lastX = x; lastY = y; prevX = x; prevY = y;
      currentStrokeStyle = {
        color: currentColor, size: currentSize, opacity: currentOpacity,
        mode: brushMode, eraser: isEraser
      };
    }

    if (!isEraser) {
      switch (brushMode) {
        case 'pen':
        case 'neon':
        case 'calligraphy':
        case 'rainbow':
          drawLiveLine(lastX, lastY, x, y, col);
          break;
        case 'spray':
          drawSprayDot(x, y, col, currentSize);
          break;
        case 'stars':
          drawStarDot(x, y, col, currentSize);
          break;
      }
      // Particles on draw
      if (brushMode === 'neon' || brushMode === 'stars') {
        spawnParticles(x, y, col, 2);
      }
    } else {
      dc.save();
      dc.globalCompositeOperation = 'destination-out';
      dc.beginPath();
      dc.arc(x, y, currentSize * 3, 0, Math.PI * 2);
      dc.fill();
      dc.restore();
    }

    currentStroke.push({ x, y, color: col });
    totalPoints++;
    pointCountEl.textContent = totalPoints;
    lastX = x; lastY = y;

  } else if (gesture === 'peace' || gesture === 'open' || gesture === 'other') {
    finaliseStroke();
    setStatus('active', gesture === 'peace' ? 'Paused ✌️' : 'Hand detected');
    drawCursor(x, y, '#888', false);
  }

  // Draw hand skeleton on overlay (subtle)
  drawHandSkeleton(lm, W, H);
}

function drawLiveLine(x1, y1, x2, y2, color) {
  dc.save();
  dc.lineCap = 'round'; dc.lineJoin = 'round';

  if (brushMode === 'neon') {
    dc.globalCompositeOperation = 'screen';
    [currentSize * 3, currentSize * 1.5, currentSize * 0.5].forEach((w, i) => {
      dc.beginPath();
      dc.shadowColor = color; dc.shadowBlur = w * 2;
      dc.strokeStyle = color; dc.lineWidth = w;
      dc.globalAlpha = [0.15, 0.4, 1][i];
      dc.moveTo(x1, y1); dc.lineTo(x2, y2); dc.stroke();
    });
  } else if (brushMode === 'calligraphy') {
    const dx = x2 - x1, dy = y2 - y1;
    const a = Math.atan2(dy, dx);
    const w = currentSize * (1 + 0.7 * Math.abs(Math.cos(a)));
    dc.strokeStyle = color; dc.lineWidth = w;
    dc.beginPath(); dc.moveTo(x1, y1); dc.lineTo(x2, y2); dc.stroke();
  } else {
    dc.strokeStyle = color;
    dc.lineWidth   = currentSize;
    dc.globalAlpha = currentOpacity;
    dc.beginPath(); dc.moveTo(x1, y1); dc.lineTo(x2, y2); dc.stroke();
  }
  dc.restore();
}

function drawCursor(x, y, color, active) {
  oc.save();
  // Outer ring
  oc.beginPath();
  oc.arc(x, y, active ? 18 : 14, 0, Math.PI * 2);
  oc.strokeStyle = 'rgba(255,255,255,0.6)';
  oc.lineWidth = 2; oc.stroke();
  // Inner fill
  if (active) {
    oc.beginPath();
    oc.arc(x, y, 7, 0, Math.PI * 2);
    oc.fillStyle = color;
    oc.shadowColor = color; oc.shadowBlur = 12;
    oc.fill();
  }
  oc.restore();
}

function drawHandSkeleton(lm, W, H) {
  const connections = [
    [0,1],[1,2],[2,3],[3,4],
    [0,5],[5,6],[6,7],[7,8],
    [5,9],[9,10],[10,11],[11,12],
    [9,13],[13,14],[14,15],[15,16],
    [13,17],[17,18],[18,19],[19,20],[0,17]
  ];
  oc.save();
  oc.globalAlpha = 0.25;
  oc.strokeStyle = '#ffffff';
  oc.lineWidth   = 1;
  connections.forEach(([a, b]) => {
    oc.beginPath();
    oc.moveTo((1 - lm[a].x) * W, lm[a].y * H);
    oc.lineTo((1 - lm[b].x) * W, lm[b].y * H);
    oc.stroke();
  });
  // Joint dots
  lm.forEach((p, i) => {
    oc.beginPath();
    oc.arc((1 - p.x) * W, p.y * H, i === 8 ? 4 : 2, 0, Math.PI * 2);
    oc.fillStyle = i === 8 ? currentColor : '#fff';
    oc.fill();
  });
  oc.restore();
}

// ── Helpers ────────────────────────────────────────────────────
function finaliseStroke() {
  if (isDrawing && currentStroke.length > 0) {
    redoStack = [];
    const colors = currentStroke.map(p => p.color);
    strokes.push({
      ...currentStrokeStyle,
      colors:  colors,
      points:  currentStroke.map(p => ({ x: p.x, y: p.y }))
    });
    currentStroke = [];
    updateStats();
  }
  isDrawing = false; lastX = null; lastY = null;
  currentStrokeStyle = null;
}

function doUndo() {
  if (strokes.length > 0) {
    redoStack.push(strokes.pop());
    redrawAll(); updateStats();
  }
}

function doRedo() {
  if (redoStack.length > 0) {
    strokes.push(redoStack.pop());
    redrawAll(); updateStats();
  }
}

function updateStats() {
  strokeCountEl.textContent = strokes.length;
}

function setStatus(dotClass, msg) {
  dot.className = dotClass;
  statusText.textContent = msg;
}

function gestureName(g) {
  return { draw:'☝️ Drawing', peace:'✌️ Pause', fist:'👊 Hold=Clear',
           rock:'🤟 Hold=Undo', open:'🖐 Open', other:'' }[g] || '';
}

function showToast(msg) {
  gestureHint.textContent = msg;
  gestureHint.classList.add('show');
  clearTimeout(hintTimeout);
  hintTimeout = setTimeout(() => gestureHint.classList.remove('show'), 2500);
}

// ── Camera startup ─────────────────────────────────────────────
document.getElementById('startBtn').addEventListener('click', async () => {
  if (cameraStarted) return;
  cameraStarted = true;
  const errorEl = document.getElementById('startError');
  errorEl.textContent = '';

  splashEl.classList.add('hidden');
  appEl.classList.remove('hidden');

  requestAnimationFrame(() => {
    resizeAll();
    if (!canvasInitialized) {
      canvasInitialized = true;
      window.addEventListener('resize', resizeAll);
      animateParticles();
    }
  });

  setStatus('', 'Starting camera…');

  try {
    if (typeof Hands === 'undefined' || typeof Camera === 'undefined') {
      throw new Error('Hand tracking could not be loaded. Check your internet connection and try again.');
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access requires localhost or HTTPS and a supported browser.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720, facingMode: 'user' }, audio: false
    });
    video.srcObject = stream;
    await video.play();

    const hands = new Hands({ locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/${f}` });
    hands.setOptions({ maxNumHands: 1, modelComplexity: 1, minDetectionConfidence: 0.72, minTrackingConfidence: 0.72 });
    hands.onResults(onResults);

    const camera = new Camera(video, {
      onFrame: async () => { await hands.send({ image: video }); },
      width: 1280, height: 720
    });
    await camera.start();

    setStatus('active', 'Camera active — show your hand!');
    setTimeout(() => showToast('☝️ Index finger to draw  •  ✌️ Peace to pause'), 1500);

  } catch (err) {
    if (video.srcObject) {
      video.srcObject.getTracks().forEach(track => track.stop());
      video.srcObject = null;
    }
    cameraStarted = false;
    splashEl.classList.remove('hidden');
    appEl.classList.add('hidden');
    setStatus('error', 'Camera error: ' + err.message);
    errorEl.textContent = 'Camera error: ' + err.message;
  }
});

// ── Toolbar: Brush mode ────────────────────────────────────────
document.querySelectorAll('.brush-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.brush-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    brushMode = btn.dataset.mode;
    isEraser  = false;
    showToast('Brush: ' + btn.title);
  });
});

// ── Toolbar: Colors ────────────────────────────────────────────
document.querySelectorAll('.color-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if (btn.dataset.color === 'eraser') {
      isEraser = true;
    } else {
      isEraser = false;
      currentColor = btn.dataset.color;
      document.getElementById('customColor').value = currentColor;
    }
  });
});

document.getElementById('customColor').addEventListener('input', e => {
  currentColor = e.target.value;
  isEraser = false;
  document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
});

// ── Toolbar: Size slider ───────────────────────────────────────
const sizeSlider = document.getElementById('sizeSlider');
sizeSlider.addEventListener('input', () => {
  currentSize = parseInt(sizeSlider.value);
  sizeVal.textContent = currentSize;
  document.querySelectorAll('.size-preset').forEach(b => b.classList.remove('active'));
});

document.querySelectorAll('.size-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.size-preset').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentSize = parseInt(btn.dataset.size);
    sizeSlider.value = currentSize;
    sizeVal.textContent = currentSize;
  });
});

// ── Toolbar: Opacity ───────────────────────────────────────────
document.getElementById('opacitySlider').addEventListener('input', e => {
  currentOpacity = parseInt(e.target.value) / 100;
  opacityVal.textContent = e.target.value;
});

// ── Toolbar: Background ────────────────────────────────────────
document.querySelectorAll('.bg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.bg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    bgTheme = btn.dataset.bg;
    drawBg();
  });
});

// ── Actions ────────────────────────────────────────────────────
document.getElementById('undoBtn').addEventListener('click', () => { doUndo(); showToast('↩ Undo'); });
document.getElementById('redoBtn').addEventListener('click', () => { doRedo(); showToast('↪ Redo'); });
document.getElementById('clearBtn').addEventListener('click', () => {
  strokes = []; redoStack = [];
  dc.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
  updateStats();
  showToast('🗑 Canvas cleared');
});

document.getElementById('saveBtn').addEventListener('click', () => {
  const merged = document.createElement('canvas');
  merged.width  = drawCanvas.width;
  merged.height = drawCanvas.height;
  const mctx = merged.getContext('2d');
  BG_THEMES[bgTheme]?.call({ fillStyle:'', fillRect:()=>{} }); // dummy — just draw bg on merged
  // Draw bg
  const tmpBg = document.createElement('canvas');
  tmpBg.width = merged.width; tmpBg.height = merged.height;
  const tbgc = tmpBg.getContext('2d');
  const origBgc = bgCanvas.getContext('2d');
  tbgc.drawImage(bgCanvas, 0, 0);
  mctx.drawImage(tmpBg, 0, 0);
  mctx.drawImage(drawCanvas, 0, 0);
  const link = document.createElement('a');
  link.download = `airdraw-${Date.now()}.png`;
  link.href = merged.toDataURL('image/png');
  link.click();
  showToast('⬇ Saved!');
});

// ── Keyboard shortcuts ─────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (appEl.classList.contains('hidden') || e.altKey) return;
  const target = e.target;
  if (target && (target.isContentEditable || target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      (target.tagName === 'INPUT' && target.type !== 'range'))) return;
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); finaliseStroke(); doUndo(); showToast('↩ Undo'); }
    if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); finaliseStroke(); doRedo(); showToast('↪ Redo'); }
    return;
  }
  if (key === 'e') { finaliseStroke(); isEraser = !isEraser; showToast(isEraser ? '🧹 Eraser on' : '✏️ Pen on'); }
  if (key === 'c') {
    strokes = []; redoStack = []; currentStroke = [];
    finaliseStroke();
    dc.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    updateStats(); showToast('🗑 Cleared');
  }
});
