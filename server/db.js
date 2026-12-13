const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DB_PATH = path.join(__dirname, 'data', 'db.json');
const LOCAL_SA_PATH = path.join(__dirname, 'serviceAccountKey.json');

let dbCache = null;
let lastLoadedAt = 0;
let sseClients = [];
let firestoreDb = null;
let storageMode = 'local-json';

const CACHE_TTL_MS = 1200; // Avoid redundant Firestore reads on warm serverless hits

// Initialize Cloud Firestore if FIREBASE_SERVICE_ACCOUNT env var or local serviceAccountKey.json exists
function initFirestoreIfConfigured() {
  if (firestoreDb) return firestoreDb;

  let serviceAccount = null;
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    try {
      const raw = process.env.FIREBASE_SERVICE_ACCOUNT.trim();
      const jsonStr = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf-8');
      serviceAccount = JSON.parse(jsonStr);
    } catch (err) {
      console.error('[Firestore] Failed to parse FIREBASE_SERVICE_ACCOUNT env var:', err.message);
    }
  } else if (fs.existsSync(LOCAL_SA_PATH)) {
    try {
      serviceAccount = JSON.parse(fs.readFileSync(LOCAL_SA_PATH, 'utf-8'));
    } catch (err) {
      console.error('[Firestore] Failed to read local serviceAccountKey.json:', err.message);
    }
  }

  if (!serviceAccount) {
    storageMode = 'local-json';
    return null;
  }

  try {
    const { initializeApp, getApps, cert } = require('firebase-admin/app');
    const { getFirestore } = require('firebase-admin/firestore');
    if (!getApps().length) {
      initializeApp({
        credential: cert(serviceAccount)
      });
    }
    firestoreDb = getFirestore();
    storageMode = 'firestore';
    console.log(`[Firestore] Connected to Firebase project: ${serviceAccount.project_id}`);
    return firestoreDb;
  } catch (err) {
    console.error('[Firestore] Init failed, falling back to local db.json:', err.message);
    storageMode = 'local-json';
    return null;
  }
}

// Convert between ESP32 peak-to-peak (0..4095) and approximate dB
function rawToDb(raw) {
  const safeRaw = Math.max(10, Number(raw) || 10);
  return Math.round((20 * Math.log10(safeRaw) + 12) * 10) / 10;
}

function dbToRaw(db) {
  const clampedDb = Math.max(40, Math.min(95, Number(db) || 75));
  return Math.max(50, Math.min(3900, Math.round(Math.pow(10, (clampedDb - 12) / 20))));
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(`um-lib-salt::${password}`).digest('hex');
}

function maskCardUid(uid) {
  if (!uid) return null;
  if (uid.length <= 4) return uid;
  return '****' + uid.slice(-4);
}

const DEFAULT_NOISE_PROFILES = [
  {
    id: 'prof-quiet',
    name: 'Quiet Study',
    thresholdDb: 68.0,
    rawThreshold: dbToRaw(68.0),
    sustainedCount: 20,
    description: 'Strict quiet zone for focused study and exam prep',
    isSystem: true
  },
  {
    id: 'prof-group',
    name: 'Group Discussion',
    thresholdDb: 75.0,
    rawThreshold: 950,
    sustainedCount: 20,
    description: 'Balanced collaboration room conversation level',
    isSystem: true
  },
  {
    id: 'prof-exhibit',
    name: 'Classroom Exhibit',
    thresholdDb: 84.0,
    rawThreshold: dbToRaw(84.0),
    sustainedCount: 16,
    description: 'High ambient tolerance for noisy classroom demos',
    isSystem: true
  }
];

const DEFAULT_STUDENTS = [
  {
    id: '553682',
    name: 'Wacky Yuan Dwayne Paulino',
    email: 'w.paulino.553682@umindanao.edu.ph',
    program: 'BS Information Technology',
    year: '3rd Year',
    cardUid: '1588C98B',
    strikes: 0,
    banned: false,
    status: 'active',
    registeredAt: '2026-11-20T08:00:00.000Z'
  },
  {
    id: '512401',
    name: 'Maria Santos',
    email: 'm.santos.512401@umindanao.edu.ph',
    program: 'BS Information Technology',
    year: '3rd Year',
    cardUid: '893874E6',
    strikes: 0,
    banned: false,
    status: 'active',
    registeredAt: '2026-11-22T09:30:00.000Z'
  },
  {
    id: '598712',
    name: 'John Dela Cruz',
    email: 'j.delacruz.598712@umindanao.edu.ph',
    program: 'BS Computer Science',
    year: '2nd Year',
    cardUid: 'FBFDB796',
    strikes: 0,
    banned: false,
    status: 'active',
    registeredAt: '2026-11-23T14:15:00.000Z'
  }
];

const DEFAULT_POLICY = {
  minQuorum: 3,
  maxCapacity: 8,
  maxStrikes: 3,
  strikeCooldownSec: 10,
  strictUmEmail: true,
  staffInviteCode: 'UM-LIB-2026'
};

const WHITELISTED_LIBRARIANS = [
  {
    id: 'LIB-001',
    name: 'UM Head Librarian',
    email: 'librarian@umindanao.edu.ph',
    role: 'librarian',
    passwordHash: hashPassword('admin123'),
    createdAt: '2026-11-20T08:00:00.000Z'
  },
  {
    id: 'LIB-002',
    name: 'Wacky Paulino (Admin)',
    email: 'wackyyuandwayne@gmail.com',
    role: 'librarian',
    authProvider: 'google',
    createdAt: '2026-11-20T08:00:00.000Z'
  },
  {
    id: 'LIB-003',
    name: 'Wacky Paulino (Admin)',
    email: 'wackyuandwayne@gmail.com',
    role: 'librarian',
    authProvider: 'google',
    createdAt: '2026-11-20T08:00:00.000Z'
  }
];

function ensureSchema(db) {
  if (!Array.isArray(db.students)) {
    db.students = [];
  }
  if (!Array.isArray(db.registrationRequests)) db.registrationRequests = [];
  if (!Array.isArray(db.logs)) db.logs = [];
  if (!Array.isArray(db.sessionHistory)) db.sessionHistory = [];

  if (!Array.isArray(db.noiseProfiles) || db.noiseProfiles.length === 0) {
    db.noiseProfiles = DEFAULT_NOISE_PROFILES.map(p => ({ ...p }));
  }

  if (!Array.isArray(db.librarians)) {
    db.librarians = [];
  }
  for (const wl of WHITELISTED_LIBRARIANS) {
    const exists = db.librarians.some(l => (l.email || '').toLowerCase() === wl.email.toLowerCase());
    if (!exists) {
      db.librarians.push({ ...wl });
    }
  }

  if (!db.roomState) db.roomState = {};
  const r = db.roomState;
  r.roomId = r.roomId || 'ROOM-COLLAB-01';
  r.name = r.name || 'Collaboration Room 1';
  r.decibels = typeof r.decibels === 'number' ? r.decibels : 48.0;
  r.noiseLevel = r.noiseLevel || 'Quiet';
  r.rawPeakToPeak = typeof r.rawPeakToPeak === 'number' ? r.rawPeakToPeak : 120;
  if (!Array.isArray(r.activeOccupants)) r.activeOccupants = [];
  r.groupStrikes = typeof r.groupStrikes === 'number' ? r.groupStrikes : 0;
  r.isBanned = Boolean(r.isBanned);
  r.pairingMode = r.pairingMode || {
    active: false,
    targetStudentId: null,
    targetStudentName: null,
    targetRequestId: null
  };

  r.policy = { ...DEFAULT_POLICY, ...(r.policy || {}) };
  r.activeProfileId = r.activeProfileId || 'prof-group';

  const activeProfile = db.noiseProfiles.find(p => p.id === r.activeProfileId) || db.noiseProfiles[0];
  r.activeProfileId = activeProfile.id;
  r.activeProfileName = activeProfile.name;
  r.threshold = activeProfile.thresholdDb;
  r.rawThreshold = activeProfile.rawThreshold;
  r.sustainedCount = activeProfile.sustainedCount;

  if (r.activeOccupants.length === 0) {
    r.sessionStatus = 'available';
  } else if (r.sessionStatus === 'active' || r.activeOccupants.length >= r.policy.minQuorum) {
    r.sessionStatus = 'active';
  } else {
    r.sessionStatus = 'pending';
  }

  r.lastStrikeAt = r.lastStrikeAt || null;
  r.esp32LastSeen = r.esp32LastSeen || null;
  if (!Array.isArray(r.telemetryHistory)) r.telemetryHistory = [];

  return db;
}

function loadLocalDB() {
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    dbCache = ensureSchema(JSON.parse(raw));
  } catch (err) {
    dbCache = ensureSchema({});
    saveLocalDB();
  }
  lastLoadedAt = Date.now();
  return dbCache;
}

function saveLocalDB() {
  if (process.env.VERCEL) return; // Vercel filesystem is read-only
  try {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(dbCache, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing local db.json:', err.message);
  }
}

async function ensureFresh(force = false) {
  const fsDb = initFirestoreIfConfigured();
  if (!fsDb) {
    if (!dbCache) loadLocalDB();
    return dbCache;
  }

  if (!force && dbCache && (Date.now() - lastLoadedAt < CACHE_TTL_MS)) {
    return dbCache;
  }

  try {
    const docRef = fsDb.collection('library_system').doc('room_1_state');
    const snap = await docRef.get();
    if (snap.exists) {
      dbCache = ensureSchema(snap.data());
    } else {
      dbCache = ensureSchema({});
      await docRef.set(dbCache);
    }
    lastLoadedAt = Date.now();
  } catch (err) {
    console.error('[Firestore] Read error, using cache:', err.message);
    if (!dbCache) loadLocalDB();
  }
  return dbCache;
}

async function saveDB() {
  if (!dbCache) return;
  lastLoadedAt = Date.now();

  const fsDb = initFirestoreIfConfigured();
  if (fsDb) {
    try {
      await fsDb.collection('library_system').doc('room_1_state').set(dbCache);
    } catch (err) {
      console.error('[Firestore] Write error:', err.message);
    }
  } else {
    saveLocalDB();
  }
}

function getDB() {
  if (!dbCache) loadLocalDB();
  return dbCache;
}

function getStorageMode() {
  initFirestoreIfConfigured();
  return storageMode;
}

function registerSSE(res) {
  sseClients.push(res);
}

function unregisterSSE(res) {
  sseClients = sseClients.filter(client => client !== res);
}

function broadcastEvent(eventType, payload) {
  const data = JSON.stringify({ type: eventType, data: payload, timestamp: new Date().toISOString() });
  sseClients.forEach(client => {
    try {
      client.write(`event: ${eventType}\ndata: ${data}\n\n`);
    } catch (e) {}
  });
}

function findStudentByEmail(email) {
  const db = getDB();
  if (!email) return null;
  return db.students.find(s => s.email && s.email.toLowerCase() === email.toLowerCase());
}

function findStudentByCard(cardUid) {
  const db = getDB();
  if (!cardUid) return null;
  return db.students.find(s => s.cardUid && s.cardUid.toUpperCase() === cardUid.toUpperCase());
}

function findStudentById(studentId) {
  const db = getDB();
  if (!studentId) return null;
  return db.students.find(s => s.id === studentId);
}

function findLibrarianByEmail(email) {
  const db = getDB();
  if (!email) return null;
  return db.librarians.find(l => l.email && l.email.toLowerCase() === email.toLowerCase());
}

function getActiveProfile() {
  const db = getDB();
  return db.noiseProfiles.find(p => p.id === db.roomState.activeProfileId) || db.noiseProfiles[0];
}

function logActivity(type, details, cardUid = null, studentName = null, studentId = null) {
  const db = getDB();
  const entry = {
    id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    type,
    details,
    cardUid,
    studentName,
    studentId
  };
  db.logs.unshift(entry);
  if (db.logs.length > 100) db.logs.pop();
  broadcastEvent('log', entry);
  return entry;
}

module.exports = {
  ensureFresh,
  getDB,
  saveDB,
  getStorageMode,
  rawToDb,
  dbToRaw,
  hashPassword,
  maskCardUid,
  registerSSE,
  unregisterSSE,
  broadcastEvent,
  findStudentByEmail,
  findStudentByCard,
  findStudentById,
  findLibrarianByEmail,
  getActiveProfile,
  logActivity
};
