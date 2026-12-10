/* =========================================================================
   BoxSpec 3D — Offline Enclosure & Cutout Designer
   100% Vanilla JS (Zero external libraries or network requests)
   ========================================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "boxspec3d_state_v1";

  // Unit conversion factors (internal model always stored in millimeters)
  const UNITS = {
    mm: { factor: 1, decimals: 1, step: 1, fineStep: 0.5, label: "mm" },
    cm: { factor: 0.1, decimals: 2, step: 0.5, fineStep: 0.1, label: "cm" },
    in: { factor: 1 / 25.4, decimals: 2, step: 0.1, fineStep: 0.05, label: "in" }
  };

  // One-click & draggable hardware + shape presets (in mm)
  const COMPONENT_PRESETS = {
    lcd16x2: { label: "16x2 LCD Window", shape: "rect", w: 72, h: 25 },
    max4466: { label: "MAX4466 Mic", shape: "circle", d: 10 },
    led5mm:  { label: "5mm Status LED", shape: "circle", d: 5.2 },
    buzzer:  { label: "Active Buzzer", shape: "circle", d: 12 },
    usb:     { label: "ESP32 USB Port", shape: "slot", w: 12, h: 7 },
    rc522:   { label: "RC522 RFID Zone", shape: "rect", w: 40, h: 60 },
    m3:      { label: "M3 Mounting Hole", shape: "circle", d: 3.2 },
    circle:  { label: "Circle Cutout", shape: "circle", d: 15 },
    rect:    { label: "Rect Cutout", shape: "rect", w: 25, h: 15 },
    slot:    { label: "Pill Slot", shape: "slot", w: 22, h: 8 }
  };

  // Default state (all dimensions in mm)
  function createDefaultState() {
    return {
      projectName: "UM Library Noise Monitor Shell",
      unit: "mm",
      dimMode: "outer", // "outer" | "inner"
      posMode: "ruler", // "ruler" | "center"
      length: 180,      // X axis (Width: Left -> Right)
      width: 120,       // Z axis (Length/Depth: Front -> Back)
      height: 75,       // Y axis (Height: Bottom -> Top)
      thickness: 3,     // Wall thickness
      viewMode: "3d",   // "3d" | "2d"
      renderStyle: "solid", // "solid" | "xray" | "wire"
      explode: 0,       // 0..100
      showLid: true,
      showDims: true,
      showHoleLabels: true,
      activeFace: "front",
      selectedHoleId: null,
      editingHoleId: null,
      holes: [],
      measures: []
    };
  }

  // Sample IT 10 Noise Monitor enclosure preset
  function createIT10PresetState() {
    const s = createDefaultState();
    s.projectName = "UM Library Noise Monitor v2";
    s.length = 185;
    s.width = 125;
    s.height = 75;
    s.thickness = 3;
    s.holes = [
      { id: uid(), face: "front", label: "16x2 I2C LCD", shape: "rect", w: 72, h: 25, x: 64, y: 42 },
      { id: uid(), face: "front", label: "MAX4466 Mic", shape: "circle", d: 10, x: 142, y: 45 },
      { id: uid(), face: "front", label: "Green LED", shape: "circle", d: 5.2, x: 128, y: 22 },
      { id: uid(), face: "front", label: "Yellow LED", shape: "circle", d: 5.2, x: 142, y: 22 },
      { id: uid(), face: "front", label: "Red LED", shape: "circle", d: 5.2, x: 156, y: 22 },
      { id: uid(), face: "top",   label: "RC522 Tap Area", shape: "rect", w: 42, h: 62, x: 92.5, y: 62.5 },
      { id: uid(), face: "right", label: "Active Buzzer", shape: "circle", d: 12, x: 62.5, y: 40 },
      { id: uid(), face: "back",  label: "ESP32 USB Power", shape: "slot", w: 14, h: 8, x: 92.5, y: 18 }
    ];
    s.measures = [
      { id: uid(), face: "front", label: "LCD-to-Mic clearance", x1: 100, y1: 45, x2: 137, y2: 45 },
      { id: uid(), face: "front", label: "LED pitch span", x1: 128, y1: 22, x2: 156, y2: 22 }
    ];
    return s;
  }

  function uid() {
    return "id_" + Math.random().toString(36).slice(2, 9);
  }

  // Load saved state or start with IT 10 preset on first visit so user sees a working example
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Object.assign(createDefaultState(), parsed, {
          editingHoleId: null,
          selectedHoleId: null
        });
      }
    } catch (_) {
      // Ignore storage errors on restricted file:// environments
    }
    return createIT10PresetState();
  }

  let state = loadState();

  function saveState() {
    try {
      const toSave = {
        projectName: state.projectName,
        unit: state.unit,
        dimMode: state.dimMode,
        length: state.length,
        width: state.width,
        height: state.height,
        thickness: state.thickness,
        renderStyle: state.renderStyle,
        showLid: state.showLid,
        showDims: state.showDims,
        showHoleLabels: state.showHoleLabels,
        holes: state.holes,
        measures: state.measures
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch (_) {
      // Ignore storage quota / privacy errors
    }
  }

  // Camera state for 3D viewport
  const camera = {
    yaw: -0.62,     // radians around Y
    pitch: 0.44,    // radians around X
    zoom: 1.0,
    panX: 0,
    panY: 0,
    isDragging: false,
    dragMode: "orbit", // "orbit" | "pan"
    button: 0,
    downX: 0,
    downY: 0,
    moved: false,
    lastX: 0,
    lastY: 0
  };

  // Undo / Redo history & Clipboard
  const MAX_HISTORY = 50;
  const undoStack = [];
  const redoStack = [];
  let clipboardHole = null;

  function captureSnapshot() {
    return JSON.stringify({
      projectName: state.projectName,
      length: state.length,
      width: state.width,
      height: state.height,
      thickness: state.thickness,
      holes: state.holes,
      measures: state.measures
    });
  }

  function pushHistory(customSnapshot = null) {
    const snap = customSnapshot || captureSnapshot();
    if (undoStack.length > 0 && undoStack[undoStack.length - 1] === snap) return;
    undoStack.push(snap);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
    syncHistoryButtons();
  }

  function applySnapshot(snapStr) {
    const parsed = JSON.parse(snapStr);
    state.projectName = parsed.projectName;
    state.length = parsed.length;
    state.width = parsed.width;
    state.height = parsed.height;
    state.thickness = parsed.thickness;
    state.holes = parsed.holes;
    state.measures = parsed.measures;

    if (state.selectedHoleId && !state.holes.some((h) => h.id === state.selectedHoleId)) {
      state.selectedHoleId = null;
      state.editingHoleId = null;
      resetHoleForm();
    } else if (state.selectedHoleId) {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (hl) loadHoleIntoForm(hl);
    }
    syncAll();
    syncHistoryButtons();
  }

  function undo() {
    if (undoStack.length === 0) return;
    redoStack.push(captureSnapshot());
    const prev = undoStack.pop();
    applySnapshot(prev);
    showToast("Undid last change.");
  }

  function redo() {
    if (redoStack.length === 0) return;
    undoStack.push(captureSnapshot());
    const next = redoStack.pop();
    applySnapshot(next);
    showToast("Redid change.");
  }

  function syncHistoryButtons() {
    if (el.btnUndo) el.btnUndo.disabled = undoStack.length === 0;
    if (el.btnRedo) el.btnRedo.disabled = redoStack.length === 0;
  }

  // Interactive 2D Tap-to-Measure state
  const tapMeasure = {
    active: false,
    face: null,
    p1: null
  };

  // Interactive hole drag / resize state (for both 3D Canvas and 2D Blueprint)
  let projectedHoles3D = [];
  let projectedFaces3D = [];
  let draggingPresetKey = null;
  let resizeModalContext = null; // { type: "box" } | { type: "hole", holeId }
  const dragHole = {
    active: false,
    mode: null, // "3d" | "2d" | "resize2d"
    holeId: null,
    faceKey: null,
    handle: null, // "e" | "w" | "n" | "s" | "ne" | "nw" | "se" | "sw"
    beforeSnap: null,
    moved: false,
    startX: 0,
    startY: 0,
    origHoleX: 0,
    origHoleY: 0,
    // 3D screen-space basis vectors (px per mm)
    uVec: [1, 0],
    vVec: [0, -1],
    // 2D panel bounds in SVG mm
    px: 0,
    py: 0,
    pw: 0,
    ph: 0
  };

  // DOM References
  const el = {
    canvas: document.getElementById("canvas3d"),
    svgBlueprint: document.getElementById("svgBlueprint"),
    view3dContainer: document.getElementById("view3dContainer"),
    view2dContainer: document.getElementById("view2dContainer"),
    cameraBar: document.getElementById("cameraBar"),
    blueprintBar: document.getElementById("blueprintBar"),

    inputProjectName: document.getElementById("inputProjectName"),
    inputLength: document.getElementById("inputLength"),
    rangeLength: document.getElementById("rangeLength"),
    inputWidth: document.getElementById("inputWidth"),
    rangeWidth: document.getElementById("rangeWidth"),
    inputHeight: document.getElementById("inputHeight"),
    rangeHeight: document.getElementById("rangeHeight"),
    inputThickness: document.getElementById("inputThickness"),
    rangeThickness: document.getElementById("rangeThickness"),
    rangeExplode: document.getElementById("rangeExplode"),
    explodeVal: document.getElementById("explodeVal"),
    chkShowLid: document.getElementById("chkShowLid"),
    chkShowDims: document.getElementById("chkShowDims"),
    chkShowHoleLabels: document.getElementById("chkShowHoleLabels"),

    specOuter: document.getElementById("specOuter"),
    specInner: document.getElementById("specInner"),
    specVolume: document.getElementById("specVolume"),
    specArea: document.getElementById("specArea"),
    panelCutTableBody: document.getElementById("panelCutTableBody"),

    hudOuter: document.getElementById("hudOuter"),
    hudWall: document.getElementById("hudWall"),
    hudFaceName: document.getElementById("hudFaceName"),
    hudTapBanner: document.getElementById("hudTapBanner"),
    hudTapText: document.getElementById("hudTapText"),
    btnCancelTap: document.getElementById("btnCancelTap"),

    activeFaceLabel: document.getElementById("activeFaceLabel"),
    activeFaceSize: document.getElementById("activeFaceSize"),
    holesCountBadge: document.getElementById("holesCountBadge"),
    measuresCountBadge: document.getElementById("measuresCountBadge"),

    holeForm: document.getElementById("holeForm"),
    holeFormTitle: document.getElementById("holeFormTitle"),
    btnCancelEditHole: document.getElementById("btnCancelEditHole"),
    holeLabel: document.getElementById("holeLabel"),
    holeCircleFields: document.getElementById("holeCircleFields"),
    holeRectFields: document.getElementById("holeRectFields"),
    holeDiameter: document.getElementById("holeDiameter"),
    holeW: document.getElementById("holeW"),
    holeH: document.getElementById("holeH"),
    holeX: document.getElementById("holeX"),
    holeY: document.getElementById("holeY"),
    holeRulerFields: document.getElementById("holeRulerFields"),
    holeCenterFields: document.getElementById("holeCenterFields"),
    holeLeftStart: document.getElementById("holeLeftStart"),
    holeLeftEnd: document.getElementById("holeLeftEnd"),
    holeBottomStart: document.getElementById("holeBottomStart"),
    holeBottomEnd: document.getElementById("holeBottomEnd"),
    btnSaveHole: document.getElementById("btnSaveHole"),
    holeValidationMsg: document.getElementById("holeValidationMsg"),
    holesList: document.getElementById("holesList"),
    holesEmptyState: document.getElementById("holesEmptyState"),
    btnClearHoles: document.getElementById("btnClearHoles"),

    measureForm: document.getElementById("measureForm"),
    measureFace: document.getElementById("measureFace"),
    measureLabel: document.getElementById("measureLabel"),
    measureX1: document.getElementById("measureX1"),
    measureY1: document.getElementById("measureY1"),
    measureX2: document.getElementById("measureX2"),
    measureY2: document.getElementById("measureY2"),
    measurePreviewDist: document.getElementById("measurePreviewDist"),
    measuresList: document.getElementById("measuresList"),
    measuresEmptyState: document.getElementById("measuresEmptyState"),
    btnClearMeasures: document.getElementById("btnClearMeasures"),

    exportDialog: document.getElementById("exportDialog"),
    exportTextPreview: document.getElementById("exportTextPreview"),
    printSheet: document.getElementById("printSheet"),
    toast: document.getElementById("toast"),

    btnUndo: document.getElementById("btnUndo"),
    btnRedo: document.getElementById("btnRedo"),
    canvasHint: document.getElementById("canvasHint"),
    contextMenu: document.getElementById("contextMenu"),

    quickEditBar: document.getElementById("quickEditBar"),
    qeFaceTag: document.getElementById("qeFaceTag"),
    qeLabel: document.getElementById("qeLabel"),
    qeShape: document.getElementById("qeShape"),
    qeCircleFields: document.getElementById("qeCircleFields"),
    qeRectFields: document.getElementById("qeRectFields"),
    qeRadius: document.getElementById("qeRadius"),
    qeDiameter: document.getElementById("qeDiameter"),
    qeW: document.getElementById("qeW"),
    qeH: document.getElementById("qeH"),
    qeRulerFields: document.getElementById("qeRulerFields"),
    qeCenterFields: document.getElementById("qeCenterFields"),
    qeLeftStart: document.getElementById("qeLeftStart"),
    qeLeftEnd: document.getElementById("qeLeftEnd"),
    qeBotStart: document.getElementById("qeBotStart"),
    qeBotEnd: document.getElementById("qeBotEnd"),
    qeX: document.getElementById("qeX"),
    qeY: document.getElementById("qeY"),
    qeDuplicate: document.getElementById("qeDuplicate"),
    qeDelete: document.getElementById("qeDelete"),
    qeClose: document.getElementById("qeClose"),

    stage: document.querySelector(".stage"),
    resizeDialog: document.getElementById("resizeDialog"),
    resizeDialogTitle: document.getElementById("resizeDialogTitle"),
    resizeForm: document.getElementById("resizeForm"),
    resizeBoxFields: document.getElementById("resizeBoxFields"),
    resizeHoleFields: document.getElementById("resizeHoleFields"),
    resizeHoleLead: document.getElementById("resizeHoleLead"),
    rzHoleCircle: document.getElementById("rzHoleCircle"),
    rzHoleRect: document.getElementById("rzHoleRect"),
    rzBoxL: document.getElementById("rzBoxL"),
    rzBoxW: document.getElementById("rzBoxW"),
    rzBoxH: document.getElementById("rzBoxH"),
    rzBoxT: document.getElementById("rzBoxT"),
    rzHoleR: document.getElementById("rzHoleR"),
    rzHoleD: document.getElementById("rzHoleD"),
    rzHoleW: document.getElementById("rzHoleW"),
    rzHoleH: document.getElementById("rzHoleH")
  };

  let holeFormShape = "circle";

  // =========================================================================
  // Unit Formatting & Geometry Helpers
  // =========================================================================
  function toDisplay(mmVal) {
    const u = UNITS[state.unit];
    return Number((mmVal * u.factor).toFixed(u.decimals));
  }

  function fromDisplay(displayVal) {
    const u = UNITS[state.unit];
    return Number(displayVal) / u.factor;
  }

  function fmt(mmVal, includeUnit = true) {
    const u = UNITS[state.unit];
    const v = (mmVal * u.factor).toFixed(u.decimals).replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
    return includeUnit ? `${v} ${u.label}` : v;
  }

  function cap(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function getOuterDims() {
    return {
      L: Math.max(20, state.length),
      W: Math.max(20, state.width),
      H: Math.max(15, state.height),
      T: Math.max(0.5, Math.min(state.thickness, Math.min(state.length, state.width, state.height) / 3))
    };
  }

  function getInnerDims() {
    const { L, W, H, T } = getOuterDims();
    return {
      L: Math.max(1, L - 2 * T),
      W: Math.max(1, W - 2 * T),
      H: Math.max(1, H - 2 * T)
    };
  }

  // Face metadata: width (u), height (v), 3D origin, uDir, vDir, outward normal
  function getFaceDefs() {
    const { L, W, H } = getOuterDims();
    const hL = L / 2;
    const hW = W / 2;
    const hH = H / 2;

    return {
      front: {
        name: "Front",
        w: L, h: H,
        origin: [-hL, -hH, hW],
        uDir: [1, 0, 0],
        vDir: [0, 1, 0],
        normal: [0, 0, 1]
      },
      back: {
        name: "Back",
        w: L, h: H,
        origin: [hL, -hH, -hW],
        uDir: [-1, 0, 0],
        vDir: [0, 1, 0],
        normal: [0, 0, -1]
      },
      right: {
        name: "Right",
        w: W, h: H,
        origin: [hL, -hH, hW],
        uDir: [0, 0, -1],
        vDir: [0, 1, 0],
        normal: [1, 0, 0]
      },
      left: {
        name: "Left",
        w: W, h: H,
        origin: [-hL, -hH, -hW],
        uDir: [0, 0, 1],
        vDir: [0, 1, 0],
        normal: [-1, 0, 0]
      },
      top: {
        name: "Top",
        w: L, h: W,
        origin: [-hL, hH, hW],
        uDir: [1, 0, 0],
        vDir: [0, 0, -1],
        normal: [0, 1, 0]
      },
      bottom: {
        name: "Bottom",
        w: L, h: W,
        origin: [-hL, -hH, -hW],
        uDir: [1, 0, 0],
        vDir: [0, 0, 1],
        normal: [0, -1, 0]
      }
    };
  }

  function getFaceSize(faceKey) {
    const f = getFaceDefs()[faceKey];
    return { w: f.w, h: f.h };
  }

  // Validate whether a hole fits inside the usable inner margin of its face
  function validateHole(hole) {
    const { T } = getOuterDims();
    const { w: fw, h: fh } = getFaceSize(hole.face);
    const halfW = hole.shape === "circle" ? hole.d / 2 : hole.w / 2;
    const halfH = hole.shape === "circle" ? hole.d / 2 : hole.h / 2;

    const minX = hole.x - halfW;
    const maxX = hole.x + halfW;
    const minY = hole.y - halfH;
    const maxY = hole.y + halfH;

    if (minX < 0 || maxX > fw || minY < 0 || maxY > fh) {
      return { valid: false, level: "error", msg: "Cutout extends outside the box face." };
    }
    if (minX < T || maxX > fw - T || minY < T || maxY > fh - T) {
      return { valid: false, level: "warn", msg: `Overlaps the ${fmt(T)} wall thickness margin.` };
    }
    return { valid: true, level: "ok", msg: "" };
  }

  // Generate 2D polygon points for a hole in face-local (u, v) coordinates
  function getHoleLocalPoints(hole) {
    const pts = [];
    if (hole.shape === "circle") {
      const r = hole.d / 2;
      const segs = 28;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push([hole.x + Math.cos(a) * r, hole.y + Math.sin(a) * r]);
      }
    } else if (hole.shape === "rect") {
      const hw = hole.w / 2;
      const hh = hole.h / 2;
      pts.push(
        [hole.x - hw, hole.y - hh],
        [hole.x + hw, hole.y - hh],
        [hole.x + hw, hole.y + hh],
        [hole.x - hw, hole.y + hh]
      );
    } else if (hole.shape === "slot") {
      // Rounded stadium / pill slot
      const hw = hole.w / 2;
      const hh = hole.h / 2;
      const r = Math.min(hw, hh);
      const straightX = Math.max(0, hw - r);
      const straightY = Math.max(0, hh - r);
      const arcSteps = 8;
      const corners = [
        { cx: hole.x + straightX, cy: hole.y + straightY, start: 0, end: Math.PI / 2 },
        { cx: hole.x - straightX, cy: hole.y + straightY, start: Math.PI / 2, end: Math.PI },
        { cx: hole.x - straightX, cy: hole.y - straightY, start: Math.PI, end: 1.5 * Math.PI },
        { cx: hole.x + straightX, cy: hole.y - straightY, start: 1.5 * Math.PI, end: 2 * Math.PI }
      ];
      for (const c of corners) {
        for (let i = 0; i <= arcSteps; i++) {
          const a = c.start + (i / arcSteps) * (c.end - c.start);
          pts.push([c.cx + Math.cos(a) * r, c.cy + Math.sin(a) * r]);
        }
      }
    }
    return pts;
  }

  // Convert face-local (u, v) to 3D world point (including explode offset)
  function faceToWorld(faceDef, u, v, explodeDist, normalOffset = 0) {
    const nOff = explodeDist + normalOffset;
    return [
      faceDef.origin[0] + faceDef.uDir[0] * u + faceDef.vDir[0] * v + faceDef.normal[0] * nOff,
      faceDef.origin[1] + faceDef.uDir[1] * u + faceDef.vDir[1] * v + faceDef.normal[1] * nOff,
      faceDef.origin[2] + faceDef.uDir[2] * u + faceDef.vDir[2] * v + faceDef.normal[2] * nOff
    ];
  }

  // =========================================================================
  // 3D Math & Pure Canvas 2D Projection Engine (100% Offline)
  // =========================================================================
  function rotatePoint(p) {
    const cy = Math.cos(camera.yaw);
    const sy = Math.sin(camera.yaw);
    const cp = Math.cos(camera.pitch);
    const sp = Math.sin(camera.pitch);

    // Yaw around Y axis
    const x1 = p[0] * cy - p[2] * sy;
    const z1 = p[0] * sy + p[2] * cy;
    const y1 = p[1];

    // Pitch around X axis
    const y2 = y1 * cp - z1 * sp;
    const z2 = y1 * sp + z1 * cp;

    return [x1, y2, z2];
  }

  function projectPoint(p, width, height, scale) {
    const r = rotatePoint(p);
    // Gentle perspective projection so proportions stay CAD-accurate
    const camDist = 900;
    const persp = camDist / (camDist - r[2]);
    return {
      x: width / 2 + camera.panX + r[0] * scale * persp,
      y: height / 2 + camera.panY - r[1] * scale * persp,
      z: r[2]
    };
  }

  function render3D() {
    const canvas = el.canvas;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const { L, W, H, T } = getOuterDims();
    const maxSpan = Math.max(L, W, H, 60);
    const baseScale = (Math.min(w, h) * 0.46) / maxSpan;
    const scale = baseScale * camera.zoom;
    const explodeDist = (state.explode / 100) * (maxSpan * 0.36);

    const faces = getFaceDefs();
    const faceKeys = Object.keys(faces).filter((k) => state.showLid || k !== "top");

    // Light direction in view space (top-front-left)
    const lightDir = [-0.35, 0.72, 0.6];

    // Build renderable face list and sort back-to-front by center Z
    const renderList = faceKeys.map((key) => {
      const f = faces[key];
      const corners3d = [
        faceToWorld(f, 0, 0, explodeDist),
        faceToWorld(f, f.w, 0, explodeDist),
        faceToWorld(f, f.w, f.h, explodeDist),
        faceToWorld(f, 0, f.h, explodeDist)
      ];
      const center3d = faceToWorld(f, f.w / 2, f.h / 2, explodeDist);
      const rCenter = rotatePoint(center3d);
      const rNormal = rotatePoint(f.normal);

      // Facing camera check (in view space, +Z points toward viewer)
      const facingCam = rNormal[2] > -0.05;
      const dot = Math.max(0, rNormal[0] * lightDir[0] + rNormal[1] * lightDir[1] + rNormal[2] * lightDir[2]);

      return {
        key,
        f,
        corners3d,
        corners2d: corners3d.map((pt) => projectPoint(pt, w, h, scale)),
        depth: rCenter[2],
        facingCam,
        shade: 0.80 + dot * 0.20
      };
    });

    renderList.sort((a, b) => a.depth - b.depth);
    projectedHoles3D = [];
    projectedFaces3D = [];

    // Draw subtle ground shadow ellipse beneath box
    drawGroundGrid(ctx, w, h, scale, L, W, H, explodeDist);

    // Draw each face back-to-front
    for (const item of renderList) {
      const isSelectedFace = item.key === state.activeFace;
      const c2 = item.corners2d;

      ctx.beginPath();
      ctx.moveTo(c2[0].x, c2[0].y);
      ctx.lineTo(c2[1].x, c2[1].y);
      ctx.lineTo(c2[2].x, c2[2].y);
      ctx.lineTo(c2[3].x, c2[3].y);
      ctx.closePath();

      // Fill according to renderStyle
      if (state.renderStyle === "solid") {
        const baseR = isSelectedFace ? 248 : 242;
        const baseG = isSelectedFace ? 235 : 239;
        const baseB = isSelectedFace ? 235 : 231;
        const r = Math.round(baseR * item.shade);
        const g = Math.round(baseG * item.shade);
        const b = Math.round(baseB * item.shade);
        ctx.fillStyle = item.facingCam ? `rgb(${r},${g},${b})` : `rgb(${Math.round(r * 0.82)},${Math.round(g * 0.82)},${Math.round(b * 0.82)})`;
        ctx.fill();
      } else if (state.renderStyle === "xray") {
        ctx.fillStyle = isSelectedFace ? "rgba(122, 19, 21, 0.14)" : "rgba(235, 232, 223, 0.36)";
        ctx.fill();
      }

      // Outer edge stroke
      ctx.strokeStyle = isSelectedFace ? "#7a1315" : (state.renderStyle === "wire" ? "#3b3730" : "#6c665c");
      ctx.lineWidth = isSelectedFace ? 2.1 : 1.2;
      ctx.stroke();

      // Draw inner wall-thickness dashed boundary on front-facing faces
      if (item.facingCam && T > 0 && item.f.w > 2 * T && item.f.h > 2 * T) {
        const innerPts = [
          faceToWorld(item.f, T, T, explodeDist, 0.1),
          faceToWorld(item.f, item.f.w - T, T, explodeDist, 0.1),
          faceToWorld(item.f, item.f.w - T, item.f.h - T, explodeDist, 0.1),
          faceToWorld(item.f, T, item.f.h - T, explodeDist, 0.1)
        ].map((pt) => projectPoint(pt, w, h, scale));

        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(innerPts[0].x, innerPts[0].y);
        ctx.lineTo(innerPts[1].x, innerPts[1].y);
        ctx.lineTo(innerPts[2].x, innerPts[2].y);
        ctx.lineTo(innerPts[3].x, innerPts[3].y);
        ctx.closePath();
        ctx.strokeStyle = "rgba(110, 104, 94, 0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // Draw holes belonging to this face
      const faceHoles = state.holes.filter((hl) => hl.face === item.key);
      if (faceHoles.length > 0 && (item.facingCam || state.renderStyle !== "solid")) {
        for (const hl of faceHoles) {
          draw3DHole(ctx, item.f, hl, explodeDist, w, h, scale, item.facingCam);
        }
      }

      // Draw custom measurements on this face
      const faceMeasures = state.measures.filter((m) => m.face === item.key);
      if (faceMeasures.length > 0 && (item.facingCam || state.renderStyle !== "solid")) {
        for (const m of faceMeasures) {
          draw3DCustomMeasure(ctx, item.f, m, explodeDist, w, h, scale);
        }
      }

      // Subtle face label on front-facing panels & record face projection for drag-and-drop placement
      if (item.facingCam) {
        const pOrigin = projectPoint(faceToWorld(item.f, 0, 0, explodeDist, 0.3), w, h, scale);
        const pU = projectPoint(faceToWorld(item.f, 1, 0, explodeDist, 0.3), w, h, scale);
        const pV = projectPoint(faceToWorld(item.f, 0, 1, explodeDist, 0.3), w, h, scale);
        projectedFaces3D.push({
          faceKey: item.key,
          fw: item.f.w,
          fh: item.f.h,
          poly: c2,
          origin2d: pOrigin,
          uVec: [pU.x - pOrigin.x, pU.y - pOrigin.y],
          vVec: [pV.x - pOrigin.x, pV.y - pOrigin.y]
        });

        const labelPos = projectPoint(faceToWorld(item.f, item.f.w / 2, item.f.h - Math.min(12, item.f.h * 0.15), explodeDist, 0.4), w, h, scale);
        ctx.save();
        ctx.font = "600 11px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isSelectedFace ? "#7a1315" : "rgba(75, 70, 62, 0.72)";
        ctx.fillText(item.f.name.toUpperCase(), labelPos.x, labelPos.y);
        ctx.restore();
      }
    }

    // Draw outer L, W, H 3D dimension callout lines
    if (state.showDims) {
      draw3DDimensionLines(ctx, L, W, H, explodeDist, w, h, scale);
    }

    ctx.restore();
  }

  function drawGroundGrid(ctx, w, h, scale, L, W, H, explodeDist) {
    const yFloor = -H / 2 - explodeDist - 8;
    const pad = Math.max(L, W) * 0.28;
    const x1 = -L / 2 - pad;
    const x2 = L / 2 + pad;
    const z1 = -W / 2 - pad;
    const z2 = W / 2 + pad;

    const p0 = projectPoint([x1, yFloor, z1], w, h, scale);
    const p1 = projectPoint([x2, yFloor, z1], w, h, scale);
    const p2 = projectPoint([x2, yFloor, z2], w, h, scale);
    const p3 = projectPoint([x1, yFloor, z2], w, h, scale);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.fillStyle = "rgba(31, 29, 26, 0.035)";
    ctx.fill();
    ctx.strokeStyle = "rgba(31, 29, 26, 0.09)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function draw3DHole(ctx, faceDef, hole, explodeDist, w, h, scale, facingCam) {
    const localPts = getHoleLocalPoints(hole);
    const check = validateHole(hole);
    const isSelected = hole.id === state.selectedHoleId;

    const projPts = localPts.map(([u, v]) =>
      projectPoint(faceToWorld(faceDef, u, v, explodeDist, 0.3), w, h, scale)
    );

    ctx.save();
    ctx.beginPath();
    projPts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();

    if (facingCam) {
      ctx.fillStyle = !check.valid
        ? "rgba(180, 35, 24, 0.24)"
        : (isSelected ? "rgba(122, 19, 21, 0.28)" : "rgba(31, 29, 26, 0.72)");
      ctx.fill();
    }

    ctx.strokeStyle = !check.valid ? "#b42318" : (isSelected ? "#7a1315" : "#1f1d1a");
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.stroke();

    // Hole label tag when facing camera
    const spanMm = hole.shape === "circle" ? hole.d : Math.max(hole.w, hole.h);
    const shouldShowLabel = facingCam && (isSelected || (state.showHoleLabels && state.showDims) || (state.showDims && spanMm >= 18));
    if (shouldShowLabel) {
      const center = projectPoint(faceToWorld(faceDef, hole.x, hole.y, explodeDist, 0.6), w, h, scale);
      ctx.font = "600 10px 'Segoe UI', sans-serif";
      const text = hole.label;
      const tw = ctx.measureText(text).width;
      // Slightly offset small circular holes above their center so closely spaced LEDs remain readable
      const yOffset = spanMm < 14 ? -12 : 0;
      const ly = center.y + yOffset;
      ctx.fillStyle = isSelected ? "#7a1315" : "rgba(255,255,255,0.92)";
      ctx.fillRect(center.x - tw / 2 - 4, ly - 8, tw + 8, 15);
      ctx.strokeStyle = isSelected ? "#7a1315" : "rgba(31,29,26,0.22)";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(center.x - tw / 2 - 4, ly - 8, tw + 8, 15);
      ctx.fillStyle = isSelected ? "#ffffff" : "#1f1d1a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, center.x, ly);
    }

    // Record hit-test geometry and local screen-space basis for dragging in 3D
    if (facingCam) {
      const pOrigin = projectPoint(faceToWorld(faceDef, hole.x, hole.y, explodeDist, 0.3), w, h, scale);
      const pU = projectPoint(faceToWorld(faceDef, hole.x + 1, hole.y, explodeDist, 0.3), w, h, scale);
      const pV = projectPoint(faceToWorld(faceDef, hole.x, hole.y + 1, explodeDist, 0.3), w, h, scale);
      projectedHoles3D.push({
        holeId: hole.id,
        faceKey: hole.face,
        poly: projPts,
        center: pOrigin,
        uVec: [pU.x - pOrigin.x, pU.y - pOrigin.y],
        vVec: [pV.x - pOrigin.x, pV.y - pOrigin.y]
      });

      // Draw live edge-to-edge ruler guides when this hole is selected
      if (isSelected) {
        const hw = hole.shape === "circle" ? hole.d / 2 : hole.w / 2;
        const hh = hole.shape === "circle" ? hole.d / 2 : hole.h / 2;
        const leftEdge = Math.max(0, hole.x - hw);
        const rightEdge = Math.min(faceDef.w, hole.x + hw);
        const botEdge = Math.max(0, hole.y - hh);
        const topEdge = Math.min(faceDef.h, hole.y + hh);

        const drawEdgeGuide = (u1, v1, u2, v2, valMm) => {
          if (valMm < 0.2) return;
          const a = projectPoint(faceToWorld(faceDef, u1, v1, explodeDist, 0.9), w, h, scale);
          const b = projectPoint(faceToWorld(faceDef, u2, v2, explodeDist, 0.9), w, h, scale);
          ctx.save();
          ctx.strokeStyle = "#7a1315";
          ctx.lineWidth = 1.25;
          ctx.setLineDash([3, 2]);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.setLineDash([]);
          drawDimensionPill(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, fmt(valMm), "#f9ebeb", "#7a1315", "#7a1315");
          ctx.restore();
        };

        // Left distance, Bottom distance, Right gap, Top gap
        drawEdgeGuide(0, hole.y, leftEdge, hole.y, leftEdge);
        drawEdgeGuide(hole.x, 0, hole.x, botEdge, botEdge);
        drawEdgeGuide(rightEdge, hole.y, faceDef.w, hole.y, faceDef.w - rightEdge);
        drawEdgeGuide(hole.x, topEdge, hole.x, faceDef.h, faceDef.h - topEdge);
      }
    }
    ctx.restore();
  }

  function pointInPolygon(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function hitTestHole3D(canvasX, canvasY) {
    // Iterate front-to-back (last drawn = closest to camera)
    for (let i = projectedHoles3D.length - 1; i >= 0; i--) {
      const item = projectedHoles3D[i];
      if (pointInPolygon(canvasX, canvasY, item.poly)) return item;
      // Generous 10px grab radius around center for tiny screw/LED holes
      if (Math.hypot(canvasX - item.center.x, canvasY - item.center.y) <= 10) return item;
    }
    return null;
  }

  function hitTestFace3D(canvasX, canvasY) {
    // Iterate front-to-back to find which visible 3D face the cursor is over
    for (let i = projectedFaces3D.length - 1; i >= 0; i--) {
      const f = projectedFaces3D[i];
      if (pointInPolygon(canvasX, canvasY, f.poly)) {
        const dx = canvasX - f.origin2d.x;
        const dy = canvasY - f.origin2d.y;
        const [ux, uy] = f.uVec;
        const [vx, vy] = f.vVec;
        const det = ux * vy - uy * vx;
        let u = f.fw / 2;
        let v = f.fh / 2;
        if (Math.abs(det) > 1e-4) {
          const snap = (val) => Math.round(val * 2) / 2;
          u = Math.max(0, Math.min(f.fw, snap((dx * vy - dy * vx) / det)));
          v = Math.max(0, Math.min(f.fh, snap((ux * dy - uy * dx) / det)));
        }
        return { faceKey: f.faceKey, x: u, y: v };
      }
    }
    return null;
  }

  function draw3DCustomMeasure(ctx, faceDef, m, explodeDist, w, h, scale) {
    const p1 = projectPoint(faceToWorld(faceDef, m.x1, m.y1, explodeDist, 0.8), w, h, scale);
    const p2 = projectPoint(faceToWorld(faceDef, m.x2, m.y2, explodeDist, 0.8), w, h, scale);
    const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);

    ctx.save();
    ctx.strokeStyle = "#9a6e0b";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 2]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // End dots
    ctx.fillStyle = "#9a6e0b";
    ctx.beginPath();
    ctx.arc(p1.x, p1.y, 3, 0, Math.PI * 2);
    ctx.arc(p2.x, p2.y, 3, 0, Math.PI * 2);
    ctx.fill();

    // Distance pill at midpoint
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    drawDimensionPill(ctx, mx, my - 10, `${fmt(dist)}`, "#fbf4e2", "#9a6e0b", "#5c4104");
    ctx.restore();
  }

  function draw3DDimensionLines(ctx, L, W, H, explodeDist, w, h, scale) {
    const offset = 20 + explodeDist;
    const hL = L / 2;
    const hW = W / 2;
    const hH = H / 2;

    // Width (Left -> Right along bottom-front X axis)
    draw3DDimSegment(
      ctx,
      [-hL, -hH - explodeDist, hW + offset],
      [hL, -hH - explodeDist, hW + offset],
      `W: ${fmt(L)}`,
      w, h, scale, "#23507a"
    );

    // Length / Depth (Front -> Back along bottom-left Z axis)
    draw3DDimSegment(
      ctx,
      [-hL - offset, -hH - explodeDist, hW],
      [-hL - offset, -hH - explodeDist, -hW],
      `L: ${fmt(W)}`,
      w, h, scale, "#23507a"
    );

    // Height (along front-right vertical Y axis)
    draw3DDimSegment(
      ctx,
      [hL + offset, -hH, hW + explodeDist],
      [hL + offset, hH, hW + explodeDist],
      `H: ${fmt(H)}`,
      w, h, scale, "#7a1315"
    );
  }

  function draw3DDimSegment(ctx, a3, b3, label, w, h, scale, color) {
    const p1 = projectPoint(a3, w, h, scale);
    const p2 = projectPoint(b3, w, h, scale);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Small perpendicular ticks at endpoints
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 5;
    const ny = (dx / len) * 5;

    ctx.beginPath();
    ctx.moveTo(p1.x - nx, p1.y - ny);
    ctx.lineTo(p1.x + nx, p1.y + ny);
    ctx.moveTo(p2.x - nx, p2.y - ny);
    ctx.lineTo(p2.x + nx, p2.y + ny);
    ctx.stroke();

    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    drawDimensionPill(ctx, mx, my, label, "#ffffff", color, color);
    ctx.restore();
  }

  function drawDimensionPill(ctx, x, y, text, bg, border, textColor) {
    ctx.save();
    ctx.font = "600 11px 'Cascadia Mono', 'Consolas', monospace";
    const tw = ctx.measureText(text).width;
    const padX = 6;
    const ph = 18;
    const pw = tw + padX * 2;

    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  // =========================================================================
  // 2D Unfolded Flat Net Blueprint (SVG — Also used for 1:1 Scale Export!)
  // =========================================================================
  function getNetLayout() {
    const { L, W, H } = getOuterDims();
    const gap = 8; // mm gap between unfolded panels for clean cutting
    const margin = 20;

    // Cross layout:
    //            [ Top  ]
    // [ Left ]   [Front ] [ Right ] [ Back ]
    //            [Bottom]
    const col0 = margin;
    const col1 = col0 + W + gap;
    const col2 = col1 + L + gap;
    const col3 = col2 + W + gap;

    const row0 = margin;
    const row1 = row0 + W + gap;
    const row2 = row1 + H + gap;

    const totalW = col3 + L + margin;
    const totalH = row2 + W + margin + 12;

    return {
      totalW,
      totalH,
      panels: [
        { key: "top",    label: "TOP",    x: col1, y: row0, w: L, h: W },
        { key: "left",   label: "LEFT",   x: col0, y: row1, w: W, h: H },
        { key: "front",  label: "FRONT",  x: col1, y: row1, w: L, h: H },
        { key: "right",  label: "RIGHT",  x: col2, y: row1, w: W, h: H },
        { key: "back",   label: "BACK",   x: col3, y: row1, w: L, h: H },
        { key: "bottom", label: "BOTTOM", x: col1, y: row2, w: L, h: W }
      ]
    };
  }

  function buildBlueprintSvgMarkup(forExport = false) {
    const { T } = getOuterDims();
    const layout = getNetLayout();
    const ns = 'xmlns="http://www.w3.org/2000/svg"';
    const sizeAttrs = forExport
      ? `width="${layout.totalW}mm" height="${layout.totalH}mm" viewBox="0 0 ${layout.totalW} ${layout.totalH}"`
      : `viewBox="0 0 ${layout.totalW} ${layout.totalH}" width="${Math.min(1040, Math.round(layout.totalW * 2.1))}"`;

    let inner = `
      <rect x="0" y="0" width="${layout.totalW}" height="${layout.totalH}" fill="#ffffff"/>
      <text x="20" y="13" font-family="Segoe UI, Arial, sans-serif" font-size="6.5" font-weight="700" fill="#1f1d1a">
        ${escapeXml(state.projectName)} — 1:1 Unfolded Net (${fmt(state.length)} × ${fmt(state.width)} × ${fmt(state.height)}, Wall ${fmt(T)})
      </text>
    `;

    for (const p of layout.panels) {
      const isSelected = !forExport && p.key === state.activeFace;
      const stroke = isSelected ? "#7a1315" : "#1f1d1a";
      const fill = isSelected ? "#fdf5f5" : "#faf9f6";

      inner += `<g class="bp-face" data-face="${p.key}" data-px="${p.x}" data-py="${p.y}" data-pw="${p.w}" data-ph="${p.h}">`;
      // Outer cut rectangle
      inner += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${fill}" stroke="${stroke}" stroke-width="${isSelected ? 1.1 : 0.7}"/>`;

      // Inner wall-thickness margin dashed box
      if (p.w > 2 * T && p.h > 2 * T) {
        inner += `<rect x="${p.x + T}" y="${p.y + T}" width="${p.w - 2 * T}" height="${p.h - 2 * T}" fill="none" stroke="#9d978c" stroke-width="0.4" stroke-dasharray="2,2"/>`;
      }

      // Face title & dimensions
      inner += `<text x="${p.x + p.w / 2}" y="${p.y + 7.5}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="5.2" font-weight="700" fill="${isSelected ? "#7a1315" : "#59544b"}">${p.label} (${fmt(p.w, false)}×${fmt(p.h, false)} ${state.unit})</text>`;

      // Holes on this panel (Note: SVG Y increases downward, face Y increases upward from bottom!)
      const faceHoles = state.holes.filter((hl) => hl.face === p.key);
      for (const hl of faceHoles) {
        const cx = p.x + hl.x;
        const cy = p.y + (p.h - hl.y);
        const check = validateHole(hl);
        const hStroke = !check.valid ? "#b42318" : (hl.id === state.selectedHoleId && !forExport ? "#7a1315" : "#23507a");
        const hFill = !check.valid ? "rgba(180,35,24,0.12)" : "rgba(35,80,122,0.10)";

        inner += `<g class="bp-hole" data-hole-id="${hl.id}" data-face="${p.key}">`;
        if (hl.shape === "circle") {
          inner += `<circle cx="${cx}" cy="${cy}" r="${hl.d / 2}" fill="${hFill}" stroke="${hStroke}" stroke-width="0.65"/>`;
        } else if (hl.shape === "rect") {
          inner += `<rect x="${cx - hl.w / 2}" y="${cy - hl.h / 2}" width="${hl.w}" height="${hl.h}" fill="${hFill}" stroke="${hStroke}" stroke-width="0.65"/>`;
        } else {
          const rx = Math.min(hl.w, hl.h) / 2;
          inner += `<rect x="${cx - hl.w / 2}" y="${cy - hl.h / 2}" width="${hl.w}" height="${hl.h}" rx="${rx}" ry="${rx}" fill="${hFill}" stroke="${hStroke}" stroke-width="0.65"/>`;
        }

        // Crosshair at hole center
        inner += `<line x1="${cx - 2.2}" y1="${cy}" x2="${cx + 2.2}" y2="${cy}" stroke="${hStroke}" stroke-width="0.35"/>`;
        inner += `<line x1="${cx}" y1="${cy - 2.2}" x2="${cx}" y2="${cy + 2.2}" stroke="${hStroke}" stroke-width="0.35"/>`;

        // Label
        const sizeTxt = hl.shape === "circle" ? `Ø${fmt(hl.d, false)}` : `${fmt(hl.w, false)}×${fmt(hl.h, false)}`;
        inner += `<text x="${cx}" y="${cy - (hl.shape === "circle" ? hl.d / 2 : hl.h / 2) - 2}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="3.8" font-weight="600" fill="${hStroke}">${escapeXml(hl.label)} (${sizeTxt})</text>`;

        // 2D Drag-to-Resize Handles + Live Edge Ruler Lines when this hole is selected
        if (!forExport && hl.id === state.selectedHoleId) {
          const hw = hl.shape === "circle" ? hl.d / 2 : hl.w / 2;
          const hh = hl.shape === "circle" ? hl.d / 2 : hl.h / 2;
          const leftDist = Math.max(0, hl.x - hw);
          const botDist = Math.max(0, hl.y - hh);

          // Left edge ruler line
          if (leftDist >= 0.5) {
            inner += `<line x1="${p.x}" y1="${cy}" x2="${cx - hw}" y2="${cy}" stroke="#7a1315" stroke-width="0.45" stroke-dasharray="1.8,1.2"/>`;
            inner += `<text x="${p.x + leftDist / 2}" y="${cy - 1.6}" text-anchor="middle" font-family="Consolas, monospace" font-size="3.4" font-weight="700" fill="#7a1315">${fmt(leftDist)}</text>`;
          }
          // Bottom edge ruler line
          if (botDist >= 0.5) {
            inner += `<line x1="${cx}" y1="${p.y + p.h}" x2="${cx}" y2="${cy + hh}" stroke="#7a1315" stroke-width="0.45" stroke-dasharray="1.8,1.2"/>`;
            inner += `<text x="${cx + 2}" y="${p.y + p.h - botDist / 2}" text-anchor="start" font-family="Consolas, monospace" font-size="3.4" font-weight="700" fill="#7a1315">${fmt(botDist)}</text>`;
          }

          const hr = 2.1;
          if (hl.shape === "circle") {
            const rad = hl.d / 2;
            const handles = [
              { id: "e", x: cx + rad, y: cy, cur: "ew-resize" },
              { id: "w", x: cx - rad, y: cy, cur: "ew-resize" },
              { id: "n", x: cx, y: cy - rad, cur: "ns-resize" },
              { id: "s", x: cx, y: cy + rad, cur: "ns-resize" }
            ];
            for (const hd of handles) {
              inner += `<circle class="bp-resize-handle" data-hole-id="${hl.id}" data-handle="${hd.id}" cx="${hd.x}" cy="${hd.y}" r="${hr}" style="cursor:${hd.cur}"/>`;
            }
          } else {
            const hw = hl.w / 2;
            const hh = hl.h / 2;
            const handles = [
              { id: "nw", x: cx - hw, y: cy - hh, cur: "nwse-resize" },
              { id: "ne", x: cx + hw, y: cy - hh, cur: "nesw-resize" },
              { id: "sw", x: cx - hw, y: cy + hh, cur: "nesw-resize" },
              { id: "se", x: cx + hw, y: cy + hh, cur: "nwse-resize" }
            ];
            for (const hd of handles) {
              inner += `<rect class="bp-resize-handle" data-hole-id="${hl.id}" data-handle="${hd.id}" x="${hd.x - hr}" y="${hd.y - hr}" width="${hr * 2}" height="${hr * 2}" rx="0.5" style="cursor:${hd.cur}"/>`;
            }
          }
        }
        inner += `</g>`;
      }

      // Custom measurements on this panel
      const faceMeasures = state.measures.filter((m) => m.face === p.key);
      for (const m of faceMeasures) {
        const x1 = p.x + m.x1;
        const y1 = p.y + (p.h - m.y1);
        const x2 = p.x + m.x2;
        const y2 = p.y + (p.h - m.y2);
        const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);

        inner += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#9a6e0b" stroke-width="0.7" stroke-dasharray="2,1.2"/>`;
        inner += `<circle cx="${x1}" cy="${y1}" r="1.2" fill="#9a6e0b"/>`;
        inner += `<circle cx="${x2}" cy="${y2}" r="1.2" fill="#9a6e0b"/>`;
        inner += `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 2.2}" text-anchor="middle" font-family="Consolas, monospace" font-size="4.1" font-weight="700" fill="#7a5605">${fmt(dist)}</text>`;
      }

      // Active tap-to-measure start point marker
      if (!forExport && tapMeasure.active && tapMeasure.p1 && tapMeasure.face === p.key) {
        const tx = p.x + tapMeasure.p1.x;
        const ty = p.y + (p.h - tapMeasure.p1.y);
        inner += `<circle cx="${tx}" cy="${ty}" r="2.2" fill="#7a1315" stroke="#ffffff" stroke-width="0.6"/>`;
      }

      inner += `</g>`;
    }

    if (forExport) {
      return `<?xml version="1.0" encoding="UTF-8"?>\n<svg ${ns} ${sizeAttrs}>\n${inner}\n</svg>`;
    }
    return { viewBox: `0 0 ${layout.totalW} ${layout.totalH}`, width: Math.min(1040, Math.round(layout.totalW * 2.1)), inner };
  }

  function buildSingleFaceSvgMarkup(faceKey, forExport = true) {
    const { T } = getOuterDims();
    const { w, h } = getFaceSize(faceKey);
    const padX = 18;
    const padTop = 22;
    const padBottom = 16;
    const totalW = w + padX * 2;
    const totalH = h + padTop + padBottom;
    const px = padX;
    const py = padTop;

    let inner = `
      <rect x="0" y="0" width="${totalW}" height="${totalH}" fill="#ffffff"/>
      <text x="${px}" y="10" font-family="Segoe UI, Arial, sans-serif" font-size="5.5" font-weight="700" fill="#1f1d1a">
        ${escapeXml(state.projectName)} — ${cap(faceKey).toUpperCase()} FACE (${fmt(w, false)} × ${fmt(h)}, Wall ${fmt(T)})
      </text>
      <text x="${px}" y="16" font-family="Consolas, monospace" font-size="3.8" fill="#59544b">
        Scale 1:1 (${state.unit}) • Outer solid = cut line • Dashed = inner wall margin
      </text>
      <rect x="${px}" y="${py}" width="${w}" height="${h}" fill="#faf9f6" stroke="#1f1d1a" stroke-width="0.8"/>
    `;

    if (w > 2 * T && h > 2 * T) {
      inner += `<rect x="${px + T}" y="${py + T}" width="${w - 2 * T}" height="${h - 2 * T}" fill="none" stroke="#9d978c" stroke-width="0.45" stroke-dasharray="2,2"/>`;
    }

    // Width dimension line at bottom
    const dimY = py + h + 7;
    inner += `<line x1="${px}" y1="${dimY}" x2="${px + w}" y2="${dimY}" stroke="#23507a" stroke-width="0.45"/>`;
    inner += `<line x1="${px}" y1="${dimY - 2}" x2="${px}" y2="${dimY + 2}" stroke="#23507a" stroke-width="0.45"/>`;
    inner += `<line x1="${px + w}" y1="${dimY - 2}" x2="${px + w}" y2="${dimY + 2}" stroke="#23507a" stroke-width="0.45"/>`;
    inner += `<text x="${px + w / 2}" y="${dimY + 4.5}" text-anchor="middle" font-family="Consolas, monospace" font-size="4.2" font-weight="700" fill="#23507a">${fmt(w)}</text>`;

    // Height dimension line on left
    const dimX = px - 7;
    inner += `<line x1="${dimX}" y1="${py}" x2="${dimX}" y2="${py + h}" stroke="#7a1315" stroke-width="0.45"/>`;
    inner += `<line x1="${dimX - 2}" y1="${py}" x2="${dimX + 2}" y2="${py}" stroke="#7a1315" stroke-width="0.45"/>`;
    inner += `<line x1="${dimX - 2}" y1="${py + h}" x2="${dimX + 2}" y2="${py + h}" stroke="#7a1315" stroke-width="0.45"/>`;
    inner += `<text x="${dimX - 2.5}" y="${py + h / 2}" text-anchor="middle" font-family="Consolas, monospace" font-size="4.2" font-weight="700" fill="#7a1315" transform="rotate(-90 ${dimX - 2.5} ${py + h / 2})">${fmt(h)}</text>`;

    // Holes on this face
    const faceHoles = state.holes.filter((hl) => hl.face === faceKey);
    for (const hl of faceHoles) {
      const cx = px + hl.x;
      const cy = py + (h - hl.y);
      const check = validateHole(hl);
      const hStroke = !check.valid ? "#b42318" : "#23507a";
      const hFill = !check.valid ? "rgba(180,35,24,0.10)" : "rgba(35,80,122,0.08)";

      if (hl.shape === "circle") {
        inner += `<circle cx="${cx}" cy="${cy}" r="${hl.d / 2}" fill="${hFill}" stroke="${hStroke}" stroke-width="0.6"/>`;
      } else if (hl.shape === "rect") {
        inner += `<rect x="${cx - hl.w / 2}" y="${cy - hl.h / 2}" width="${hl.w}" height="${hl.h}" fill="${hFill}" stroke="${hStroke}" stroke-width="0.6"/>`;
      } else {
        const rx = Math.min(hl.w, hl.h) / 2;
        inner += `<rect x="${cx - hl.w / 2}" y="${cy - hl.h / 2}" width="${hl.w}" height="${hl.h}" rx="${rx}" ry="${rx}" fill="${hFill}" stroke="${hStroke}" stroke-width="0.6"/>`;
      }

      inner += `<line x1="${cx - 2.5}" y1="${cy}" x2="${cx + 2.5}" y2="${cy}" stroke="${hStroke}" stroke-width="0.35"/>`;
      inner += `<line x1="${cx}" y1="${cy - 2.5}" x2="${cx}" y2="${cy + 2.5}" stroke="${hStroke}" stroke-width="0.35"/>`;

      const sizeTxt = hl.shape === "circle" ? `Ø${fmt(hl.d, false)}` : `${fmt(hl.w, false)}×${fmt(hl.h, false)}`;
      const topY = cy - (hl.shape === "circle" ? hl.d / 2 : hl.h / 2) - 2.2;
      inner += `<text x="${cx}" y="${topY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="3.6" font-weight="700" fill="${hStroke}">${escapeXml(hl.label)} (${sizeTxt})</text>`;
    }

    // Custom measurements on this face
    const faceMeasures = state.measures.filter((m) => m.face === faceKey);
    for (const m of faceMeasures) {
      const x1 = px + m.x1;
      const y1 = py + (h - m.y1);
      const x2 = px + m.x2;
      const y2 = py + (h - m.y2);
      const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
      inner += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#9a6e0b" stroke-width="0.65" stroke-dasharray="2,1.2"/>`;
      inner += `<circle cx="${x1}" cy="${y1}" r="1.2" fill="#9a6e0b"/>`;
      inner += `<circle cx="${x2}" cy="${y2}" r="1.2" fill="#9a6e0b"/>`;
      inner += `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 2.2}" text-anchor="middle" font-family="Consolas, monospace" font-size="3.9" font-weight="700" fill="#7a5605">${escapeXml(m.label)}: ${fmt(dist)}</text>`;
    }

    if (forExport) {
      return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}mm" height="${totalH}mm" viewBox="0 0 ${totalW} ${totalH}">\n${inner}\n</svg>`;
    }
    return `<svg width="${totalW}mm" height="${totalH}mm" viewBox="0 0 ${totalW} ${totalH}">${inner}</svg>`;
  }

  function render2DBlueprint() {
    const bp = buildBlueprintSvgMarkup(false);
    el.svgBlueprint.setAttribute("viewBox", bp.viewBox);
    el.svgBlueprint.setAttribute("width", String(bp.width));
    el.svgBlueprint.innerHTML = bp.inner;
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // =========================================================================
  // UI Sync & Rendering
  // =========================================================================
  function syncAll() {
    syncBoxInputs();
    syncSpecsAndCutList();
    syncFaceUI();
    syncHolesList();
    syncMeasuresList();
    syncQuickEditBar();
    syncPosModeUI();
    syncHistoryButtons();
    updateMeasurePreview();
    render3D();
    if (state.viewMode === "2d") {
      render2DBlueprint();
    }
    saveState();
  }

  function syncQuickEditBar() {
    const hl = state.selectedHoleId ? state.holes.find((h) => h.id === state.selectedHoleId) : null;
    if (!hl) {
      el.quickEditBar.hidden = true;
      if (el.canvasHint) el.canvasHint.hidden = false;
      return;
    }

    el.quickEditBar.hidden = false;
    if (el.canvasHint) el.canvasHint.hidden = true;
    el.qeFaceTag.textContent = hl.face.toUpperCase();

    // Avoid clobbering active typing cursor
    if (document.activeElement !== el.qeLabel) el.qeLabel.value = hl.label;
    el.qeShape.value = hl.shape;
    el.qeCircleFields.hidden = hl.shape !== "circle";
    el.qeRectFields.hidden = hl.shape === "circle";

    if (hl.shape === "circle") {
      if (document.activeElement !== el.qeRadius) el.qeRadius.value = toDisplay(hl.d / 2);
      if (document.activeElement !== el.qeDiameter) el.qeDiameter.value = toDisplay(hl.d);
    } else {
      if (document.activeElement !== el.qeW) el.qeW.value = toDisplay(hl.w);
      if (document.activeElement !== el.qeH) el.qeH.value = toDisplay(hl.h);
    }

    if (document.activeElement !== el.qeX) el.qeX.value = toDisplay(hl.x);
    if (document.activeElement !== el.qeY) el.qeY.value = toDisplay(hl.y);

    // Sync Ruler Range fields (Left Start -> End, Bottom Start -> End)
    const hw = hl.shape === "circle" ? hl.d / 2 : hl.w / 2;
    const hh = hl.shape === "circle" ? hl.d / 2 : hl.h / 2;
    if (document.activeElement !== el.qeLeftStart) el.qeLeftStart.value = toDisplay(hl.x - hw);
    if (document.activeElement !== el.qeLeftEnd) el.qeLeftEnd.value = toDisplay(hl.x + hw);
    if (document.activeElement !== el.qeBotStart) el.qeBotStart.value = toDisplay(hl.y - hh);
    if (document.activeElement !== el.qeBotEnd) el.qeBotEnd.value = toDisplay(hl.y + hh);

    syncPosModeUI();
  }

  function syncPosModeUI() {
    const isRuler = state.posMode !== "center";
    document.querySelectorAll("[data-pos-mode]").forEach((btn) => {
      const active = btn.dataset.posMode === (isRuler ? "ruler" : "center");
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (el.holeRulerFields) el.holeRulerFields.hidden = !isRuler;
    if (el.holeCenterFields) el.holeCenterFields.hidden = isRuler;
    if (el.qeRulerFields) el.qeRulerFields.hidden = !isRuler;
    if (el.qeCenterFields) el.qeCenterFields.hidden = isRuler;
  }

  function deselectHole() {
    if (!state.selectedHoleId && !state.editingHoleId) return;
    state.selectedHoleId = null;
    resetHoleForm();
    syncHolesList();
    syncQuickEditBar();
    render3D();
    if (state.viewMode === "2d") render2DBlueprint();
  }

  function copySelectedHole() {
    const hl = state.holes.find((h) => h.id === state.selectedHoleId);
    if (!hl) return;
    clipboardHole = JSON.parse(JSON.stringify(hl));
    showToast(`Copied "${hl.label}".`);
  }

  function pasteHole(targetFace = state.activeFace, customX = null, customY = null) {
    if (!clipboardHole) {
      showToast("Clipboard is empty. Copy a hole first (Ctrl+C).");
      return;
    }
    pushHistory();
    const { w: fw, h: fh } = getFaceSize(targetFace);
    const copy = JSON.parse(JSON.stringify(clipboardHole));
    copy.id = uid();
    copy.face = targetFace;

    if (customX !== null && customY !== null) {
      copy.x = Number(Math.max(0, Math.min(fw, customX)).toFixed(1));
      copy.y = Number(Math.max(0, Math.min(fh, customY)).toFixed(1));
    } else if (clipboardHole.face === targetFace) {
      copy.x = Number(Math.min(fw - 4, clipboardHole.x + 8).toFixed(1));
      copy.y = Number(Math.min(fh - 4, clipboardHole.y + 8).toFixed(1));
    } else {
      copy.x = Number((fw / 2).toFixed(1));
      copy.y = Number((fh / 2).toFixed(1));
    }

    state.holes.push(copy);
    loadHoleIntoForm(copy);
    saveState();
    showToast(`Pasted "${copy.label}" onto ${cap(targetFace)} face.`);
  }

  function duplicateHole(holeId = state.selectedHoleId) {
    const hl = state.holes.find((h) => h.id === holeId);
    if (!hl) return;
    pushHistory();
    const { w: fw, h: fh } = getFaceSize(hl.face);
    const copy = JSON.parse(JSON.stringify(hl));
    copy.id = uid();
    copy.label = hl.label.endsWith(" Copy") ? hl.label : `${hl.label} Copy`.slice(0, 40);
    copy.x = Number(Math.min(fw - 4, hl.x + 10).toFixed(1));
    copy.y = Number(Math.max(4, hl.y - 6).toFixed(1));
    state.holes.push(copy);
    loadHoleIntoForm(copy);
    saveState();
    showToast(`Duplicated "${hl.label}".`);
  }

  function deleteHoleById(holeId = state.selectedHoleId) {
    const hl = state.holes.find((h) => h.id === holeId);
    if (!hl) return;
    pushHistory();
    state.holes = state.holes.filter((h) => h.id !== holeId);
    if (state.editingHoleId === holeId) resetHoleForm();
    if (state.selectedHoleId === holeId) state.selectedHoleId = null;
    syncAll();
    showToast(`Deleted "${hl.label}".`);
  }

  function centerHoleAxis(holeId, axis) {
    const hl = state.holes.find((h) => h.id === holeId);
    if (!hl) return;
    pushHistory();
    const { w: fw, h: fh } = getFaceSize(hl.face);
    if (axis === "x") hl.x = Number((fw / 2).toFixed(1));
    if (axis === "y") hl.y = Number((fh / 2).toFixed(1));
    loadHoleIntoForm(hl);
    saveState();
    showToast(`Centered "${hl.label}" on ${axis.toUpperCase()}.`);
  }

  function addQuickHoleOnFace(faceKey, shape, xMm = null, yMm = null) {
    pushHistory();
    const { w: fw, h: fh } = getFaceSize(faceKey);
    const newHole = {
      id: uid(),
      face: faceKey,
      label: shape === "circle" ? "Circle Cutout" : "Rect Cutout",
      shape,
      x: Number((xMm !== null ? xMm : fw / 2).toFixed(1)),
      y: Number((yMm !== null ? yMm : fh / 2).toFixed(1))
    };
    if (shape === "circle") {
      newHole.d = 10;
    } else {
      newHole.w = 24;
      newHole.h = 14;
    }
    state.holes.push(newHole);
    loadHoleIntoForm(newHole);
    saveState();
    showToast(`Added ${newHole.label} on ${cap(faceKey)} face.`);
  }

  function addPresetOnFace(presetKey, faceKey, xMm = null, yMm = null) {
    const preset = COMPONENT_PRESETS[presetKey];
    if (!preset) return;
    pushHistory();
    const { w: fw, h: fh } = getFaceSize(faceKey);
    const newHole = {
      id: uid(),
      face: faceKey,
      label: preset.label,
      shape: preset.shape,
      x: Number((xMm !== null ? xMm : fw / 2).toFixed(1)),
      y: Number((yMm !== null ? yMm : fh / 2).toFixed(1))
    };
    if (preset.shape === "circle") {
      newHole.d = preset.d;
    } else {
      newHole.w = preset.w;
      newHole.h = preset.h;
    }
    state.holes.push(newHole);
    loadHoleIntoForm(newHole);
    saveState();
    showToast(`Placed ${preset.label} on ${cap(faceKey)} face.`);
  }

  function scaleHoleBy(holeId, factor) {
    const hl = state.holes.find((h) => h.id === holeId);
    if (!hl) return;
    pushHistory();
    if (hl.shape === "circle") {
      hl.d = Math.max(1, Number((hl.d * factor).toFixed(2)));
    } else {
      hl.w = Math.max(1, Number((hl.w * factor).toFixed(2)));
      hl.h = Math.max(1, Number((hl.h * factor).toFixed(2)));
    }
    loadHoleIntoForm(hl);
    saveState();
    showToast(`Resized "${hl.label}" (${factor > 1 ? "+" : ""}${Math.round((factor - 1) * 100)}%).`);
  }

  function scaleBoxBy(factor) {
    pushHistory();
    state.length = Math.max(20, Number((state.length * factor).toFixed(1)));
    state.width = Math.max(20, Number((state.width * factor).toFixed(1)));
    state.height = Math.max(15, Number((state.height * factor).toFixed(1)));
    syncAll();
    showToast(`Resized box (${factor > 1 ? "+" : ""}${Math.round((factor - 1) * 100)}%).`);
  }

  function openResizeDialog(context) {
    resizeModalContext = context;
    if (context.type === "box") {
      el.resizeDialogTitle.textContent = "Resize Box Shell";
      el.resizeBoxFields.hidden = false;
      el.resizeHoleFields.hidden = true;
      el.rzBoxL.value = toDisplay(state.length);
      el.rzBoxW.value = toDisplay(state.width);
      el.rzBoxH.value = toDisplay(state.height);
      el.rzBoxT.value = toDisplay(state.thickness);
    } else {
      const hl = state.holes.find((h) => h.id === context.holeId);
      if (!hl) return;
      loadHoleIntoForm(hl);
      el.resizeDialogTitle.textContent = `Resize ${hl.label}`;
      el.resizeBoxFields.hidden = true;
      el.resizeHoleFields.hidden = false;
      el.rzHoleCircle.hidden = hl.shape !== "circle";
      el.rzHoleRect.hidden = hl.shape === "circle";
      if (hl.shape === "circle") {
        el.rzHoleR.value = toDisplay(hl.d / 2);
        el.rzHoleD.value = toDisplay(hl.d);
      } else {
        el.rzHoleW.value = toDisplay(hl.w);
        el.rzHoleH.value = toDisplay(hl.h);
      }
    }
    el.resizeDialog.showModal();
  }

  // =========================================================================
  // Right-Click Context Menu
  // =========================================================================
  function hideContextMenu() {
    el.contextMenu.hidden = true;
    el.contextMenu.innerHTML = "";
  }

  function openContextMenu(clientX, clientY, context) {
    // context: { type: "hole" | "canvas", holeId?, faceKey?, xMm?, yMm? }
    const items = [];

    if (context.type === "hole") {
      const hl = state.holes.find((h) => h.id === context.holeId);
      if (!hl) return;
      loadHoleIntoForm(hl);

      items.push({ header: `${hl.label} (${cap(hl.face)})` });
      items.push({ label: "Resize Component...", action: () => openResizeDialog({ type: "hole", holeId: hl.id }) });
      items.push({ label: "Scale Component +10%", action: () => scaleHoleBy(hl.id, 1.1) });
      items.push({ label: "Scale Component -10%", action: () => scaleHoleBy(hl.id, 0.9) });
      items.push({ sep: true });
      items.push({ label: "Copy", shortcut: "Ctrl+C", action: () => copySelectedHole() });
      items.push({ label: "Duplicate", shortcut: "Ctrl+D", action: () => duplicateHole(hl.id) });
      items.push({ label: "Rename...", shortcut: "F2", action: () => promptRenameHole(hl.id) });
      items.push({ sep: true });
      items.push({ label: "Center Horizontally (X)", action: () => centerHoleAxis(hl.id, "x") });
      items.push({ label: "Center Vertically (Y)", action: () => centerHoleAxis(hl.id, "y") });
      items.push({ sep: true });
      items.push({ label: "Delete Cutout", shortcut: "Del", danger: true, action: () => deleteHoleById(hl.id) });
    } else {
      const faceKey = context.faceKey || state.activeFace;
      items.push({ header: `${cap(faceKey)} Face & Box` });
      items.push({ label: "Resize Box (L × W × H)...", action: () => openResizeDialog({ type: "box" }) });
      items.push({ label: "Scale Box +10%", action: () => scaleBoxBy(1.1) });
      items.push({ label: "Scale Box -10%", action: () => scaleBoxBy(0.9) });
      items.push({ sep: true });
      items.push({
        label: "Paste Hole",
        shortcut: "Ctrl+V",
        disabled: !clipboardHole,
        action: () => pasteHole(faceKey, context.xMm ?? null, context.yMm ?? null)
      });
      items.push({
        label: "Add Circle Hole Here",
        action: () => addQuickHoleOnFace(faceKey, "circle", context.xMm ?? null, context.yMm ?? null)
      });
      items.push({
        label: "Add Rectangle Hole Here",
        action: () => addQuickHoleOnFace(faceKey, "rect", context.xMm ?? null, context.yMm ?? null)
      });
      items.push({ sep: true });
      items.push({ label: "Undo", shortcut: "Ctrl+Z", disabled: undoStack.length === 0, action: undo });
      items.push({ label: "Redo", shortcut: "Ctrl+Y", disabled: redoStack.length === 0, action: redo });
      if (state.viewMode === "3d") {
        items.push({ sep: true });
        items.push({
          label: "Reset 3D Camera",
          action: () => {
            camera.zoom = 1.0;
            setCameraPreset("iso");
          }
        });
      }
    }

    el.contextMenu.innerHTML = "";
    for (const item of items) {
      if (item.sep) {
        const div = document.createElement("div");
        div.className = "ctx-sep";
        el.contextMenu.appendChild(div);
      } else if (item.header) {
        const hdr = document.createElement("div");
        hdr.className = "ctx-header";
        hdr.textContent = item.header;
        el.contextMenu.appendChild(hdr);
      } else {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ctx-item" + (item.danger ? " ctx-danger" : "");
        btn.role = "menuitem";
        if (item.disabled) btn.disabled = true;
        btn.innerHTML = `<span>${escapeXml(item.label)}</span>${item.shortcut ? `<span class="ctx-shortcut">${item.shortcut}</span>` : ""}`;
        btn.addEventListener("click", () => {
          hideContextMenu();
          item.action();
        });
        el.contextMenu.appendChild(btn);
      }
    }

    el.contextMenu.hidden = false;
    // Clamp position so menu stays fully inside viewport
    const rect = el.contextMenu.getBoundingClientRect();
    const x = Math.min(clientX, window.innerWidth - rect.width - 8);
    const y = Math.min(clientY, window.innerHeight - rect.height - 8);
    el.contextMenu.style.left = `${Math.max(8, x)}px`;
    el.contextMenu.style.top = `${Math.max(8, y)}px`;
  }

  function syncBoxInputs() {
    const u = UNITS[state.unit];
    document.querySelectorAll(".unit-label").forEach((node) => {
      node.textContent = u.label;
    });

    el.inputProjectName.value = state.projectName;

    const { L, W, H, T } = getOuterDims();
    const inner = getInnerDims();
    const shownL = state.dimMode === "outer" ? L : inner.L;
    const shownW = state.dimMode === "outer" ? W : inner.W;
    const shownH = state.dimMode === "outer" ? H : inner.H;

    el.inputLength.step = u.step;
    el.inputWidth.step = u.step;
    el.inputHeight.step = u.step;
    el.inputThickness.step = u.fineStep;

    el.inputLength.value = toDisplay(shownL);
    el.inputWidth.value = toDisplay(shownW);
    el.inputHeight.value = toDisplay(shownH);
    el.inputThickness.value = toDisplay(T);

    // Sliders always operate smoothly in mm behind the scenes
    el.rangeLength.value = Math.min(400, Math.max(20, Math.round(L)));
    el.rangeWidth.value = Math.min(400, Math.max(20, Math.round(W)));
    el.rangeHeight.value = Math.min(300, Math.max(15, Math.round(H)));
    el.rangeThickness.value = Math.min(15, Math.max(1, T));

    el.rangeExplode.value = state.explode;
    el.explodeVal.textContent = `${state.explode}%`;
    el.chkShowLid.checked = state.showLid;
    el.chkShowDims.checked = state.showDims;
    el.chkShowHoleLabels.checked = state.showHoleLabels;

    // Update segmented button active states
    document.querySelectorAll("[data-unit]").forEach((btn) => {
      const active = btn.dataset.unit === state.unit;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-dim-mode]").forEach((btn) => {
      const active = btn.dataset.dimMode === state.dimMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-render-style]").forEach((btn) => {
      const active = btn.dataset.renderStyle === state.renderStyle;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-view-mode]").forEach((btn) => {
      const active = btn.dataset.viewMode === state.viewMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function syncSpecsAndCutList() {
    const { L, W, H, T } = getOuterDims();
    const inner = getInnerDims();

    el.specOuter.textContent = `${fmt(L, false)} × ${fmt(W, false)} × ${fmt(H)}`;
    el.specInner.textContent = `${fmt(inner.L, false)} × ${fmt(inner.W, false)} × ${fmt(inner.H)}`;

    const volCm3 = (inner.L * inner.W * inner.H) / 1000;
    const areaCm2 = (2 * (L * W + L * H + W * H)) / 100;
    el.specVolume.textContent = `${volCm3.toFixed(1)} cm³`;
    el.specArea.textContent = `${areaCm2.toFixed(1)} cm²`;

    // HUD pills
    el.hudOuter.textContent = `${fmt(L, false)} × ${fmt(W, false)} × ${fmt(H)}`;
    el.hudWall.textContent = fmt(T);

    // 6-panel cut list
    const panels = [
      { name: "Front & Back", size: `${fmt(L, false)} × ${fmt(H)}`, qty: 2 },
      { name: "Left & Right", size: `${fmt(W, false)} × ${fmt(H)}`, qty: 2 },
      { name: "Top & Bottom", size: `${fmt(L, false)} × ${fmt(W)}`, qty: 2 }
    ];
    el.panelCutTableBody.innerHTML = panels
      .map((p) => `<tr><td>${p.name}</td><td>${p.size}</td><td>${p.qty}</td></tr>`)
      .join("");
  }

  function syncFaceUI() {
    const face = state.activeFace;
    const { w, h } = getFaceSize(face);

    document.querySelectorAll(".face-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.face === face);
    });

    el.activeFaceLabel.textContent = cap(face);
    el.activeFaceSize.textContent = `${fmt(w, false)} × ${fmt(h)}`;
    el.hudFaceName.textContent = `${cap(face)} (${fmt(w, false)} × ${fmt(h)})`;
  }

  function syncHolesList() {
    el.holesCountBadge.textContent = String(state.holes.length);
    el.btnClearHoles.hidden = state.holes.length === 0;
    el.holesEmptyState.hidden = state.holes.length > 0;

    el.holesList.innerHTML = state.holes
      .map((hl) => {
        const check = validateHole(hl);
        const isSel = hl.id === state.selectedHoleId;
        const sizeStr = hl.shape === "circle"
          ? `Ø ${fmt(hl.d)}`
          : `${fmt(hl.w, false)} × ${fmt(hl.h)} (${hl.shape})`;

        return `
          <li class="item-row ${isSel ? "selected" : ""} ${!check.valid ? "invalid" : ""}" data-hole-id="${hl.id}">
            <div class="item-main">
              <div class="item-title">
                <span class="face-tag">${hl.face}</span>
                <span>${escapeXml(hl.label)}</span>
                ${!check.valid ? `<span class="warn-tag" title="${escapeXml(check.msg)}">Check margin</span>` : ""}
              </div>
              <div class="item-meta">${sizeStr} &bull; X:${fmt(hl.x, false)} Y:${fmt(hl.y, false)}</div>
            </div>
            <div class="item-actions">
              <button type="button" class="icon-btn edit-hole" data-id="${hl.id}" title="Edit hole" aria-label="Edit ${escapeXml(hl.label)}">&#9998;</button>
              <button type="button" class="icon-btn delete delete-hole" data-id="${hl.id}" title="Delete hole" aria-label="Delete ${escapeXml(hl.label)}">&times;</button>
            </div>
          </li>
        `;
      })
      .join("");
  }

  function syncMeasuresList() {
    el.measuresCountBadge.textContent = String(state.measures.length);
    el.btnClearMeasures.hidden = state.measures.length === 0;
    el.measuresEmptyState.hidden = state.measures.length > 0;

    el.measuresList.innerHTML = state.measures
      .map((m) => {
        const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
        const dx = Math.abs(m.x2 - m.x1);
        const dy = Math.abs(m.y2 - m.y1);
        return `
          <li class="item-row" data-measure-id="${m.id}">
            <div class="item-main">
              <div class="item-title">
                <span class="face-tag">${m.face}</span>
                <span>${escapeXml(m.label)}</span>
              </div>
              <div class="item-meta">Dist: <strong>${fmt(dist)}</strong> (&Delta;X:${fmt(dx, false)} &Delta;Y:${fmt(dy, false)})</div>
            </div>
            <div class="item-actions">
              <button type="button" class="icon-btn delete delete-measure" data-id="${m.id}" title="Delete measurement" aria-label="Delete ${escapeXml(m.label)}">&times;</button>
            </div>
          </li>
        `;
      })
      .join("");
  }

  function updateMeasurePreview() {
    const x1 = fromDisplay(el.measureX1.value || 0);
    const y1 = fromDisplay(el.measureY1.value || 0);
    const x2 = fromDisplay(el.measureX2.value || 0);
    const y2 = fromDisplay(el.measureY2.value || 0);
    const d = Math.hypot(x2 - x1, y2 - y1);
    el.measurePreviewDist.textContent = fmt(d);
  }

  function setHoleFormShape(shape) {
    holeFormShape = shape;
    document.querySelectorAll("[data-hole-shape]").forEach((btn) => {
      const active = btn.dataset.holeShape === shape;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    el.holeCircleFields.hidden = shape !== "circle";
    el.holeRectFields.hidden = shape === "circle";
  }

  function resetHoleForm() {
    state.editingHoleId = null;
    el.holeFormTitle.textContent = "Add Custom Hole";
    el.btnSaveHole.textContent = "Add Hole";
    el.btnCancelEditHole.hidden = true;
    el.holeValidationMsg.hidden = true;
    el.holeLabel.value = "";
    const { w, h } = getFaceSize(state.activeFace);
    el.holeX.value = toDisplay(w / 2);
    el.holeY.value = toDisplay(h / 2);
  }

  function loadHoleIntoForm(hole) {
    state.editingHoleId = hole.id;
    state.selectedHoleId = hole.id;
    state.activeFace = hole.face;
    syncFaceUI();

    el.holeFormTitle.textContent = "Edit Cutout";
    el.btnSaveHole.textContent = "Update Hole";
    el.btnCancelEditHole.hidden = false;
    el.holeLabel.value = hole.label;
    setHoleFormShape(hole.shape);

    if (hole.shape === "circle") {
      el.holeDiameter.value = toDisplay(hole.d);
    } else {
      el.holeW.value = toDisplay(hole.w);
      el.holeH.value = toDisplay(hole.h);
    }
    el.holeX.value = toDisplay(hole.x);
    el.holeY.value = toDisplay(hole.y);
    const hw = hole.shape === "circle" ? hole.d / 2 : hole.w / 2;
    const hh = hole.shape === "circle" ? hole.d / 2 : hole.h / 2;
    el.holeLeftStart.value = toDisplay(hole.x - hw);
    el.holeLeftEnd.value = toDisplay(hole.x + hw);
    el.holeBottomStart.value = toDisplay(hole.y - hh);
    el.holeBottomEnd.value = toDisplay(hole.y + hh);

    const check = validateHole(hole);
    el.holeValidationMsg.hidden = check.valid;
    el.holeValidationMsg.textContent = check.msg;
    syncHolesList();
    syncQuickEditBar();
    render3D();
    if (state.viewMode === "2d") render2DBlueprint();
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    el.view3dContainer.hidden = mode !== "3d";
    el.view2dContainer.hidden = mode !== "2d";
    el.cameraBar.hidden = mode !== "3d";
    el.blueprintBar.hidden = mode !== "2d";
    if (mode === "3d") {
      cancelTapMeasure();
      render3D();
    } else {
      render2DBlueprint();
    }
    syncBoxInputs();
  }

  function setCameraPreset(preset) {
    const presets = {
      iso:    { yaw: -0.62, pitch: 0.44 },
      front:  { yaw: 0, pitch: 0 },
      back:   { yaw: Math.PI, pitch: 0 },
      right:  { yaw: Math.PI / 2, pitch: 0 },
      left:   { yaw: -Math.PI / 2, pitch: 0 },
      top:    { yaw: 0, pitch: Math.PI / 2 - 0.002 },
      bottom: { yaw: 0, pitch: -Math.PI / 2 + 0.002 }
    };
    const p = presets[preset];
    if (!p) return;
    camera.yaw = p.yaw;
    camera.pitch = p.pitch;
    camera.panX = 0;
    camera.panY = 0;

    if (["front", "back", "left", "right", "top", "bottom"].includes(preset)) {
      state.activeFace = preset;
      syncFaceUI();
    }

    document.querySelectorAll("[data-cam]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.cam === preset);
    });
    render3D();
  }

  function promptRenameHole(holeId) {
    const hl = state.holes.find((h) => h.id === holeId);
    if (!hl) return;
    const next = window.prompt(`Rename cutout on ${cap(hl.face)} face:`, hl.label);
    if (next !== null && next.trim()) {
      pushHistory();
      hl.label = next.trim().slice(0, 40);
      if (state.editingHoleId === hl.id) {
        el.holeLabel.value = hl.label;
      }
      syncAll();
      showToast(`Renamed cutout to "${hl.label}".`);
    }
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2600);
  }

  // =========================================================================
  // Tap-to-Measure in 2D Blueprint Mode
  // =========================================================================
  function startTapMeasure() {
    tapMeasure.active = true;
    tapMeasure.face = null;
    tapMeasure.p1 = null;
    setViewMode("2d");
    el.hudTapBanner.hidden = false;
    el.hudTapText.textContent = "Tap-to-Measure: click Start point on any 2D face (Esc to cancel)";
    el.svgBlueprint.style.cursor = "crosshair";
  }

  function cancelTapMeasure() {
    tapMeasure.active = false;
    tapMeasure.face = null;
    tapMeasure.p1 = null;
    el.hudTapBanner.hidden = true;
    el.svgBlueprint.style.cursor = "default";
    if (state.viewMode === "2d") render2DBlueprint();
  }

  // =========================================================================
  // Exports (JSON, CSV, 1:1 SVG, PNG 3D Snapshot, Printable Spec Sheet)
  // =========================================================================
  function buildTextSummary() {
    const { L, W, H, T } = getOuterDims();
    const inner = getInnerDims();
    const lines = [
      `PROJECT: ${state.projectName}`,
      `UNITS:   ${state.unit}`,
      `--------------------------------------------------`,
      `OUTER DIMENSIONS: L=${fmt(L)}  W=${fmt(W)}  H=${fmt(H)}`,
      `INNER CAVITY:     L=${fmt(inner.L)}  W=${fmt(inner.W)}  H=${fmt(inner.H)}`,
      `WALL THICKNESS:   ${fmt(T)}`,
      ``,
      `6-PANEL CUT LIST:`,
      `  - Front & Back (x2): ${fmt(L, false)} x ${fmt(H)}`,
      `  - Left & Right (x2): ${fmt(W, false)} x ${fmt(H)}`,
      `  - Top & Bottom (x2): ${fmt(L, false)} x ${fmt(W)}`,
      ``
    ];

    lines.push(`HOLES / CUTOUTS (${state.holes.length}):`);
    if (state.holes.length === 0) {
      lines.push("  (None)");
    } else {
      for (const hl of state.holes) {
        const dim = hl.shape === "circle" ? `Dia ${fmt(hl.d)}` : `${fmt(hl.w, false)} x ${fmt(hl.h)} (${hl.shape})`;
        lines.push(`  - [${hl.face.toUpperCase()}] ${hl.label}: ${dim} @ X=${fmt(hl.x, false)}, Y=${fmt(hl.y, false)}`);
      }
    }

    lines.push(``);
    lines.push(`CUSTOM MEASUREMENTS (${state.measures.length}):`);
    if (state.measures.length === 0) {
      lines.push("  (None)");
    } else {
      for (const m of state.measures) {
        const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
        lines.push(`  - [${m.face.toUpperCase()}] ${m.label}: ${fmt(dist)} (from ${fmt(m.x1, false)},${fmt(m.y1, false)} to ${fmt(m.x2, false)},${fmt(m.y2, false)})`);
      }
    }
    return lines.join("\n");
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function slugName() {
    return (state.projectName || "boxspec")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "boxspec";
  }

  function exportJson() {
    const payload = {
      app: "BoxSpec 3D",
      version: 1,
      exportedAt: new Date().toISOString(),
      projectName: state.projectName,
      unit: state.unit,
      length: state.length,
      width: state.width,
      height: state.height,
      thickness: state.thickness,
      holes: state.holes,
      measures: state.measures
    };
    downloadFile(`${slugName()}.json`, JSON.stringify(payload, null, 2), "application/json");
    showToast("Saved JSON project file.");
  }

  function exportCsv() {
    const { L, W, H, T } = getOuterDims();
    const inner = getInnerDims();
    const u = state.unit;
    const rows = [
      ["Section", "Face / Item", "Label", "Shape / Type", `Dim 1 (${u})`, `Dim 2 (${u})`, `X / X1 (${u})`, `Y / Y1 (${u})`, `Extra (${u})`],
      ["Box Outer", "Shell", state.projectName, "Outer", fmt(L, false), fmt(W, false), fmt(H, false), fmt(T, false), "L, W, H, Wall"],
      ["Box Inner", "Cavity", "Usable Interior", "Inner", fmt(inner.L, false), fmt(inner.W, false), fmt(inner.H, false), "", "Inner L, W, H"],
      ["Panel Cut", "Front & Back", "Qty 2", "Panel", fmt(L, false), fmt(H, false), "", "", ""],
      ["Panel Cut", "Left & Right", "Qty 2", "Panel", fmt(W, false), fmt(H, false), "", "", ""],
      ["Panel Cut", "Top & Bottom", "Qty 2", "Panel", fmt(L, false), fmt(W, false), "", "", ""]
    ];

    for (const hl of state.holes) {
      rows.push([
        "Hole",
        cap(hl.face),
        hl.label,
        hl.shape,
        hl.shape === "circle" ? fmt(hl.d, false) : fmt(hl.w, false),
        hl.shape === "circle" ? "" : fmt(hl.h, false),
        fmt(hl.x, false),
        fmt(hl.y, false),
        ""
      ]);
    }

    for (const m of state.measures) {
      const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
      rows.push([
        "Measurement",
        cap(m.face),
        m.label,
        "Distance",
        fmt(dist, false),
        "",
        fmt(m.x1, false),
        fmt(m.y1, false),
        `to (${fmt(m.x2, false)}, ${fmt(m.y2, false)})`
      ]);
    }

    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");

    downloadFile(`${slugName()}-measurements.csv`, csv, "text/csv;charset=utf-8");
    showToast("Exported CSV cut-list & hole schedule.");
  }

  function exportSvg() {
    const svgText = buildBlueprintSvgMarkup(true);
    downloadFile(`${slugName()}-1to1-blueprint.svg`, svgText, "image/svg+xml;charset=utf-8");
    showToast("Exported 1:1 scale SVG blueprint.");
  }

  function exportSingleFaceSvg(faceKey) {
    const svgText = buildSingleFaceSvgMarkup(faceKey, true);
    downloadFile(`${slugName()}-${faceKey}-1to1.svg`, svgText, "image/svg+xml;charset=utf-8");
    showToast(`Exported ${cap(faceKey)} face (1:1 SVG).`);
  }

  function exportAll6FacesSvg() {
    const faceOrder = ["front", "back", "left", "right", "top", "bottom"];
    faceOrder.forEach((faceKey, idx) => {
      setTimeout(() => {
        const svgText = buildSingleFaceSvgMarkup(faceKey, true);
        downloadFile(`${slugName()}-${faceKey}-1to1.svg`, svgText, "image/svg+xml;charset=utf-8");
      }, idx * 180);
    });
    showToast("Downloading all 6 face SVGs separately...");
  }

  function exportPrint6Faces() {
    const faceOrder = ["front", "back", "left", "right", "top", "bottom"];
    const { T } = getOuterDims();

    const pagesHtml = faceOrder.map((faceKey, idx) => {
      const { w, h } = getFaceSize(faceKey);
      const faceHoles = state.holes.filter((hl) => hl.face === faceKey);
      const faceMeasures = state.measures.filter((m) => m.face === faceKey);

      const holeRows = faceHoles.length === 0
        ? `<tr><td colspan="4">No cutouts on this face.</td></tr>`
        : faceHoles.map((hl) => {
            const sz = hl.shape === "circle" ? `Ø ${fmt(hl.d)}` : `${fmt(hl.w, false)} × ${fmt(hl.h)}`;
            return `<tr><td>${escapeXml(hl.label)}</td><td>${cap(hl.shape)}</td><td>${sz}</td><td>X: ${fmt(hl.x, false)}, Y: ${fmt(hl.y, false)}</td></tr>`;
          }).join("");

      const measureRows = faceMeasures.length === 0
        ? ""
        : `
          <h2>Custom Measurements — ${cap(faceKey)}</h2>
          <table class="print-table">
            <thead><tr><th>Label</th><th>Distance</th><th>Coordinates</th></tr></thead>
            <tbody>
              ${faceMeasures.map((m) => {
                const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
                return `<tr><td>${escapeXml(m.label)}</td><td><strong>${fmt(dist)}</strong></td><td>(${fmt(m.x1, false)}, ${fmt(m.y1, false)}) &rarr; (${fmt(m.x2, false)}, ${fmt(m.y2, false)})</td></tr>`;
              }).join("")}
            </tbody>
          </table>
        `;

      return `
        <article class="print-face-page">
          <div class="print-header">
            <h1>${escapeXml(state.projectName)} — ${cap(faceKey)} Face (${idx + 1}/6)</h1>
            <div class="print-meta">Size: ${fmt(w, false)} × ${fmt(h)} &bull; Wall: ${fmt(T)} &bull; Scale 1:1</div>
          </div>
          <div class="print-face-svg-wrap">
            ${buildSingleFaceSvgMarkup(faceKey, false)}
          </div>
          <h2>Cutouts on ${cap(faceKey)} Face (${faceHoles.length})</h2>
          <table class="print-table">
            <thead><tr><th>Label</th><th>Shape</th><th>Size</th><th>Center (from Bottom-Left)</th></tr></thead>
            <tbody>${holeRows}</tbody>
          </table>
          ${measureRows}
        </article>
      `;
    }).join("");

    el.printSheet.innerHTML = pagesHtml;
    el.exportDialog.close();
    setTimeout(() => window.print(), 140);
  }

  function exportPng() {
    // Ensure 3D canvas is rendered cleanly even if user is in 2D mode
    const prevMode = state.viewMode;
    if (prevMode !== "3d") {
      el.view3dContainer.hidden = false;
      render3D();
    }

    // Create composite PNG with white background & title strip
    const src = el.canvas;
    const out = document.createElement("canvas");
    out.width = src.width;
    out.height = src.height;
    const octx = out.getContext("2d");
    octx.fillStyle = "#f4f2ec";
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(src, 0, 0);

    const dpr = window.devicePixelRatio || 1;
    octx.scale(dpr, dpr);
    octx.fillStyle = "#1f1d1a";
    octx.font = "700 14px 'Segoe UI', sans-serif";
    octx.fillText(state.projectName, 16, 26);
    octx.font = "600 12px 'Consolas', monospace";
    octx.fillStyle = "#59544b";
    octx.fillText(`Outer: ${fmt(state.length, false)} × ${fmt(state.width, false)} × ${fmt(state.height)} | Wall: ${fmt(state.thickness)}`, 16, 44);

    if (prevMode !== "3d") {
      el.view3dContainer.hidden = true;
    }

    const a = document.createElement("a");
    a.href = out.toDataURL("image/png");
    a.download = `${slugName()}-3d-view.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast("Downloaded 3D illustration PNG.");
  }

  function exportPrintSpecSheet() {
    const prevMode = state.viewMode;
    if (prevMode !== "3d") {
      el.view3dContainer.hidden = false;
      render3D();
    }
    const imgData = el.canvas.toDataURL("image/png");
    if (prevMode !== "3d") {
      el.view3dContainer.hidden = true;
    }

    const { L, W, H, T } = getOuterDims();
    const inner = getInnerDims();
    const bp = buildBlueprintSvgMarkup(false);

    const holeRows = state.holes.length === 0
      ? `<tr><td colspan="5">No holes added.</td></tr>`
      : state.holes.map((hl) => {
          const sz = hl.shape === "circle" ? `Ø ${fmt(hl.d)}` : `${fmt(hl.w, false)} × ${fmt(hl.h)}`;
          return `<tr><td>${cap(hl.face)}</td><td>${escapeXml(hl.label)}</td><td>${cap(hl.shape)}</td><td>${sz}</td><td>X: ${fmt(hl.x, false)}, Y: ${fmt(hl.y, false)}</td></tr>`;
        }).join("");

    const measureRows = state.measures.length === 0
      ? `<tr><td colspan="4">No custom measurements added.</td></tr>`
      : state.measures.map((m) => {
          const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
          return `<tr><td>${cap(m.face)}</td><td>${escapeXml(m.label)}</td><td><strong>${fmt(dist)}</strong></td><td>(${fmt(m.x1, false)}, ${fmt(m.y1, false)}) &rarr; (${fmt(m.x2, false)}, ${fmt(m.y2, false)})</td></tr>`;
        }).join("");

    el.printSheet.innerHTML = `
      <div class="print-header">
        <h1>${escapeXml(state.projectName)}</h1>
        <div class="print-meta">BoxSpec 3D Enclosure Spec Sheet &bull; Unit: ${state.unit}</div>
      </div>

      <div class="print-visuals">
        <figure>
          <img src="${imgData}" alt="3D Box Illustration">
          <figcaption>3D Illustration — Outer ${fmt(L, false)} × ${fmt(W, false)} × ${fmt(H)} (Wall ${fmt(T)})</figcaption>
        </figure>
        <figure>
          <svg viewBox="${bp.viewBox}">${bp.inner}</svg>
          <figcaption>2D Unfolded 6-Face Net Blueprint</figcaption>
        </figure>
      </div>

      <h2>Box Dimensions &amp; 6-Panel Cut List</h2>
      <table class="print-table">
        <thead>
          <tr><th>Component</th><th>Dimensions</th><th>Quantity / Notes</th></tr>
        </thead>
        <tbody>
          <tr><td>Outer Shell (L × W × H)</td><td>${fmt(L, false)} × ${fmt(W, false)} × ${fmt(H)}</td><td>Wall thickness: ${fmt(T)}</td></tr>
          <tr><td>Inner Usable Cavity</td><td>${fmt(inner.L, false)} × ${fmt(inner.W, false)} × ${fmt(inner.H)}</td><td>Volume: ${((inner.L * inner.W * inner.H) / 1000).toFixed(1)} cm³</td></tr>
          <tr><td>Front &amp; Back Panels</td><td>${fmt(L, false)} × ${fmt(H)}</td><td>Qty: 2</td></tr>
          <tr><td>Left &amp; Right Panels</td><td>${fmt(W, false)} × ${fmt(H)}</td><td>Qty: 2</td></tr>
          <tr><td>Top &amp; Bottom Panels</td><td>${fmt(L, false)} × ${fmt(W)}</td><td>Qty: 2</td></tr>
        </tbody>
      </table>

      <h2>Holes &amp; Cutouts Schedule</h2>
      <table class="print-table">
        <thead>
          <tr><th>Face</th><th>Label</th><th>Shape</th><th>Size</th><th>Center Position (from Bottom-Left)</th></tr>
        </thead>
        <tbody>${holeRows}</tbody>
      </table>

      <h2>Custom Measurements</h2>
      <table class="print-table">
        <thead>
          <tr><th>Face</th><th>Label</th><th>Distance</th><th>Coordinates</th></tr>
        </thead>
        <tbody>${measureRows}</tbody>
      </table>
    `;

    el.exportDialog.close();
    setTimeout(() => window.print(), 120);
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================
  function bindEvents() {
    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        document.querySelectorAll(".tab-btn").forEach((b) => {
          const active = b.dataset.tab === target;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll(".inspector-panel").forEach((panel) => {
          panel.classList.toggle("active", panel.id === `panel-${target}`);
        });
      });
    });

    // View mode toggle (3D / 2D)
    document.querySelectorAll("[data-view-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setViewMode(btn.dataset.viewMode));
    });

    // Unit toggle (mm / cm / in)
    document.querySelectorAll("[data-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.unit = btn.dataset.unit;
        if (state.editingHoleId) {
          const hl = state.holes.find((h) => h.id === state.editingHoleId);
          if (hl) loadHoleIntoForm(hl);
        } else {
          resetHoleForm();
        }
        syncAll();
      });
    });

    // Outer vs Inner dimension reference toggle
    document.querySelectorAll("[data-dim-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.dimMode = btn.dataset.dimMode;
        syncAll();
      });
    });

    // Render style (Solid / X-Ray / Wire)
    document.querySelectorAll("[data-render-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.renderStyle = btn.dataset.renderStyle;
        syncAll();
      });
    });

    // Project Name
    el.inputProjectName.addEventListener("input", () => {
      state.projectName = el.inputProjectName.value;
      saveState();
      if (state.viewMode === "2d") render2DBlueprint();
    });

    // Numeric dimension inputs
    function bindDimInput(numEl, rangeEl, prop, minMm) {
      numEl.addEventListener("focus", () => pushHistory());
      rangeEl.addEventListener("pointerdown", () => pushHistory());

      numEl.addEventListener("input", () => {
        const valMm = fromDisplay(numEl.value);
        if (!Number.isFinite(valMm) || valMm < 1) return;
        const T = getOuterDims().T;
        const outerVal = (prop !== "thickness" && state.dimMode === "inner") ? valMm + 2 * T : valMm;
        state[prop] = Math.max(minMm, outerVal);
        syncSpecsAndCutList();
        syncFaceUI();
        syncHolesList();
        render3D();
        if (state.viewMode === "2d") render2DBlueprint();
        rangeEl.value = state[prop];
        saveState();
      });

      rangeEl.addEventListener("input", () => {
        state[prop] = Number(rangeEl.value);
        syncAll();
      });
    }

    bindDimInput(el.inputLength, el.rangeLength, "length", 20);
    bindDimInput(el.inputWidth, el.rangeWidth, "width", 20);
    bindDimInput(el.inputHeight, el.rangeHeight, "height", 15);
    bindDimInput(el.inputThickness, el.rangeThickness, "thickness", 0.5);

    el.rangeExplode.addEventListener("input", () => {
      state.explode = Number(el.rangeExplode.value);
      el.explodeVal.textContent = `${state.explode}%`;
      render3D();
    });

    el.chkShowLid.addEventListener("change", () => {
      state.showLid = el.chkShowLid.checked;
      syncAll();
    });

    el.chkShowDims.addEventListener("change", () => {
      state.showDims = el.chkShowDims.checked;
      syncAll();
    });

    el.chkShowHoleLabels.addEventListener("change", () => {
      state.showHoleLabels = el.chkShowHoleLabels.checked;
      syncAll();
    });

    // Swap Width (Left-Right) and Length (Front-Back)
    document.getElementById("btnSwapWL").addEventListener("click", () => {
      pushHistory();
      const tmp = state.length;
      state.length = state.width;
      state.width = tmp;
      syncAll();
      showToast(`Swapped Width (${fmt(state.length)}) and Length (${fmt(state.width)}).`);
    });

    // Position Mode toggle (Ruler from Edges vs Center X/Y)
    document.querySelectorAll("[data-pos-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.posMode = btn.dataset.posMode;
        syncPosModeUI();
      });
    });

    // Reset empty box & Load IT 10 Preset
    document.getElementById("btnResetBox").addEventListener("click", () => {
      pushHistory();
      state = createDefaultState();
      resetHoleForm();
      setCameraPreset("iso");
      syncAll();
      showToast("Reset to empty box.");
    });

    document.getElementById("btnLoadPreset").addEventListener("click", () => {
      pushHistory();
      state = createIT10PresetState();
      resetHoleForm();
      setCameraPreset("iso");
      syncAll();
      showToast("Loaded UM IT 10 Noise Monitor shell preset.");
    });

    // Undo / Redo toolbar buttons
    el.btnUndo.addEventListener("click", undo);
    el.btnRedo.addEventListener("click", redo);

    // Face selector
    document.querySelectorAll(".face-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeFace = btn.dataset.face;
        el.measureFace.value = state.activeFace;
        if (!state.editingHoleId) {
          const { w, h } = getFaceSize(state.activeFace);
          el.holeX.value = toDisplay(w / 2);
          el.holeY.value = toDisplay(h / 2);
        }
        syncFaceUI();
        render3D();
        if (state.viewMode === "2d") render2DBlueprint();
      });
    });

    // IT 10 Component & Shape Palette (click to center OR drag directly onto 3D box / 2D blueprint)
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        addPresetOnFace(btn.dataset.preset, state.activeFace);
      });

      btn.addEventListener("dragstart", (e) => {
        draggingPresetKey = btn.dataset.preset;
        btn.classList.add("dragging");
        if (e.dataTransfer) {
          e.dataTransfer.setData("text/plain", btn.dataset.preset);
          e.dataTransfer.effectAllowed = "copy";
        }
      });

      btn.addEventListener("dragend", () => {
        draggingPresetKey = null;
        btn.classList.remove("dragging");
        el.stage.classList.remove("drop-active");
      });
    });

    // Drop target on Stage (works for both 3D View and 2D Blueprint)
    el.stage.addEventListener("dragover", (e) => {
      if (!draggingPresetKey && !(e.dataTransfer && e.dataTransfer.types.includes("text/plain"))) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      el.stage.classList.add("drop-active");
    });

    el.stage.addEventListener("dragleave", (e) => {
      if (!el.stage.contains(e.relatedTarget)) {
        el.stage.classList.remove("drop-active");
      }
    });

    el.stage.addEventListener("drop", (e) => {
      e.preventDefault();
      el.stage.classList.remove("drop-active");
      const presetKey = draggingPresetKey || (e.dataTransfer && e.dataTransfer.getData("text/plain"));
      draggingPresetKey = null;
      if (!presetKey || !COMPONENT_PRESETS[presetKey]) return;

      if (state.viewMode === "3d") {
        const rect = el.canvas.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const hit = hitTestFace3D(cx, cy);
        if (hit) {
          addPresetOnFace(presetKey, hit.faceKey, hit.x, hit.y);
        } else {
          addPresetOnFace(presetKey, state.activeFace);
        }
      } else {
        const faceGroup = e.target.closest && e.target.closest(".bp-face");
        if (faceGroup) {
          const pt = el.svgBlueprint.createSVGPoint();
          pt.x = e.clientX;
          pt.y = e.clientY;
          const svgPt = pt.matrixTransform(el.svgBlueprint.getScreenCTM().inverse());
          const px = Number(faceGroup.dataset.px);
          const py = Number(faceGroup.dataset.py);
          const pw = Number(faceGroup.dataset.pw);
          const ph = Number(faceGroup.dataset.ph);
          const snap = (val) => Math.round(val * 2) / 2;
          const localX = Math.max(0, Math.min(pw, snap(svgPt.x - px)));
          const localY = Math.max(0, Math.min(ph, snap(ph - (svgPt.y - py))));
          addPresetOnFace(presetKey, faceGroup.dataset.face, localX, localY);
        } else {
          addPresetOnFace(presetKey, state.activeFace);
        }
      }
    });

    // Resize Dialog wiring
    document.getElementById("btnCloseResize").addEventListener("click", () => el.resizeDialog.close());
    document.getElementById("btnCancelResize").addEventListener("click", () => el.resizeDialog.close());
    el.resizeDialog.addEventListener("click", (e) => {
      if (e.target === el.resizeDialog) el.resizeDialog.close();
    });

    el.rzHoleR.addEventListener("input", () => {
      const r = Number(el.rzHoleR.value);
      if (Number.isFinite(r) && r > 0) el.rzHoleD.value = Number((r * 2).toFixed(2));
    });
    el.rzHoleD.addEventListener("input", () => {
      const d = Number(el.rzHoleD.value);
      if (Number.isFinite(d) && d > 0) el.rzHoleR.value = Number((d / 2).toFixed(2));
    });

    document.querySelectorAll("[data-rz-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const factor = Number(btn.dataset.rzScale);
        if (!resizeModalContext) return;
        if (resizeModalContext.type === "box") {
          el.rzBoxL.value = Number((Number(el.rzBoxL.value) * factor).toFixed(2));
          el.rzBoxW.value = Number((Number(el.rzBoxW.value) * factor).toFixed(2));
          el.rzBoxH.value = Number((Number(el.rzBoxH.value) * factor).toFixed(2));
        } else if (!el.rzHoleCircle.hidden) {
          const nextD = Number((Number(el.rzHoleD.value) * factor).toFixed(2));
          el.rzHoleD.value = nextD;
          el.rzHoleR.value = Number((nextD / 2).toFixed(2));
        } else {
          el.rzHoleW.value = Number((Number(el.rzHoleW.value) * factor).toFixed(2));
          el.rzHoleH.value = Number((Number(el.rzHoleH.value) * factor).toFixed(2));
        }
      });
    });

    el.resizeForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!resizeModalContext) return;
      pushHistory();
      if (resizeModalContext.type === "box") {
        state.length = Math.max(20, Number(fromDisplay(el.rzBoxL.value || 100).toFixed(2)));
        state.width = Math.max(20, Number(fromDisplay(el.rzBoxW.value || 100).toFixed(2)));
        state.height = Math.max(15, Number(fromDisplay(el.rzBoxH.value || 50).toFixed(2)));
        state.thickness = Math.max(0.5, Number(fromDisplay(el.rzBoxT.value || 3).toFixed(2)));
        syncAll();
        showToast("Resized box shell.");
      } else {
        const hl = state.holes.find((h) => h.id === resizeModalContext.holeId);
        if (hl) {
          if (hl.shape === "circle") {
            hl.d = Math.max(0.5, Number(fromDisplay(el.rzHoleD.value || 10).toFixed(2)));
          } else {
            hl.w = Math.max(0.5, Number(fromDisplay(el.rzHoleW.value || 10).toFixed(2)));
            hl.h = Math.max(0.5, Number(fromDisplay(el.rzHoleH.value || 10).toFixed(2)));
          }
          loadHoleIntoForm(hl);
          saveState();
          showToast(`Resized "${hl.label}".`);
        }
      }
      el.resizeDialog.close();
    });

    // Hole shape toggle
    document.querySelectorAll("[data-hole-shape]").forEach((btn) => {
      btn.addEventListener("click", () => setHoleFormShape(btn.dataset.holeShape));
    });

    // Center X / Center Y buttons
    document.getElementById("btnCenterX").addEventListener("click", () => {
      const { w } = getFaceSize(state.activeFace);
      el.holeX.value = toDisplay(w / 2);
    });
    document.getElementById("btnCenterY").addEventListener("click", () => {
      const { h } = getFaceSize(state.activeFace);
      el.holeY.value = toDisplay(h / 2);
    });

    el.btnCancelEditHole.addEventListener("click", () => {
      deselectHole();
    });

    // Add / Update Hole Form submit
    el.holeForm.addEventListener("submit", (e) => {
      e.preventDefault();
      pushHistory();
      const label = el.holeLabel.value.trim() || "Cutout";
      let x = fromDisplay(el.holeX.value || 0);
      let y = fromDisplay(el.holeY.value || 0);
      let dVal = Math.max(0.5, Number(fromDisplay(el.holeDiameter.value || 5).toFixed(2)));
      let wVal = Math.max(0.5, Number(fromDisplay(el.holeW.value || 10).toFixed(2)));
      let hVal = Math.max(0.5, Number(fromDisplay(el.holeH.value || 10).toFixed(2)));

      if (state.posMode === "ruler") {
        const l1 = fromDisplay(el.holeLeftStart.value || 0);
        const l2 = fromDisplay(el.holeLeftEnd.value || 0);
        const b1 = fromDisplay(el.holeBottomStart.value || 0);
        const b2 = fromDisplay(el.holeBottomEnd.value || 0);
        if (l2 > l1) {
          x = (l1 + l2) / 2;
          wVal = Math.max(0.5, Number((l2 - l1).toFixed(2)));
          if (holeFormShape === "circle") dVal = wVal;
        }
        if (b2 > b1) {
          y = (b1 + b2) / 2;
          hVal = Math.max(0.5, Number((b2 - b1).toFixed(2)));
        }
      }

      const holeObj = {
        id: state.editingHoleId || uid(),
        face: state.activeFace,
        label,
        shape: holeFormShape,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2))
      };

      if (holeFormShape === "circle") {
        holeObj.d = dVal;
      } else {
        holeObj.w = wVal;
        holeObj.h = hVal;
      }

      const check = validateHole(holeObj);
      el.holeValidationMsg.hidden = check.valid;
      el.holeValidationMsg.textContent = check.msg;

      if (state.editingHoleId) {
        const idx = state.holes.findIndex((h) => h.id === state.editingHoleId);
        if (idx >= 0) state.holes[idx] = holeObj;
        showToast(`Updated "${label}".`);
      } else {
        state.holes.push(holeObj);
        showToast(`Added "${label}" on ${cap(state.activeFace)} face.`);
      }

      state.selectedHoleId = holeObj.id;
      resetHoleForm();
      syncAll();
    });

    // Holes list click delegation
    el.holesList.addEventListener("click", (e) => {
      const delBtn = e.target.closest(".delete-hole");
      if (delBtn) {
        deleteHoleById(delBtn.dataset.id);
        return;
      }

      const editBtn = e.target.closest(".edit-hole");
      const row = e.target.closest("[data-hole-id]");
      const id = editBtn ? editBtn.dataset.id : (row ? row.dataset.holeId : null);
      if (id) {
        const hl = state.holes.find((h) => h.id === id);
        if (hl) loadHoleIntoForm(hl);
      }
    });

    el.btnClearHoles.addEventListener("click", () => {
      pushHistory();
      state.holes = [];
      state.selectedHoleId = null;
      resetHoleForm();
      syncAll();
      showToast("Cleared all holes.");
    });

    // Floating Quick-Edit Bar live bindings
    [el.qeLabel, el.qeRadius, el.qeDiameter, el.qeW, el.qeH, el.qeX, el.qeY, el.qeLeftStart, el.qeLeftEnd, el.qeBotStart, el.qeBotEnd].forEach((inp) => {
      inp.addEventListener("focus", () => pushHistory());
    });

    function applyQuickEditRulerHorizontal() {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl) return;
      const l1 = fromDisplay(el.qeLeftStart.value);
      const l2 = fromDisplay(el.qeLeftEnd.value);
      if (!Number.isFinite(l1) || !Number.isFinite(l2) || l2 <= l1) return;
      const span = Math.max(0.5, Number((l2 - l1).toFixed(2)));
      hl.x = Number(((l1 + l2) / 2).toFixed(2));
      if (hl.shape === "circle") {
        hl.d = span;
        el.qeRadius.value = toDisplay(hl.d / 2);
        el.qeDiameter.value = toDisplay(hl.d);
        el.qeBotStart.value = toDisplay(hl.y - hl.d / 2);
        el.qeBotEnd.value = toDisplay(hl.y + hl.d / 2);
      } else {
        hl.w = span;
        el.qeW.value = toDisplay(hl.w);
      }
      el.qeX.value = toDisplay(hl.x);
      if (state.editingHoleId === hl.id) {
        el.holeX.value = toDisplay(hl.x);
        if (hl.shape === "circle") el.holeDiameter.value = toDisplay(hl.d);
        else el.holeW.value = toDisplay(hl.w);
      }
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    }

    function applyQuickEditRulerVertical() {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl) return;
      const b1 = fromDisplay(el.qeBotStart.value);
      const b2 = fromDisplay(el.qeBotEnd.value);
      if (!Number.isFinite(b1) || !Number.isFinite(b2) || b2 <= b1) return;
      const span = Math.max(0.5, Number((b2 - b1).toFixed(2)));
      hl.y = Number(((b1 + b2) / 2).toFixed(2));
      if (hl.shape === "circle") {
        hl.d = span;
        el.qeRadius.value = toDisplay(hl.d / 2);
        el.qeDiameter.value = toDisplay(hl.d);
        el.qeLeftStart.value = toDisplay(hl.x - hl.d / 2);
        el.qeLeftEnd.value = toDisplay(hl.x + hl.d / 2);
      } else {
        hl.h = span;
        el.qeH.value = toDisplay(hl.h);
      }
      el.qeY.value = toDisplay(hl.y);
      if (state.editingHoleId === hl.id) {
        el.holeY.value = toDisplay(hl.y);
        if (hl.shape === "circle") el.holeDiameter.value = toDisplay(hl.d);
        else el.holeH.value = toDisplay(hl.h);
      }
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    }

    el.qeLeftStart.addEventListener("input", applyQuickEditRulerHorizontal);
    el.qeLeftEnd.addEventListener("input", applyQuickEditRulerHorizontal);
    el.qeBotStart.addEventListener("input", applyQuickEditRulerVertical);
    el.qeBotEnd.addEventListener("input", applyQuickEditRulerVertical);

    el.qeLabel.addEventListener("input", () => {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl) return;
      hl.label = el.qeLabel.value || "Cutout";
      if (state.editingHoleId === hl.id) el.holeLabel.value = hl.label;
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    });

    el.qeShape.addEventListener("change", () => {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl) return;
      pushHistory();
      const nextShape = el.qeShape.value;
      if (nextShape === "circle" && hl.shape !== "circle") {
        hl.d = Number(Math.max(hl.w || 10, hl.h || 10).toFixed(2));
        delete hl.w;
        delete hl.h;
      } else if (nextShape !== "circle" && hl.shape === "circle") {
        const sz = hl.d || 10;
        hl.w = sz;
        hl.h = nextShape === "slot" ? Number((sz * 0.6).toFixed(2)) : sz;
        delete hl.d;
      }
      hl.shape = nextShape;
      loadHoleIntoForm(hl);
      saveState();
    });

    el.qeRadius.addEventListener("input", () => {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl || hl.shape !== "circle") return;
      const rMm = fromDisplay(el.qeRadius.value);
      if (!Number.isFinite(rMm) || rMm <= 0) return;
      hl.d = Math.max(0.5, Number((rMm * 2).toFixed(2)));
      el.qeDiameter.value = toDisplay(hl.d);
      if (state.editingHoleId === hl.id) el.holeDiameter.value = toDisplay(hl.d);
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    });

    el.qeDiameter.addEventListener("input", () => {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl || hl.shape !== "circle") return;
      const dMm = fromDisplay(el.qeDiameter.value);
      if (!Number.isFinite(dMm) || dMm <= 0) return;
      hl.d = Math.max(0.5, Number(dMm.toFixed(2)));
      el.qeRadius.value = toDisplay(hl.d / 2);
      if (state.editingHoleId === hl.id) el.holeDiameter.value = toDisplay(hl.d);
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    });

    el.qeW.addEventListener("input", () => {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl || hl.shape === "circle") return;
      const wMm = fromDisplay(el.qeW.value);
      if (!Number.isFinite(wMm) || wMm <= 0) return;
      hl.w = Math.max(0.5, Number(wMm.toFixed(2)));
      if (state.editingHoleId === hl.id) el.holeW.value = toDisplay(hl.w);
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    });

    el.qeH.addEventListener("input", () => {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl || hl.shape === "circle") return;
      const hMm = fromDisplay(el.qeH.value);
      if (!Number.isFinite(hMm) || hMm <= 0) return;
      hl.h = Math.max(0.5, Number(hMm.toFixed(2)));
      if (state.editingHoleId === hl.id) el.holeH.value = toDisplay(hl.h);
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    });

    el.qeX.addEventListener("input", () => {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl) return;
      const xMm = fromDisplay(el.qeX.value);
      if (!Number.isFinite(xMm)) return;
      hl.x = Number(xMm.toFixed(2));
      if (state.editingHoleId === hl.id) el.holeX.value = toDisplay(hl.x);
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    });

    el.qeY.addEventListener("input", () => {
      const hl = state.holes.find((h) => h.id === state.selectedHoleId);
      if (!hl) return;
      const yMm = fromDisplay(el.qeY.value);
      if (!Number.isFinite(yMm)) return;
      hl.y = Number(yMm.toFixed(2));
      if (state.editingHoleId === hl.id) el.holeY.value = toDisplay(hl.y);
      syncHolesList();
      render3D();
      if (state.viewMode === "2d") render2DBlueprint();
      saveState();
    });

    el.qeDuplicate.addEventListener("click", () => duplicateHole(state.selectedHoleId));
    el.qeDelete.addEventListener("click", () => deleteHoleById(state.selectedHoleId));
    el.qeClose.addEventListener("click", deselectHole);

    // Custom Measurements form
    [el.measureX1, el.measureY1, el.measureX2, el.measureY2].forEach((inp) => {
      inp.addEventListener("input", updateMeasurePreview);
    });

    el.measureForm.addEventListener("submit", (e) => {
      e.preventDefault();
      pushHistory();
      const label = el.measureLabel.value.trim() || "Custom Measurement";
      const m = {
        id: uid(),
        face: el.measureFace.value,
        label,
        x1: Number(fromDisplay(el.measureX1.value || 0).toFixed(2)),
        y1: Number(fromDisplay(el.measureY1.value || 0).toFixed(2)),
        x2: Number(fromDisplay(el.measureX2.value || 0).toFixed(2)),
        y2: Number(fromDisplay(el.measureY2.value || 0).toFixed(2))
      };
      state.measures.push(m);
      el.measureLabel.value = "";
      syncAll();
      showToast(`Added measurement "${label}".`);
    });

    el.measuresList.addEventListener("click", (e) => {
      const delBtn = e.target.closest(".delete-measure");
      if (delBtn) {
        pushHistory();
        state.measures = state.measures.filter((m) => m.id !== delBtn.dataset.id);
        syncAll();
      }
    });

    el.btnClearMeasures.addEventListener("click", () => {
      pushHistory();
      state.measures = [];
      syncAll();
      showToast("Cleared all custom measurements.");
    });

    // Tap-to-Measure triggers
    document.getElementById("btnTapMeasureMode").addEventListener("click", startTapMeasure);
    document.getElementById("btnToggleTapFrom2d").addEventListener("click", () => {
      if (tapMeasure.active) cancelTapMeasure();
      else startTapMeasure();
    });
    el.btnCancelTap.addEventListener("click", cancelTapMeasure);

    // 2D Blueprint SVG pointer dragging & resizing for holes + double-click rename + right-click menu
    el.svgBlueprint.addEventListener("pointerdown", (e) => {
      hideContextMenu();
      if (tapMeasure.active || e.button !== 0) return;

      // Check resize handle first
      const resizeHandle = e.target.closest(".bp-resize-handle");
      if (resizeHandle) {
        const faceGroup = resizeHandle.closest(".bp-face");
        const holeId = resizeHandle.dataset.holeId;
        const hl = state.holes.find((h) => h.id === holeId);
        if (!hl || !faceGroup) return;

        e.preventDefault();
        dragHole.active = true;
        dragHole.mode = "resize2d";
        dragHole.holeId = holeId;
        dragHole.faceKey = hl.face;
        dragHole.handle = resizeHandle.dataset.handle;
        dragHole.beforeSnap = captureSnapshot();
        dragHole.moved = false;
        dragHole.px = Number(faceGroup.dataset.px);
        dragHole.py = Number(faceGroup.dataset.py);
        dragHole.pw = Number(faceGroup.dataset.pw);
        dragHole.ph = Number(faceGroup.dataset.ph);
        return;
      }

      const holeGroup = e.target.closest(".bp-hole");
      if (!holeGroup) return;
      const faceGroup = holeGroup.closest(".bp-face");
      if (!faceGroup) return;

      const holeId = holeGroup.dataset.holeId;
      const hl = state.holes.find((h) => h.id === holeId);
      if (!hl) return;

      e.preventDefault();
      loadHoleIntoForm(hl);
      dragHole.active = true;
      dragHole.mode = "2d";
      dragHole.holeId = holeId;
      dragHole.faceKey = hl.face;
      dragHole.beforeSnap = captureSnapshot();
      dragHole.moved = false;
      dragHole.px = Number(faceGroup.dataset.px);
      dragHole.py = Number(faceGroup.dataset.py);
      dragHole.pw = Number(faceGroup.dataset.pw);
      dragHole.ph = Number(faceGroup.dataset.ph);
    });

    el.svgBlueprint.addEventListener("dblclick", (e) => {
      if (tapMeasure.active) return;
      const holeGroup = e.target.closest(".bp-hole");
      if (!holeGroup) return;
      promptRenameHole(holeGroup.dataset.holeId);
    });

    el.svgBlueprint.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const holeGroup = e.target.closest(".bp-hole");
      if (holeGroup) {
        openContextMenu(e.clientX, e.clientY, { type: "hole", holeId: holeGroup.dataset.holeId });
        return;
      }
      const faceGroup = e.target.closest(".bp-face");
      if (faceGroup) {
        const pt = el.svgBlueprint.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        const svgPt = pt.matrixTransform(el.svgBlueprint.getScreenCTM().inverse());
        const px = Number(faceGroup.dataset.px);
        const py = Number(faceGroup.dataset.py);
        const pw = Number(faceGroup.dataset.pw);
        const ph = Number(faceGroup.dataset.ph);
        const localX = Math.max(0, Math.min(pw, Number((svgPt.x - px).toFixed(1))));
        const localY = Math.max(0, Math.min(ph, Number((ph - (svgPt.y - py)).toFixed(1))));
        openContextMenu(e.clientX, e.clientY, {
          type: "canvas",
          faceKey: faceGroup.dataset.face,
          xMm: localX,
          yMm: localY
        });
      } else {
        openContextMenu(e.clientX, e.clientY, { type: "canvas", faceKey: state.activeFace });
      }
    });

    window.addEventListener("pointermove", (e) => {
      if (!dragHole.active || (dragHole.mode !== "2d" && dragHole.mode !== "resize2d")) return;
      const hl = state.holes.find((h) => h.id === dragHole.holeId);
      if (!hl) return;

      const pt = el.svgBlueprint.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const svgPt = pt.matrixTransform(el.svgBlueprint.getScreenCTM().inverse());
      const snap = (v) => Math.round(v * 2) / 2; // 0.5 mm precision snap
      const localX = svgPt.x - dragHole.px;
      const localY = dragHole.ph - (svgPt.y - dragHole.py);

      dragHole.moved = true;

      if (dragHole.mode === "2d") {
        hl.x = Math.max(0, Math.min(dragHole.pw, snap(localX)));
        hl.y = Math.max(0, Math.min(dragHole.ph, snap(localY)));
      } else if (dragHole.mode === "resize2d") {
        if (hl.shape === "circle") {
          const dist = Math.hypot(localX - hl.x, localY - hl.y);
          hl.d = Math.max(2, Math.min(Math.min(dragHole.pw, dragHole.ph), snap(dist * 2)));
        } else {
          const halfW = Math.abs(localX - hl.x);
          const halfH = Math.abs(localY - hl.y);
          hl.w = Math.max(2, Math.min(dragHole.pw, snap(halfW * 2)));
          hl.h = Math.max(2, Math.min(dragHole.ph, snap(halfH * 2)));
        }
      }

      loadHoleIntoForm(hl);
    });

    window.addEventListener("pointerup", () => {
      if (dragHole.active && (dragHole.mode === "2d" || dragHole.mode === "resize2d")) {
        if (dragHole.moved && dragHole.beforeSnap) {
          pushHistory(dragHole.beforeSnap);
        }
        dragHole.active = false;
        dragHole.mode = null;
        dragHole.handle = null;
        dragHole.beforeSnap = null;
        saveState();
      }
    });

    // 2D Blueprint SVG click (select face, deselect hole when clicking outside, OR Tap-to-Measure)
    el.svgBlueprint.addEventListener("click", (e) => {
      if (e.target.closest(".bp-hole") && !tapMeasure.active) return;
      if (e.target.closest(".bp-resize-handle")) return;
      const faceGroup = e.target.closest(".bp-face");
      if (!faceGroup) {
        if (!tapMeasure.active) deselectHole();
        return;
      }

      const faceKey = faceGroup.dataset.face;
      const px = Number(faceGroup.dataset.px);
      const py = Number(faceGroup.dataset.py);
      const pw = Number(faceGroup.dataset.pw);
      const ph = Number(faceGroup.dataset.ph);

      if (!tapMeasure.active) {
        deselectHole();
        state.activeFace = faceKey;
        syncFaceUI();
        render2DBlueprint();
        return;
      }

      // Convert mouse client coordinates into SVG mm coordinates
      const pt = el.svgBlueprint.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const svgPt = pt.matrixTransform(el.svgBlueprint.getScreenCTM().inverse());

      const localX = Math.max(0, Math.min(pw, Number((svgPt.x - px).toFixed(1))));
      const localY = Math.max(0, Math.min(ph, Number((ph - (svgPt.y - py)).toFixed(1))));

      if (!tapMeasure.p1) {
        tapMeasure.face = faceKey;
        tapMeasure.p1 = { x: localX, y: localY };
        el.hudTapText.textContent = `Start set on ${cap(faceKey)} (${fmt(localX, false)}, ${fmt(localY, false)}). Now click End point on ${cap(faceKey)}.`;
        render2DBlueprint();
      } else if (tapMeasure.face === faceKey) {
        const m = {
          id: uid(),
          face: faceKey,
          label: `${cap(faceKey)} Span ${state.measures.length + 1}`,
          x1: tapMeasure.p1.x,
          y1: tapMeasure.p1.y,
          x2: localX,
          y2: localY
        };
        state.measures.push(m);
        cancelTapMeasure();
        syncAll();
        showToast(`Measured ${fmt(Math.hypot(m.x2 - m.x1, m.y2 - m.y1))} on ${cap(faceKey)}.`);
      } else {
        showToast(`Click the End point on the same face (${cap(tapMeasure.face)}).`);
      }
    });

    // Close context menu when clicking anywhere outside it
    window.addEventListener("pointerdown", (e) => {
      if (!el.contextMenu.hidden && !e.target.closest("#contextMenu")) {
        hideContextMenu();
      }
    });

    // Global Keyboard Shortcuts (ignored while typing in form inputs or inside export dialog)
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!el.contextMenu.hidden) {
          hideContextMenu();
          return;
        }
        if (tapMeasure.active) {
          cancelTapMeasure();
          return;
        }
        if (state.selectedHoleId) {
          deselectHole();
          return;
        }
      }

      if (el.exportDialog.open) return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((mod && key === "y") || (mod && e.shiftKey && key === "z")) {
        e.preventDefault();
        redo();
      } else if (mod && key === "c" && state.selectedHoleId) {
        e.preventDefault();
        copySelectedHole();
      } else if (mod && key === "v") {
        e.preventDefault();
        pasteHole(state.activeFace);
      } else if (mod && key === "d" && state.selectedHoleId) {
        e.preventDefault();
        duplicateHole(state.selectedHoleId);
      } else if ((e.key === "Backspace" || e.key === "Delete") && state.selectedHoleId) {
        e.preventDefault();
        deleteHoleById(state.selectedHoleId);
      } else if (e.key === "F2" && state.selectedHoleId) {
        e.preventDefault();
        promptRenameHole(state.selectedHoleId);
      }
    });

    // Camera Presets & Zoom
    document.querySelectorAll("[data-cam]").forEach((btn) => {
      btn.addEventListener("click", () => setCameraPreset(btn.dataset.cam));
    });
    document.getElementById("btnZoomIn").addEventListener("click", () => {
      camera.zoom = Math.min(2.6, camera.zoom * 1.15);
      render3D();
    });
    document.getElementById("btnZoomOut").addEventListener("click", () => {
      camera.zoom = Math.max(0.45, camera.zoom / 1.15);
      render3D();
    });
    document.getElementById("btnResetCam").addEventListener("click", () => {
      camera.zoom = 1.0;
      setCameraPreset("iso");
    });

    // 3D Canvas Pointer Orbit / Pan / Hole Drag / Click-Outside Deselect / Smart Right-Click Menu
    el.canvas.addEventListener("pointerdown", (e) => {
      hideContextMenu();
      const rect = el.canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      // Left-click without Shift: check if user grabbed a hole on a visible face
      if (e.button === 0 && !e.shiftKey) {
        const hit = hitTestHole3D(cx, cy);
        if (hit) {
          const hl = state.holes.find((h) => h.id === hit.holeId);
          if (hl) {
            loadHoleIntoForm(hl);
            dragHole.active = true;
            dragHole.mode = "3d";
            dragHole.holeId = hl.id;
            dragHole.faceKey = hl.face;
            dragHole.beforeSnap = captureSnapshot();
            dragHole.moved = false;
            dragHole.startX = e.clientX;
            dragHole.startY = e.clientY;
            dragHole.origHoleX = hl.x;
            dragHole.origHoleY = hl.y;
            dragHole.uVec = hit.uVec;
            dragHole.vVec = hit.vVec;
            el.canvas.setPointerCapture(e.pointerId);
            el.canvas.style.cursor = "move";
            return;
          }
        }
      }

      camera.isDragging = true;
      camera.button = e.button;
      camera.dragMode = (e.button === 2 || e.button === 1 || e.shiftKey) ? "pan" : "orbit";
      camera.downX = e.clientX;
      camera.downY = e.clientY;
      camera.moved = false;
      camera.lastX = e.clientX;
      camera.lastY = e.clientY;
      el.canvas.setPointerCapture(e.pointerId);
    });

    el.canvas.addEventListener("pointermove", (e) => {
      // Dragging a hole along its 3D face plane
      if (dragHole.active && dragHole.mode === "3d") {
        const hl = state.holes.find((h) => h.id === dragHole.holeId);
        if (!hl) return;
        const dx = e.clientX - dragHole.startX;
        const dy = e.clientY - dragHole.startY;
        if (Math.hypot(dx, dy) > 2) dragHole.moved = true;

        const [ux, uy] = dragHole.uVec;
        const [vx, vy] = dragHole.vVec;
        const det = ux * vy - uy * vx;

        if (Math.abs(det) > 1e-4) {
          const du = (dx * vy - dy * vx) / det;
          const dv = (ux * dy - uy * dx) / det;
          const { w: fw, h: fh } = getFaceSize(hl.face);
          const snap = (v) => Math.round(v * 2) / 2;
          hl.x = Math.max(0, Math.min(fw, snap(dragHole.origHoleX + du)));
          hl.y = Math.max(0, Math.min(fh, snap(dragHole.origHoleY + dv)));

          el.holeX.value = toDisplay(hl.x);
          el.holeY.value = toDisplay(hl.y);
          syncQuickEditBar();
          const check = validateHole(hl);
          el.holeValidationMsg.hidden = check.valid;
          el.holeValidationMsg.textContent = check.msg;
          syncHolesList();
          render3D();
        }
        return;
      }

      if (!camera.isDragging) {
        // Hover cursor hint over draggable 3D holes
        const rect = el.canvas.getBoundingClientRect();
        const hit = hitTestHole3D(e.clientX - rect.left, e.clientY - rect.top);
        el.canvas.style.cursor = hit ? "move" : "grab";
        return;
      }

      if (Math.hypot(e.clientX - camera.downX, e.clientY - camera.downY) > 5) {
        camera.moved = true;
      }

      const dx = e.clientX - camera.lastX;
      const dy = e.clientY - camera.lastY;
      camera.lastX = e.clientX;
      camera.lastY = e.clientY;

      if (camera.dragMode === "pan") {
        if (camera.moved) {
          camera.panX += dx;
          camera.panY += dy;
          render3D();
        }
      } else {
        // Natural drag direction: dragging left turns the box left, dragging right turns it right
        camera.yaw -= dx * 0.0085;
        camera.pitch = Math.max(-1.48, Math.min(1.48, camera.pitch + dy * 0.0085));
        document.querySelectorAll("[data-cam]").forEach((b) => b.classList.remove("active"));
        render3D();
      }
    });

    el.canvas.addEventListener("pointerup", (e) => {
      if (dragHole.active && dragHole.mode === "3d") {
        if (dragHole.moved && dragHole.beforeSnap) {
          pushHistory(dragHole.beforeSnap);
        }
        dragHole.active = false;
        dragHole.mode = null;
        dragHole.beforeSnap = null;
        el.canvas.style.cursor = "grab";
        saveState();
        try { el.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        return;
      }

      const wasDragging = camera.isDragging;
      const wasMoved = camera.moved;
      const btn = camera.button;
      camera.isDragging = false;
      try { el.canvas.releasePointerCapture(e.pointerId); } catch (_) {}

      if (wasDragging && !wasMoved) {
        if (btn === 0) {
          // Quick left-click outside any hole -> deselect current hole
          deselectHole();
        } else if (btn === 2) {
          // Smart right-click (<= 5px move) -> open context menu
          const rect = el.canvas.getBoundingClientRect();
          const cx = e.clientX - rect.left;
          const cy = e.clientY - rect.top;
          const hit = hitTestHole3D(cx, cy);
          if (hit) {
            openContextMenu(e.clientX, e.clientY, { type: "hole", holeId: hit.holeId });
          } else {
            const faceHit = hitTestFace3D(cx, cy);
            if (faceHit) {
              openContextMenu(e.clientX, e.clientY, {
                type: "canvas",
                faceKey: faceHit.faceKey,
                xMm: faceHit.x,
                yMm: faceHit.y
              });
            } else {
              openContextMenu(e.clientX, e.clientY, { type: "canvas", faceKey: state.activeFace });
            }
          }
        }
      }
    });

    el.canvas.addEventListener("dblclick", (e) => {
      const rect = el.canvas.getBoundingClientRect();
      const hit = hitTestHole3D(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) {
        promptRenameHole(hit.holeId);
      }
    });

    el.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    el.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.09 : 0.91;
      camera.zoom = Math.max(0.45, Math.min(2.8, camera.zoom * factor));
      render3D();
    }, { passive: false });

    // Resize Observer so 3D canvas stays razor sharp
    window.addEventListener("resize", () => {
      if (state.viewMode === "3d") render3D();
    });

    // Import JSON
    document.getElementById("inputImportJson").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!Number.isFinite(parsed.length) || !Number.isFinite(parsed.width) || !Number.isFinite(parsed.height)) {
            throw new Error("Invalid BoxSpec file");
          }
          state = Object.assign(createDefaultState(), {
            projectName: parsed.projectName || "Imported Shell",
            unit: UNITS[parsed.unit] ? parsed.unit : "mm",
            length: Number(parsed.length),
            width: Number(parsed.width),
            height: Number(parsed.height),
            thickness: Number(parsed.thickness || 3),
            holes: Array.isArray(parsed.holes) ? parsed.holes : [],
            measures: Array.isArray(parsed.measures) ? parsed.measures : []
          });
          resetHoleForm();
          syncAll();
          showToast(`Imported "${state.projectName}".`);
        } catch (err) {
          showToast("Could not read JSON file. Please pick a valid BoxSpec export.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    // Export Modal controls
    document.getElementById("btnOpenExport").addEventListener("click", () => {
      el.exportTextPreview.textContent = buildTextSummary();
      el.exportDialog.showModal();
    });
    document.getElementById("btnCloseExport").addEventListener("click", () => el.exportDialog.close());
    el.exportDialog.addEventListener("click", (e) => {
      if (e.target === el.exportDialog) el.exportDialog.close();
    });

    document.getElementById("expJson").addEventListener("click", exportJson);
    document.getElementById("expCsv").addEventListener("click", exportCsv);
    document.getElementById("expSvg").addEventListener("click", exportSvg);
    document.getElementById("btnDownloadSvgQuick").addEventListener("click", exportSvg);
    document.getElementById("expPng").addEventListener("click", exportPng);
    document.getElementById("expPrint").addEventListener("click", exportPrintSpecSheet);
    document.getElementById("expAllFacesSvg").addEventListener("click", exportAll6FacesSvg);
    document.getElementById("expPrint6Faces").addEventListener("click", exportPrint6Faces);
    document.querySelectorAll("[data-export-face]").forEach((btn) => {
      btn.addEventListener("click", () => exportSingleFaceSvg(btn.dataset.exportFace));
    });

    document.getElementById("btnCopyText").addEventListener("click", () => {
      const txt = buildTextSummary();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => showToast("Copied measurement summary."));
      } else {
        const ta = document.createElement("textarea");
        ta.value = txt;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        showToast("Copied measurement summary.");
      }
    });
  }

  // Initialize
  bindEvents();
  resetHoleForm();
  syncAll();
})();
