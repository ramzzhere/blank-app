/*
  Minimal canvas editor for T‑shirt mockups
  - Background: shirt body shape with color fill
  - Layers: image and text objects with transform handles
  - Interactions: select, drag, scale (corners), rotate (top handle)
  - Export: transparent PNG of the canvas
*/

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// UI elements
const shirtColorInput = document.getElementById('shirtColor');
const imageUploader = document.getElementById('imageUploader');
const addSampleBtn = document.getElementById('addSample');
const textInput = document.getElementById('textInput');
const fontFamilySelect = document.getElementById('fontFamily');
const fontSizeInput = document.getElementById('fontSize');
const textFillInput = document.getElementById('textFill');
const textStrokeInput = document.getElementById('textStroke');
const textStrokeWidthInput = document.getElementById('textStrokeWidth');
const addTextBtn = document.getElementById('addText');

const bringForwardBtn = document.getElementById('bringForward');
const sendBackwardBtn = document.getElementById('sendBackward');
const duplicateBtn = document.getElementById('duplicate');
const deleteBtn = document.getElementById('delete');

const exportScaleSelect = document.getElementById('exportScale');
const exportPngBtn = document.getElementById('exportPng');

// Scene state
const state = {
  shirtColor: '#ffffff',
  // viewbox for shirt drawing
  shirtRect: { x: 150, y: 80, width: 600, height: 900, radius: 30 },
  objects: [], // back-to-front
  selectedId: null,
  hoverHandle: null,
  drag: null,
};

const HANDLE_SIZE = 12;
const ROTATE_HANDLE_OFFSET = 50;
const DEG2RAD = Math.PI / 180;

function randomId() {
  return Math.random().toString(36).slice(2, 9);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // draw shirt backdrop (rounded rect, neck, sleeves)
  drawShirtBackground();

  // draw objects
  for (const obj of state.objects) {
    drawObject(obj);
  }

  // draw selection
  const selected = getSelected();
  if (selected) {
    drawSelection(selected);
  }
}

function drawShirtBackground() {
  const { x, y, width, height, radius } = state.shirtRect;
  ctx.save();

  // Base shirt shape as rounded rect
  roundRectPath(ctx, x, y + 40, width, height - 40, radius);
  ctx.fillStyle = state.shirtColor;
  ctx.fill();

  // Sleeves
  ctx.beginPath();
  ctx.moveTo(x, y + 140);
  ctx.lineTo(x - 80, y + 260);
  ctx.lineTo(x, y + 300);
  ctx.closePath();
  ctx.fillStyle = state.shirtColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x + width, y + 140);
  ctx.lineTo(x + width + 80, y + 260);
  ctx.lineTo(x + width, y + 300);
  ctx.closePath();
  ctx.fillStyle = state.shirtColor;
  ctx.fill();

  // Neck cutout
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(x + width / 2, y + 40, 70, Math.PI, 0);
  ctx.lineTo(x + width / 2 + 70, y + 40);
  ctx.arc(x + width / 2, y + 40, 90, 0, Math.PI, true);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Front print area guide (dashed)
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 2;
  const guide = getPrintArea();
  roundRectPath(ctx, guide.x, guide.y, guide.width, guide.height, 12);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function getPrintArea() {
  const { x, y, width, height } = state.shirtRect;
  const marginX = 110;
  const marginY = 160;
  return {
    x: x + marginX,
    y: y + marginY,
    width: width - marginX * 2,
    height: height - marginY * 2.2,
  };
}

function roundRectPath(c, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + radius, y);
  c.arcTo(x + w, y, x + w, y + h, radius);
  c.arcTo(x + w, y + h, x, y + h, radius);
  c.arcTo(x, y + h, x, y, radius);
  c.arcTo(x, y, x + w, y, radius);
  c.closePath();
}

function drawObject(obj) {
  ctx.save();
  ctx.translate(obj.x, obj.y);
  ctx.rotate(obj.rotation * DEG2RAD);
  ctx.scale(obj.scaleX, obj.scaleY);

  if (obj.type === 'image' && obj.image) {
    ctx.drawImage(obj.image, -obj.width / 2, -obj.height / 2, obj.width, obj.height);
  } else if (obj.type === 'text') {
    const fontSpec = `${obj.fontWeight || 600} ${obj.fontSize}px ${obj.fontFamily}`;
    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (obj.strokeWidth > 0) {
      ctx.lineWidth = obj.strokeWidth;
      ctx.strokeStyle = obj.stroke;
      ctx.strokeText(obj.text, 0, 0);
    }

    ctx.fillStyle = obj.fill;
    ctx.fillText(obj.text, 0, 0);
  }

  ctx.restore();
}

function drawSelection(obj) {
  const bounds = getObjectAABB(obj);
  ctx.save();
  ctx.strokeStyle = 'rgba(79,140,255,0.9)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
  ctx.setLineDash([]);

  // handles: corners and rotate handle above top center
  const handles = getHandles(obj);
  for (const h of handles) {
    ctx.fillStyle = h.type === 'rotate' ? '#4f8cff' : '#e6e8ed';
    ctx.strokeStyle = '#0b0f18';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(h.x, h.y, HANDLE_SIZE / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // line from top center to rotate handle
  const topCenter = handles.find((h) => h.key === 'top');
  const rot = handles.find((h) => h.type === 'rotate');
  if (topCenter && rot) {
    ctx.strokeStyle = 'rgba(230,232,237,0.6)';
    ctx.beginPath();
    ctx.moveTo(topCenter.x, topCenter.y);
    ctx.lineTo(rot.x, rot.y);
    ctx.stroke();
  }

  ctx.restore();
}

function getObjectAABB(obj) {
  // Compute axis-aligned bounding box of the transformed rectangle
  const corners = getLocalCorners(obj);
  const world = corners.map((p) => localToWorld(obj, p.x, p.y));
  const xs = world.map((p) => p.x);
  const ys = world.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function getLocalCorners(obj) {
  const w = obj.width;
  const h = obj.height;
  return [
    { key: 'tl', x: -w / 2, y: -h / 2 },
    { key: 'tr', x: w / 2, y: -h / 2 },
    { key: 'br', x: w / 2, y: h / 2 },
    { key: 'bl', x: -w / 2, y: h / 2 },
  ];
}

function localToWorld(obj, lx, ly) {
  const cos = Math.cos(obj.rotation * DEG2RAD);
  const sin = Math.sin(obj.rotation * DEG2RAD);
  const x = obj.x + (lx * obj.scaleX) * cos - (ly * obj.scaleY) * sin;
  const y = obj.y + (lx * obj.scaleX) * sin + (ly * obj.scaleY) * cos;
  return { x, y };
}

function getHandles(obj) {
  const corners = getLocalCorners(obj).map((c) => ({ ...c, ...localToWorld(obj, c.x, c.y) }));
  const topCenterLocal = { x: 0, y: -obj.height / 2 };
  const topWorld = localToWorld(obj, topCenterLocal.x, topCenterLocal.y);
  const angleRad = obj.rotation * DEG2RAD;
  const rx = topWorld.x + Math.cos(angleRad) * 0 - Math.sin(angleRad) * -ROTATE_HANDLE_OFFSET;
  const ry = topWorld.y + Math.sin(angleRad) * 0 + Math.cos(angleRad) * -ROTATE_HANDLE_OFFSET;

  return [
    { key: 'tl', type: 'scale', x: corners[0].x, y: corners[0].y },
    { key: 'tr', type: 'scale', x: corners[1].x, y: corners[1].y },
    { key: 'br', type: 'scale', x: corners[2].x, y: corners[2].y },
    { key: 'bl', type: 'scale', x: corners[3].x, y: corners[3].y },
    { key: 'top', type: 'guide', x: topWorld.x, y: topWorld.y },
    { key: 'rotate', type: 'rotate', x: rx, y: ry },
  ];
}

function pointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height;
}

function hitTestHandles(obj, mx, my) {
  const handles = getHandles(obj);
  for (const h of handles) {
    const dx = mx - h.x;
    const dy = my - h.y;
    if (Math.hypot(dx, dy) <= HANDLE_SIZE) return h;
  }
  return null;
}

function hitTestObjects(mx, my) {
  // Iterate front-to-back for hit test so topmost object is selected first
  for (let i = state.objects.length - 1; i >= 0; i -= 1) {
    const obj = state.objects[i];
    if (isPointInObject(mx, my, obj)) return obj;
  }
  return null;
}

function isPointInObject(px, py, obj) {
  // Transform point to object's local space and test against its rect
  const cos = Math.cos(-obj.rotation * DEG2RAD);
  const sin = Math.sin(-obj.rotation * DEG2RAD);
  const dx = px - obj.x;
  const dy = py - obj.y;
  const lx = (dx * cos - dy * sin) / obj.scaleX;
  const ly = (dx * sin + dy * cos) / obj.scaleY;
  return Math.abs(lx) <= obj.width / 2 && Math.abs(ly) <= obj.height / 2;
}

function getSelected() {
  return state.objects.find((o) => o.id === state.selectedId) || null;
}

function setSelected(id) {
  state.selectedId = id;
}

function addImageFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => addImageFromSrc(reader.result);
  reader.readAsDataURL(file);
}

function addImageFromSrc(src) {
  const img = new Image();
  img.onload = () => {
    const guide = getPrintArea();
    const maxW = guide.width * 0.8;
    const maxH = guide.height * 0.6;
    const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
    const w = Math.max(40, img.width * ratio);
    const h = Math.max(40, img.height * ratio);
    const obj = {
      id: randomId(),
      type: 'image',
      x: guide.x + guide.width / 2,
      y: guide.y + guide.height / 3,
      width: w,
      height: h,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      image: img,
    };
    state.objects.push(obj);
    setSelected(obj.id);
    draw();
  };
  img.src = src;
}

function measureTextDimensions(text, fontSpec) {
  ctx.save();
  ctx.font = fontSpec;
  const metrics = ctx.measureText(text);
  const width = Math.max(20, metrics.width + 8);
  // Approximate height from font size
  const fontSizeMatch = / (\d+)px /.exec(` ${fontSpec} `);
  const fontSize = fontSizeMatch ? parseFloat(fontSizeMatch[1]) : 48;
  const height = Math.max(20, fontSize * 1.2);
  ctx.restore();
  return { width, height };
}

function addTextObject() {
  const text = (textInput.value || '').trim();
  if (!text) return;
  const fontFamily = fontFamilySelect.value;
  const fontSize = Math.max(8, Math.min(200, parseInt(fontSizeInput.value || '48', 10)));
  const fontSpec = `${600} ${fontSize}px ${fontFamily}`;
  const dims = measureTextDimensions(text, fontSpec);
  const guide = getPrintArea();
  const obj = {
    id: randomId(),
    type: 'text',
    text,
    fontFamily,
    fontSize,
    fontWeight: 600,
    fill: textFillInput.value || '#111',
    stroke: textStrokeInput.value || '#000',
    strokeWidth: Math.max(0, parseInt(textStrokeWidthInput.value || '0', 10)),
    x: guide.x + guide.width / 2,
    y: guide.y + guide.height * 0.6,
    width: dims.width,
    height: dims.height,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
  };
  state.objects.push(obj);
  setSelected(obj.id);
  draw();
}

// Interaction handling
let isPointerDown = false;
let lastMouse = { x: 0, y: 0 };

canvas.addEventListener('mousedown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  isPointerDown = true;
  lastMouse = { x: mx, y: my };

  const selected = getSelected();
  if (selected) {
    const handle = hitTestHandles(selected, mx, my);
    if (handle) {
      state.drag = { mode: handle.type, handleKey: handle.key, start: { x: mx, y: my }, initial: cloneObject(selected) };
      return;
    }
  }

  const hit = hitTestObjects(mx, my);
  if (hit) {
    setSelected(hit.id);
    state.drag = { mode: 'move', start: { x: mx, y: my }, initial: cloneObject(hit) };
  } else {
    setSelected(null);
  }
  draw();
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  const selected = getSelected();
  if (isPointerDown && state.drag && selected) {
    const dx = mx - state.drag.start.x;
    const dy = my - state.drag.start.y;

    if (state.drag.mode === 'move') {
      selected.x = state.drag.initial.x + dx;
      selected.y = state.drag.initial.y + dy;
    } else if (state.drag.mode === 'scale') {
      // Uniform scale based on distance from center
      const cx = state.drag.initial.x;
      const cy = state.drag.initial.y;
      const startDist = Math.hypot(state.drag.start.x - cx, state.drag.start.y - cy);
      const curDist = Math.hypot(mx - cx, my - cy);
      const scale = Math.max(0.1, Math.min(8, (curDist / Math.max(1, startDist)) * state.drag.initial.scaleX));
      selected.scaleX = scale;
      selected.scaleY = scale;
    } else if (state.drag.mode === 'rotate') {
      const cx = state.drag.initial.x;
      const cy = state.drag.initial.y;
      const a0 = Math.atan2(state.drag.start.y - cy, state.drag.start.x - cx);
      const a1 = Math.atan2(my - cy, mx - cx);
      const deltaDeg = ((a1 - a0) * 180) / Math.PI;
      selected.rotation = (state.drag.initial.rotation + deltaDeg) % 360;
    }
    draw();
  } else {
    // hover cursor
    let cursor = 'default';
    if (selected) {
      const h = hitTestHandles(selected, mx, my);
      if (h) cursor = h.type === 'rotate' ? 'grab' : 'nwse-resize';
      else if (hitTestObjects(mx, my)) cursor = 'move';
    } else if (hitTestObjects(mx, my)) {
      cursor = 'move';
    }
    canvas.style.cursor = cursor;
  }

  lastMouse = { x: mx, y: my };
});

canvas.addEventListener('mouseup', () => {
  isPointerDown = false;
  state.drag = null;
});

canvas.addEventListener('mouseleave', () => {
  isPointerDown = false;
  state.drag = null;
});

// Keyboard delete
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Backspace' || e.key === 'Delete') && getSelected()) {
    deleteSelected();
  }
});

// UI handlers
shirtColorInput.addEventListener('input', (e) => {
  state.shirtColor = e.target.value;
  draw();
});

imageUploader.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (file) addImageFromFile(file);
  imageUploader.value = '';
});

addSampleBtn.addEventListener('click', () => {
  // Simple SVG data URI logo sample
  const svg = encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='200' viewBox='0 0 400 200'>\n      <defs>\n        <linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>\n          <stop offset='0%' stop-color='#4f8cff'/>\n          <stop offset='100%' stop-color='#9b7bff'/>\n        </linearGradient>\n      </defs>\n      <rect x='0' y='0' width='400' height='200' rx='24' fill='url(#g)'/>\n      <g fill='white' font-family='Inter, Arial, sans-serif' font-weight='700' font-size='64'>\n        <text x='200' y='120' text-anchor='middle'>LOGO</text>\n      </g>\n    </svg>`
  );
  addImageFromSrc(`data:image/svg+xml;charset=utf-8,${svg}`);
});

addTextBtn.addEventListener('click', addTextObject);

bringForwardBtn.addEventListener('click', () => {
  const sel = getSelected();
  if (!sel) return;
  const idx = state.objects.findIndex((o) => o.id === sel.id);
  if (idx >= 0 && idx < state.objects.length - 1) {
    state.objects.splice(idx, 1);
    state.objects.splice(idx + 1, 0, sel);
    draw();
  }
});

sendBackwardBtn.addEventListener('click', () => {
  const sel = getSelected();
  if (!sel) return;
  const idx = state.objects.findIndex((o) => o.id === sel.id);
  if (idx > 0) {
    state.objects.splice(idx, 1);
    state.objects.splice(idx - 1, 0, sel);
    draw();
  }
});

duplicateBtn.addEventListener('click', () => {
  const sel = getSelected();
  if (!sel) return;
  const copy = cloneObject(sel);
  copy.id = randomId();
  copy.x += 20;
  copy.y += 20;
  if (copy.type === 'image') {
    // image reference is fine
  }
  state.objects.push(copy);
  setSelected(copy.id);
  draw();
});

function deleteSelected() {
  const sel = getSelected();
  if (!sel) return;
  state.objects = state.objects.filter((o) => o.id !== sel.id);
  setSelected(null);
  draw();
}

deleteBtn.addEventListener('click', deleteSelected);

exportPngBtn.addEventListener('click', () => {
  const scale = parseInt(exportScaleSelect.value || '1', 10);
  const w = canvas.width * scale;
  const h = canvas.height * scale;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  octx.scale(scale, scale);

  // draw scene onto export canvas
  const prevCtx = ctx;
  const prevCanvas = canvas;
  // Temporarily redirect drawing to export canvas context by swapping globals
  const temp = { ctx, canvas };
  (function withExportContext(fn) {
    window.ctx = octx;
    window.canvas = out;
    try {
      draw();
    } finally {
      window.ctx = prevCtx;
      window.canvas = prevCanvas;
    }
  })();

  // Trigger download
  out.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tshirt-mockup.png';
    a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
});

function cloneObject(obj) {
  const base = JSON.parse(JSON.stringify({ ...obj, image: undefined }));
  if (obj.type === 'image' && obj.image) base.image = obj.image;
  return base;
}

// Initialize
function init() {
  state.shirtColor = shirtColorInput.value || '#ffffff';
  draw();
}

init();