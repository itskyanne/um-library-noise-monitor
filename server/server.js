const express = require('express');
const cors = require('cors');
const path = require('path');
const dbHelper = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use('/api', (req, res, next) => {
  const origJson = res.json.bind(res);
  res.json = (body) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return origJson(body);
  };
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

// Ensure Cloud Firestore / Local DB is fresh before every API call (essential for Vercel Serverless)
app.use('/api', async (req, res, next) => {
  try {
    await dbHelper.ensureFresh(req.method !== 'GET');
    next();
  } catch (err) {
    console.error('DB sync error:', err);
    next();
  }
});

// Auto-expire Binding Tap if 30s timer elapsed
function getPairingRemainingSec(room) {
  if (!room || !room.pairingMode || !room.pairingMode.active) return 0;
  if (!room.pairingMode.expiresAt) return 30;
  const msLeft = new Date(room.pairingMode.expiresAt).getTime() - Date.now();
  if (msLeft <= 0) {
    room.pairingMode = {
      active: false,
      targetStudentId: null,
      targetStudentName: null,
      targetRequestId: null,
      expiresAt: null
    };
    return 0;
  }
  return Math.ceil(msLeft / 1000);
}

// Helper: build the ESP32 sync payload returned on every telemetry/tap response
function buildEsp32SyncPayload(db) {
  const room = db.roomState;
  const profile = dbHelper.getActiveProfile();
  const pairingRemainingSec = getPairingRemainingSec(room);
  return {
    rawThreshold: profile.rawThreshold,
    thresholdDb: profile.thresholdDb,
    sustainedCount: profile.sustainedCount,
    profileName: profile.name,
    minQuorum: room.policy.minQuorum,
    maxStrikes: room.policy.maxStrikes,
    strikeCooldownSec: room.policy.strikeCooldownSec,
    sessionStatus: room.sessionStatus,
    occupantsCount: room.activeOccupants.length,
    groupStrikes: room.groupStrikes,
    pairingActive: Boolean(room.pairingMode && room.pairingMode.active && pairingRemainingSec > 0),
    pairingTarget: (room.pairingMode && room.pairingMode.targetStudentName) || '',
    pairingRemainingSec
  };
}

// Helper: build enriched room state for admin UI
function getEnrichedRoomState(db) {
  const room = db.roomState;
  const pairingRemainingSec = getPairingRemainingSec(room);
  const activeOccupantsDetails = room.activeOccupants.map(uid => {
    const s = dbHelper.findStudentByCard(uid);
    return {
      uid,
      maskedUid: dbHelper.maskCardUid(uid),
      name: s ? s.name : 'Unknown Card',
      id: s ? s.id : null,
      strikes: s ? s.strikes : 0,
      banned: s ? s.banned : false
    };
  });

  const esp32Online = room.esp32LastSeen
    ? (Date.now() - new Date(room.esp32LastSeen).getTime()) < 15000
    : false;

  const pendingMinutes = (room.sessionStatus === 'pending' && room.pendingSince)
    ? Math.floor((Date.now() - new Date(room.pendingSince).getTime()) / 60000)
    : 0;
  const pendingStale = room.sessionStatus === 'pending' && pendingMinutes >= 5;

  return {
    ...room,
    esp32Online,
    pairingRemainingSec,
    pendingMinutes,
    pendingStale,
    activeOccupantsDetails
  };
}

// Helper: sanitize student object (never leak passwordHash)
function sanitizeStudent(s) {
  if (!s) return null;
  const { passwordHash, ...safe } = s;
  return {
    ...safe,
    maskedCardUid: dbHelper.maskCardUid(s.cardUid)
  };
}

// Helper: end active room session cleanly with rich acoustic & participant metrics
function endRoomSession(db, reason = 'Ended by Librarian') {
  const room = db.roomState;
  const previousCount = room.activeOccupants.length;
  const participantIds = room.activeOccupants
    .map(uid => dbHelper.findStudentByCard(uid))
    .filter(Boolean)
    .map(s => ({ id: s.id, name: s.name }));

  if (previousCount > 0) {
    const m = room.sessionMetrics || {};
    const count = m.dbSamplesCount || 0;
    const avgDecibels = count > 0
      ? Math.round((m.dbSamplesSum / count) * 10) / 10
      : (typeof room.decibels === 'number' ? Math.round(room.decibels * 10) / 10 : 0);
    const peakDecibels = m.peakDecibels !== undefined && m.peakDecibels > 0
      ? Math.round(m.peakDecibels * 10) / 10
      : avgDecibels;

    db.sessionHistory.unshift({
      id: `SES-${Date.now()}`,
      roomName: room.name || 'Collaboration Room 1',
      startedAt: m.startedAt || new Date().toISOString(),
      endedAt: new Date().toISOString(),
      occupantCount: previousCount,
      participants: participantIds,
      avgDecibels,
      peakDecibels,
      finalStrikes: room.groupStrikes,
      maxStrikes: room.policy.maxStrikes,
      profileName: room.activeProfileName,
      reason,
      librarianNote: ''
    });
    if (db.sessionHistory.length > 50) db.sessionHistory.pop();
  }

  room.activeOccupants = [];
  room.groupStrikes = 0;
  room.isBanned = false;
  room.sessionStatus = 'available';
  room.pendingSince = null;
  room.lastStrikeAt = null;
  room.sessionMetrics = null;
}

// -------------------------------------------------------------
// 1. Server-Sent Events (SSE) Real-Time Stream
// -------------------------------------------------------------
app.get('/api/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  dbHelper.registerSSE(res);

  const db = dbHelper.getDB();
  const initPayload = {
    roomState: getEnrichedRoomState(db),
    noiseProfiles: db.noiseProfiles,
    students: db.students.map(sanitizeStudent),
    requests: db.registrationRequests,
    recentLogs: db.logs.slice(0, 30),
    sessionHistory: db.sessionHistory.slice(0, 15)
  };
  res.write(`event: init\ndata: ${JSON.stringify(initPayload)}\n\n`);

  req.on('close', () => {
    dbHelper.unregisterSSE(res);
  });
});

// -------------------------------------------------------------
// 2. Room Status, Public Availability & ESP32 Bi-Directional Sync
// -------------------------------------------------------------
app.get('/api/room/status', (req, res) => {
  const db = dbHelper.getDB();
  res.json(getEnrichedRoomState(db));
});

// Privacy-safe room availability for Landing & Student Portal (no occupant names/UIDs)
app.get('/api/room/public', (req, res) => {
  const db = dbHelper.getDB();
  const r = db.roomState;
  const esp32Online = r.esp32LastSeen
    ? (Date.now() - new Date(r.esp32LastSeen).getTime()) < 15000
    : false;

  res.json({
    roomId: r.roomId,
    name: r.name,
    decibels: r.decibels,
    noiseLevel: r.noiseLevel,
    threshold: r.threshold,
    activeProfileName: r.activeProfileName,
    occupantsCount: r.activeOccupants.length,
    minQuorum: r.policy.minQuorum,
    maxCapacity: r.policy.maxCapacity,
    groupStrikes: r.groupStrikes,
    maxStrikes: r.policy.maxStrikes,
    sessionStatus: r.sessionStatus,
    strictUmEmail: r.policy.strictUmEmail,
    esp32Online,
    storageMode: dbHelper.getStorageMode(),
    telemetryHistory: (r.telemetryHistory || []).slice(-30),
    lastUpdated: r.lastUpdated
  });
});

// ESP32 posts live telemetry & receives active Noise Profile + Room Policy back
app.post('/api/telemetry', async (req, res) => {
  const { decibels, rawPeakToPeak, noiseLevel, strikeEvent, groupStrikes } = req.body;
  const db = dbHelper.getDB();
  const room = db.roomState;
  const now = Date.now();

  room.esp32LastSeen = new Date(now).toISOString();
  if (decibels !== undefined) room.decibels = parseFloat(decibels);
  if (rawPeakToPeak !== undefined) room.rawPeakToPeak = parseInt(rawPeakToPeak, 10);
  if (noiseLevel) room.noiseLevel = noiseLevel;

  // Record rolling telemetry history (last 30 points) for real-time line & donut charts
  if (decibels !== undefined) {
    if (!Array.isArray(room.telemetryHistory)) room.telemetryHistory = [];
    const dbNum = parseFloat(decibels);
    const limitNum = Number(room.threshold || 75);
    const derivedLevel = noiseLevel || (dbNum >= limitNum ? 'Loud' : (dbNum >= limitNum - 7 ? 'Moderate' : 'Quiet'));
    room.telemetryHistory.push({
      time: new Date(now).toISOString(),
      decibels: Math.round(dbNum * 10) / 10,
      threshold: limitNum,
      noiseLevel: derivedLevel
    });
    if (room.telemetryHistory.length > 30) {
      room.telemetryHistory = room.telemetryHistory.slice(-30);
    }
  }

  // Track active session acoustic metrics (avg & peak dB)
  if (room.sessionStatus === 'active' && decibels !== undefined) {
    if (!room.sessionMetrics) {
      room.sessionMetrics = { startedAt: new Date(now).toISOString(), dbSamplesSum: 0, dbSamplesCount: 0, peakDecibels: 0 };
    }
    const dbVal = parseFloat(decibels);
    room.sessionMetrics.dbSamplesSum += dbVal;
    room.sessionMetrics.dbSamplesCount += 1;
    if (dbVal > (room.sessionMetrics.peakDecibels || 0)) {
      room.sessionMetrics.peakDecibels = dbVal;
    }
  }

  // Handle a strike reported by ESP32 (only while Room Session is Active + cooldown elapsed)
  const triggeredStrike = Boolean(strikeEvent) ||
    (groupStrikes !== undefined && parseInt(groupStrikes, 10) > room.groupStrikes);

  if (triggeredStrike && room.sessionStatus === 'active') {
    const cooldownMs = (room.policy.strikeCooldownSec || 10) * 1000;
    const lastStrikeMs = room.lastStrikeAt ? new Date(room.lastStrikeAt).getTime() : 0;

    if (now - lastStrikeMs >= cooldownMs) {
      const maxStrikes = room.policy.maxStrikes || 3;
      room.groupStrikes = Math.min(maxStrikes, room.groupStrikes + 1);
      room.lastStrikeAt = new Date(now).toISOString();

      // Issue +1 Strike to every active occupant
      room.activeOccupants.forEach(uid => {
        const student = dbHelper.findStudentByCard(uid);
        if (student) {
          student.strikes = Math.min(maxStrikes, student.strikes + 1);
          if (student.strikes >= maxStrikes) {
            student.banned = true;
            dbHelper.logActivity(
              'STUDENT_BANNED',
              `${student.name} reached ${student.strikes}/${maxStrikes} strikes and is now BANNED.`,
              uid,
              student.name,
              student.id
            );
          } else {
            dbHelper.logActivity(
              'STUDENT_STRIKE',
              `${student.name} received Strike ${student.strikes}/${maxStrikes} in Room 1.`,
              uid,
              student.name,
              student.id
            );
          }
        }
      });

      dbHelper.logActivity(
        'STRIKE_ISSUED',
        `Noise violation (${room.decibels} dB > ${room.threshold} dB) — Session Strike ${room.groupStrikes}/${maxStrikes}`
      );

      // Auto-end session if Max Strikes reached
      if (room.groupStrikes >= maxStrikes) {
        room.isBanned = true;
        dbHelper.logActivity(
          'SESSION_ENDED',
          `Room Session ended automatically after reaching ${maxStrikes}/${maxStrikes} strikes.`
        );
        endRoomSession(db, `Max strikes reached (${maxStrikes}/${maxStrikes})`);
      }

      dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));
      dbHelper.broadcastEvent('sessions_update', db.sessionHistory.slice(0, 15));
    }
  }

  room.lastUpdated = new Date(now).toISOString();
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({
    success: true,
    sync: buildEsp32SyncPayload(db)
  });
});

// -------------------------------------------------------------
// 3. Noise Profiles CRUD & Auto-Calibration
// -------------------------------------------------------------
app.get('/api/profiles', (req, res) => {
  const db = dbHelper.getDB();
  res.json({
    activeProfileId: db.roomState.activeProfileId,
    profiles: db.noiseProfiles
  });
});

app.post('/api/profiles', async (req, res) => {
  const { name, thresholdDb, rawThreshold, sustainedCount, description } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Profile name is required' });
  }

  const db = dbHelper.getDB();
  const finalRaw = rawThreshold !== undefined
    ? Math.max(50, Math.min(3900, parseInt(rawThreshold, 10)))
    : dbHelper.dbToRaw(thresholdDb || 75);
  const finalDb = thresholdDb !== undefined
    ? Math.round(parseFloat(thresholdDb) * 10) / 10
    : dbHelper.rawToDb(finalRaw);

  const profile = {
    id: `prof-${Date.now()}`,
    name: name.trim(),
    thresholdDb: finalDb,
    rawThreshold: finalRaw,
    sustainedCount: Math.max(5, Math.min(60, parseInt(sustainedCount, 10) || 20)),
    description: (description || '').trim(),
    isSystem: false
  };

  db.noiseProfiles.push(profile);
  dbHelper.logActivity('PROFILE_CREATED', `Noise Profile "${profile.name}" (${profile.thresholdDb} dB) created.`);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('profiles_update', db.noiseProfiles);

  res.json({ success: true, profile });
});

app.put('/api/profiles/:id', async (req, res) => {
  const db = dbHelper.getDB();
  const profile = db.noiseProfiles.find(p => p.id === req.params.id);
  if (!profile) return res.status(404).json({ error: 'Noise Profile not found' });

  const { name, thresholdDb, rawThreshold, sustainedCount, description } = req.body;
  if (name && name.trim()) profile.name = name.trim();
  if (description !== undefined) profile.description = String(description).trim();
  if (sustainedCount !== undefined) {
    profile.sustainedCount = Math.max(5, Math.min(60, parseInt(sustainedCount, 10) || 20));
  }
  if (thresholdDb !== undefined) {
    profile.thresholdDb = Math.round(parseFloat(thresholdDb) * 10) / 10;
    profile.rawThreshold = dbHelper.dbToRaw(profile.thresholdDb);
  } else if (rawThreshold !== undefined) {
    profile.rawThreshold = Math.max(50, Math.min(3900, parseInt(rawThreshold, 10)));
    profile.thresholdDb = dbHelper.rawToDb(profile.rawThreshold);
  }

  // If this is the active profile, sync roomState immediately
  if (db.roomState.activeProfileId === profile.id) {
    db.roomState.activeProfileName = profile.name;
    db.roomState.threshold = profile.thresholdDb;
    db.roomState.rawThreshold = profile.rawThreshold;
    db.roomState.sustainedCount = profile.sustainedCount;
  }

  dbHelper.logActivity('PROFILE_UPDATED', `Noise Profile "${profile.name}" updated to ${profile.thresholdDb} dB.`);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('profiles_update', db.noiseProfiles);
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({ success: true, profile });
});

app.delete('/api/profiles/:id', async (req, res) => {
  const db = dbHelper.getDB();
  if (db.noiseProfiles.length <= 1) {
    return res.status(400).json({ error: 'Cannot delete the last remaining Noise Profile' });
  }
  if (db.roomState.activeProfileId === req.params.id) {
    return res.status(400).json({ error: 'Switch to another Noise Profile before deleting the active one' });
  }

  const idx = db.noiseProfiles.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Noise Profile not found' });

  const [removed] = db.noiseProfiles.splice(idx, 1);
  dbHelper.logActivity('PROFILE_DELETED', `Noise Profile "${removed.name}" deleted.`);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('profiles_update', db.noiseProfiles);

  res.json({ success: true });
});

app.post('/api/profiles/:id/activate', async (req, res) => {
  const db = dbHelper.getDB();
  const profile = db.noiseProfiles.find(p => p.id === req.params.id);
  if (!profile) return res.status(404).json({ error: 'Noise Profile not found' });

  db.roomState.activeProfileId = profile.id;
  db.roomState.activeProfileName = profile.name;
  db.roomState.threshold = profile.thresholdDb;
  db.roomState.rawThreshold = profile.rawThreshold;
  db.roomState.sustainedCount = profile.sustainedCount;

  dbHelper.logActivity('PROFILE_ACTIVATED', `Active Noise Profile switched to "${profile.name}" (${profile.thresholdDb} dB).`);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({ success: true, activeProfile: profile, roomState: getEnrichedRoomState(db) });
});

// Quick threshold slider update (updates active profile)
app.post('/api/room/threshold', async (req, res) => {
  const { threshold } = req.body;
  if (threshold === undefined) {
    return res.status(400).json({ error: 'Threshold is required' });
  }

  const db = dbHelper.getDB();
  const profile = dbHelper.getActiveProfile();
  profile.thresholdDb = Math.round(parseFloat(threshold) * 10) / 10;
  profile.rawThreshold = dbHelper.dbToRaw(profile.thresholdDb);

  db.roomState.threshold = profile.thresholdDb;
  db.roomState.rawThreshold = profile.rawThreshold;

  dbHelper.logActivity('THRESHOLD_CHANGED', `"${profile.name}" threshold adjusted to ${profile.thresholdDb} dB.`);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('profiles_update', db.noiseProfiles);
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({ success: true, threshold: profile.thresholdDb, rawThreshold: profile.rawThreshold });
});

// Auto-Calibrate: sets active profile threshold above measured ambient noise
app.post('/api/room/auto-calibrate', async (req, res) => {
  const db = dbHelper.getDB();
  const ambientDb = req.body.ambientDb !== undefined ? parseFloat(req.body.ambientDb) : db.roomState.decibels;
  const marginDb = req.body.marginDb !== undefined ? parseFloat(req.body.marginDb) : 10.0;
  const calibratedDb = Math.min(92.0, Math.max(58.0, Math.round((ambientDb + marginDb) * 10) / 10));

  const profile = dbHelper.getActiveProfile();
  profile.thresholdDb = calibratedDb;
  profile.rawThreshold = dbHelper.dbToRaw(calibratedDb);

  db.roomState.threshold = profile.thresholdDb;
  db.roomState.rawThreshold = profile.rawThreshold;

  dbHelper.logActivity(
    'AUTO_CALIBRATED',
    `Auto-calibrated "${profile.name}" to ${calibratedDb} dB (ambient ${ambientDb.toFixed(1)} dB + ${marginDb} dB margin).`
  );
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('profiles_update', db.noiseProfiles);
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({ success: true, ambientDb, calibratedDb, rawThreshold: profile.rawThreshold });
});

// -------------------------------------------------------------
// 4. Room Policy, Quorum, Session & Strike Controls
// -------------------------------------------------------------
app.post('/api/room/policy', async (req, res) => {
  const db = dbHelper.getDB();
  const policy = db.roomState.policy;
  const { minQuorum, maxStrikes, strikeCooldownSec, strictUmEmail } = req.body;

  if (minQuorum !== undefined) {
    const q = parseInt(minQuorum, 10);
    if ([1, 3, 4].includes(q)) policy.minQuorum = q;
  }
  if (maxStrikes !== undefined) {
    policy.maxStrikes = Math.max(1, Math.min(5, parseInt(maxStrikes, 10) || 3));
    // Re-evaluate ban states against new maxStrikes
    db.students.forEach(s => {
      s.banned = s.strikes >= policy.maxStrikes;
    });
  }
  if (strikeCooldownSec !== undefined) {
    policy.strikeCooldownSec = Math.max(5, Math.min(30, parseInt(strikeCooldownSec, 10) || 10));
  }
  if (strictUmEmail !== undefined) {
    policy.strictUmEmail = Boolean(strictUmEmail);
  }

  // Re-evaluate sessionStatus if quorum was lowered to <= current occupants
  if (db.roomState.activeOccupants.length >= policy.minQuorum && db.roomState.activeOccupants.length > 0) {
    db.roomState.sessionStatus = 'active';
  } else if (db.roomState.activeOccupants.length === 0) {
    db.roomState.sessionStatus = 'available';
  }

  dbHelper.logActivity(
    'POLICY_UPDATED',
    `Room Policy updated: Quorum=${policy.minQuorum}, Max Strikes=${policy.maxStrikes}, Cooldown=${policy.strikeCooldownSec}s.`
  );
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));

  res.json({ success: true, policy, roomState: getEnrichedRoomState(db) });
});

app.post('/api/room/end-session', async (req, res) => {
  const db = dbHelper.getDB();
  endRoomSession(db, 'Ended manually by Librarian');
  dbHelper.logActivity('SESSION_ENDED', 'Room Session ended manually by Librarian.');
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
  dbHelper.broadcastEvent('sessions_update', db.sessionHistory.slice(0, 15));

  res.json({ success: true, roomState: getEnrichedRoomState(db) });
});

app.post('/api/room/reset-strikes', async (req, res) => {
  const db = dbHelper.getDB();
  db.roomState.groupStrikes = 0;
  db.roomState.isBanned = false;
  db.roomState.lastStrikeAt = null;

  db.roomState.activeOccupants.forEach(uid => {
    const student = dbHelper.findStudentByCard(uid);
    if (student) {
      student.strikes = 0;
      student.banned = false;
    }
  });

  dbHelper.logActivity('STRIKES_RESET', 'Room 1 strikes reset to 0 by Librarian.');
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));

  res.json({ success: true, message: 'Strikes reset successfully' });
});

// -------------------------------------------------------------
// 5. RFID Card Tap & Binding Endpoint (Called by ESP32)
// -------------------------------------------------------------
app.post('/api/rfid/tap', async (req, res) => {
  let { cardUid } = req.body;
  if (!cardUid) {
    return res.status(400).json({ error: 'cardUid is required' });
  }
  cardUid = cardUid.toUpperCase().trim();

  const db = dbHelper.getDB();
  const room = db.roomState;
  const maxStrikes = room.policy.maxStrikes || 3;
  const minQuorum = room.policy.minQuorum || 3;
  room.esp32LastSeen = new Date().toISOString();

  // A. Card Binding Mode (Desk pairing — auto-expires after 30s)
  if (getPairingRemainingSec(room) > 0 && room.pairingMode && room.pairingMode.active) {
    const { targetStudentId, targetRequestId } = room.pairingMode;
    let student = dbHelper.findStudentById(targetStudentId);
    const reqRecord = db.registrationRequests.find(r => r.id === targetRequestId);

    if (!student && reqRecord) {
      student = {
        id: reqRecord.studentId,
        name: reqRecord.name,
        email: reqRecord.email,
        program: reqRecord.program,
        year: reqRecord.year,
        cardUid: null,
        strikes: 0,
        banned: false,
        status: 'pending_binding',
        registeredAt: new Date().toISOString()
      };
      db.students.push(student);
    }

    const existingOwner = dbHelper.findStudentByCard(cardUid);
    if (existingOwner && existingOwner.id !== targetStudentId) {
      dbHelper.logActivity('PAIRING_FAILED', `Card ${dbHelper.maskCardUid(cardUid)} already belongs to ${existingOwner.name}`, cardUid);
      return res.json({
        action: 'PAIRING_FAILED',
        error: `Card already assigned to ${existingOwner.name}`,
        cardUid,
        sync: buildEsp32SyncPayload(db)
      });
    }

    if (student) {
      student.cardUid = cardUid;
      student.status = 'active';
      student.strikes = 0;
      student.banned = false;

      if (reqRecord) {
        reqRecord.status = 'bound';
        reqRecord.pairedUid = cardUid;
        reqRecord.boundAt = new Date().toISOString();
      }

      room.pairingMode = { active: false, targetStudentId: null, targetStudentName: null, targetRequestId: null };

      dbHelper.logActivity('CARD_BOUND', `Card ${dbHelper.maskCardUid(cardUid)} paired to ${student.name} (${student.id})`, cardUid, student.name, student.id);
      await dbHelper.saveDB();
      dbHelper.broadcastEvent('card_paired', { student: sanitizeStudent(student), cardUid });
      dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
      dbHelper.broadcastEvent('requests_update', db.registrationRequests);
      dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));

      return res.json({
        action: 'PAIRED',
        studentName: student.name,
        studentId: student.id,
        cardUid,
        sync: buildEsp32SyncPayload(db)
      });
    }
  }

  // B. Standard Room Check-In / Check-Out
  const student = dbHelper.findStudentByCard(cardUid);
  if (!student) {
    dbHelper.logActivity('ACCESS_DENIED', `Unregistered card tap: ${dbHelper.maskCardUid(cardUid)}`, cardUid);
    return res.json({
      action: 'DENIED',
      reason: 'UNREGISTERED_CARD',
      message: 'Card not registered in UM Library system',
      cardUid,
      sync: buildEsp32SyncPayload(db)
    });
  }

  const isInside = room.activeOccupants.includes(cardUid);

  // Banned check
  if (student.banned || student.strikes >= maxStrikes) {
    if (isInside) {
      room.activeOccupants = room.activeOccupants.filter(uid => uid !== cardUid);
      if (room.activeOccupants.length === 0) {
        endRoomSession(db, 'All occupants checked out');
      }
      dbHelper.saveDB();
      dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
      dbHelper.logActivity('ROOM_CHECKOUT', `Banned student ${student.name} checked out.`, cardUid, student.name, student.id);

      return res.json({
        action: 'CHECKOUT',
        studentName: student.name,
        banned: true,
        strikes: student.strikes,
        occupantsCount: room.activeOccupants.length,
        sync: buildEsp32SyncPayload(db)
      });
    }

    dbHelper.logActivity('ENTRY_DENIED', `Banned student ${student.name} attempted entry.`, cardUid, student.name, student.id);
    return res.json({
      action: 'DENIED',
      reason: 'BANNED',
      studentName: student.name,
      strikes: student.strikes,
      message: `Account banned (${student.strikes}/${maxStrikes} strikes). Report to librarian.`,
      sync: buildEsp32SyncPayload(db)
    });
  }

  // CHECK-OUT
  if (isInside) {
    room.activeOccupants = room.activeOccupants.filter(uid => uid !== cardUid);
    if (room.activeOccupants.length === 0) {
      endRoomSession(db, 'All occupants checked out');
      dbHelper.broadcastEvent('sessions_update', db.sessionHistory.slice(0, 15));
    }
    // Note: Per Q9, if session was already 'active', it stays 'active' until last occupant leaves.
    dbHelper.logActivity('ROOM_CHECKOUT', `${student.name} checked out of Room 1.`, cardUid, student.name, student.id);
    await dbHelper.saveDB();
    dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

    return res.json({
      action: 'CHECKOUT',
      studentName: student.name,
      strikes: student.strikes,
      occupantsCount: room.activeOccupants.length,
      sync: buildEsp32SyncPayload(db)
    });
  }

  // Capacity Check
  if (room.activeOccupants.length >= (room.policy.maxCapacity || 8)) {
    dbHelper.logActivity('ENTRY_DENIED', `Room Full — ${student.name} could not check in.`, cardUid, student.name, student.id);
    return res.json({
      action: 'DENIED',
      reason: 'ROOM_FULL',
      studentName: student.name,
      message: 'Collaboration Room is at full capacity',
      sync: buildEsp32SyncPayload(db)
    });
  }

  // CHECK-IN + Quorum Transition
  room.activeOccupants.push(cardUid);
  const count = room.activeOccupants.length;
  let sessionJustActivated = false;

  if (room.sessionStatus !== 'active') {
    if (count >= minQuorum) {
      room.sessionStatus = 'active';
      room.pendingSince = null;
      room.sessionMetrics = {
        startedAt: new Date().toISOString(),
        dbSamplesSum: 0,
        dbSamplesCount: 0,
        peakDecibels: 0
      };
      sessionJustActivated = true;
    } else {
      if (room.sessionStatus !== 'pending' || !room.pendingSince) {
        room.pendingSince = new Date().toISOString();
      }
      room.sessionStatus = 'pending';
    }
  }

  dbHelper.logActivity(
    'ROOM_CHECKIN',
    `${student.name} checked into Room 1 (${count}/${minQuorum} quorum — ${room.sessionStatus.toUpperCase()}).`,
    cardUid,
    student.name,
    student.id
  );
  if (sessionJustActivated) {
    dbHelper.logActivity('SESSION_STARTED', `Room Session activated with ${count} occupants (Quorum ${minQuorum} met).`);
  }
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  return res.json({
    action: 'CHECKIN',
    studentName: student.name,
    strikes: student.strikes,
    occupantsCount: count,
    sessionStatus: room.sessionStatus,
    minQuorum,
    sync: buildEsp32SyncPayload(db)
  });
});

// -------------------------------------------------------------
// 6. Hybrid Auth (Automatic Role Detection: Librarian -> Student)
// -------------------------------------------------------------
app.post('/api/auth/google', async (req, res) => {
  const { email, name, staffInviteCode, studentId, program, year } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });

  const db = dbHelper.getDB();
  const normalizedEmail = email.toLowerCase().trim();
  const invite = (staffInviteCode || '').trim();

  // 1. Existing Librarian account -> route automatically to /admin.html
  const existingLib = dbHelper.findLibrarianByEmail(normalizedEmail);
  if (existingLib) {
    const { passwordHash, ...safeLib } = existingLib;
    return res.json({ success: true, user: { ...safeLib, role: 'librarian' } });
  }

  // 2. Staff Invite Code provided -> register & sign in as Librarian
  if (invite) {
    const expectedCode = db.roomState.policy.staffInviteCode || 'UM-LIB-2026';
    if (invite !== expectedCode) {
      return res.status(403).json({ error: 'Invalid Staff Invite Code.' });
    }
    const librarian = {
      id: `LIB-${Date.now().toString().slice(-4)}`,
      name: name || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      role: 'librarian',
      authProvider: 'google',
      createdAt: new Date().toISOString()
    };
    db.librarians.push(librarian);
    dbHelper.logActivity('LIBRARIAN_REGISTERED', `New librarian ${librarian.name} signed in via Google.`);
    await dbHelper.saveDB();
    return res.json({ success: true, user: librarian });
  }

  // 3. Otherwise -> Student Google Sign-In
  if (db.roomState.policy.strictUmEmail && !normalizedEmail.endsWith('@umindanao.edu.ph')) {
    return res.status(403).json({ error: 'Strict UM Mode is enabled: please sign in with an @umindanao.edu.ph Google account.' });
  }

  let student = dbHelper.findStudentByEmail(normalizedEmail);
  if (!student) {
    student = {
      id: studentId || `UM-${Date.now().toString().slice(-6)}`,
      name: name || normalizedEmail.split('@')[0],
      firstName: '',
      middleName: '',
      lastName: '',
      email: normalizedEmail,
      college: '',
      program: program || '',
      year: year || '',
      cardUid: null,
      strikes: 0,
      banned: false,
      status: 'unregistered',
      onboardingCompleted: false,
      tourCompleted: false,
      authProvider: 'google',
      registeredAt: new Date().toISOString()
    };
    db.students.push(student);
    dbHelper.logActivity('STUDENT_SIGNED_UP', `${student.name} created a Student Profile via Google Sign-In.`, null, student.name, student.id);
    await dbHelper.saveDB();
    dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));
  }

  res.json({ success: true, user: { ...sanitizeStudent(student), role: 'student' } });
});

// Local Registration (Staff Invite Code -> Librarian; otherwise -> Student)
app.post('/api/auth/register', async (req, res) => {
  const { email, password, name, staffInviteCode, studentId, program, year } = req.body;
  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }

  const db = dbHelper.getDB();
  const normalizedEmail = email.toLowerCase().trim();
  const invite = (staffInviteCode || '').trim();

  if (invite) {
    const expectedCode = db.roomState.policy.staffInviteCode || 'UM-LIB-2026';
    if (invite !== expectedCode) {
      return res.status(403).json({ error: 'Invalid Staff Invite Code.' });
    }
    if (dbHelper.findLibrarianByEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'A Librarian account with this email already exists. Please sign in.' });
    }
    const librarian = {
      id: `LIB-${Date.now().toString().slice(-4)}`,
      name: name.trim(),
      email: normalizedEmail,
      role: 'librarian',
      passwordHash: dbHelper.hashPassword(password),
      authProvider: 'local',
      createdAt: new Date().toISOString()
    };
    db.librarians.push(librarian);
    dbHelper.logActivity('LIBRARIAN_REGISTERED', `Librarian ${librarian.name} registered.`);
    await dbHelper.saveDB();
    const { passwordHash, ...safeLib } = librarian;
    return res.json({ success: true, user: { ...safeLib, role: 'librarian' } });
  }

  // Student registration
  if (db.roomState.policy.strictUmEmail && !normalizedEmail.endsWith('@umindanao.edu.ph')) {
    return res.status(400).json({ error: 'Strict UM Mode is enabled: must use an @umindanao.edu.ph email' });
  }
  if (dbHelper.findStudentByEmail(normalizedEmail) || dbHelper.findLibrarianByEmail(normalizedEmail)) {
    return res.status(400).json({ error: 'An account with this email already exists. Please sign in.' });
  }

  const student = {
    id: (studentId || `UM-${Date.now().toString().slice(-6)}`).trim(),
    name: name.trim(),
    firstName: '',
    middleName: '',
    lastName: '',
    email: normalizedEmail,
    college: '',
    program: (program || '').trim(),
    year: (year || '').trim(),
    cardUid: null,
    strikes: 0,
    banned: false,
    status: 'unregistered',
    onboardingCompleted: false,
    tourCompleted: false,
    passwordHash: dbHelper.hashPassword(password),
    authProvider: 'local',
    registeredAt: new Date().toISOString()
  };

  db.students.push(student);
  dbHelper.logActivity('STUDENT_SIGNED_UP', `${student.name} registered a Student Profile.`, null, student.name, student.id);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));

  res.json({ success: true, user: { ...sanitizeStudent(student), role: 'student' } });
});

// Local Login (Automatic role detection: checks librarians first, then students)
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });

  const normalizedEmail = email.toLowerCase().trim();

  // 1. Check Librarians first
  const lib = dbHelper.findLibrarianByEmail(normalizedEmail);
  if (lib) {
    if (lib.passwordHash && lib.passwordHash !== dbHelper.hashPassword(password || '')) {
      return res.status(401).json({ error: 'Incorrect password' });
    }
    const { passwordHash, ...safeLib } = lib;
    return res.json({ success: true, user: { ...safeLib, role: 'librarian' } });
  }

  // 2. Check Students
  const student = dbHelper.findStudentByEmail(normalizedEmail);
  if (student) {
    if (student.passwordHash && student.passwordHash !== dbHelper.hashPassword(password || '')) {
      return res.status(401).json({ error: 'Incorrect password' });
    }
    return res.json({ success: true, user: { ...sanitizeStudent(student), role: 'student' } });
  }

  return res.status(401).json({ error: 'Account not found. Check your email or create an account.' });
});

// -------------------------------------------------------------
// 7. Student Profile & Card Registration Endpoints
// -------------------------------------------------------------
app.get('/api/students/lookup/email', (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'Email parameter required' });
  const student = dbHelper.findStudentByEmail(email);
  if (!student) return res.status(404).json({ error: 'Student not registered yet' });

  const db = dbHelper.getDB();
  const activeRequest = db.registrationRequests.find(
    r => r.email.toLowerCase() === email.toLowerCase() && (r.status === 'pending' || r.status === 'approved')
  ) || null;

  res.json({ ...sanitizeStudent(student), activeRequest });
});

app.get('/api/students/:id/history', (req, res) => {
  const db = dbHelper.getDB();
  const student = dbHelper.findStudentById(req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found' });

  const personalLogs = db.logs.filter(
    l => l.studentId === student.id ||
      (student.cardUid && l.cardUid === student.cardUid) ||
      (l.studentName && l.studentName === student.name)
  ).slice(0, 25);

  const personalSessions = db.sessionHistory.filter(
    ses => ses.participants && ses.participants.some(p => p.id === student.id)
  ).slice(0, 15);

  res.json({
    student: sanitizeStudent(student),
    logs: personalLogs,
    sessions: personalSessions
  });
});

app.get('/api/students/:id', (req, res) => {
  const student = dbHelper.findStudentById(req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found' });
  res.json(sanitizeStudent(student));
});

// Update Student Profile / Onboarding / Tour State
app.put('/api/students/:id/profile', async (req, res) => {
  const db = dbHelper.getDB();
  const { firstName, middleName, lastName, studentId, college, program, year, onboardingCompleted, tourCompleted, email } = req.body;

  let student = dbHelper.findStudentById(req.params.id);
  if (!student && email) {
    student = dbHelper.findStudentByEmail(email);
  }
  if (!student) return res.status(404).json({ error: 'Student not found' });

  const oldId = student.id;
  if (studentId !== undefined) {
    const cleanId = String(studentId).replace(/\D/g, '').slice(0, 6);
    if (!/^[0-9]{6}$/.test(cleanId)) {
      return res.status(400).json({ error: 'UM Student ID must be exactly 6 digits.' });
    }
    const conflict = db.students.find(s => s.id === cleanId && s.email.toLowerCase() !== student.email.toLowerCase());
    if (conflict) {
      return res.status(409).json({ error: 'That 6-digit UM Student ID is already linked to another account.' });
    }
    student.id = cleanId;
    // Keep any pending registration requests in sync if ID changed
    db.registrationRequests.forEach(r => {
      if (r.email && r.email.toLowerCase() === student.email.toLowerCase()) {
        r.studentId = cleanId;
      }
    });
    // Keep logs/history referencing oldId updated
    if (oldId && oldId !== cleanId) {
      db.logs.forEach(l => { if (l.studentId === oldId) l.studentId = cleanId; });
      db.sessionHistory.forEach(ses => {
        if (Array.isArray(ses.participants)) {
          ses.participants.forEach(p => { if (p.id === oldId) p.id = cleanId; });
        }
      });
    }
  }

  if (firstName !== undefined) student.firstName = String(firstName).trim();
  if (middleName !== undefined) student.middleName = String(middleName).trim();
  if (lastName !== undefined) student.lastName = String(lastName).trim();

  if (student.firstName || student.lastName) {
    student.name = [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' ');
  }

  if (college !== undefined) student.college = String(college).trim();
  if (program !== undefined) student.program = String(program).trim();
  if (year !== undefined) student.year = String(year).trim();
  if (onboardingCompleted !== undefined) student.onboardingCompleted = Boolean(onboardingCompleted);
  if (tourCompleted !== undefined) student.tourCompleted = Boolean(tourCompleted);

  await dbHelper.saveDB();
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));

  res.json({ success: true, student: sanitizeStudent(student) });
});

app.post('/api/students/request-registration', async (req, res) => {
  const { studentId, name, email, college, program, year } = req.body;
  if (!studentId || !name || !email) {
    return res.status(400).json({ error: 'Missing required student registration fields' });
  }

  const db = dbHelper.getDB();
  const normalizedEmail = email.toLowerCase().trim();

  if (db.roomState.policy.strictUmEmail && !normalizedEmail.endsWith('@umindanao.edu.ph')) {
    return res.status(400).json({ error: 'Must use an official @umindanao.edu.ph institutional email' });
  }

  const existingStudent = db.students.find(s => s.id === studentId || s.email.toLowerCase() === normalizedEmail);
  if (existingStudent && existingStudent.cardUid) {
    return res.status(400).json({ error: `You already have card ${dbHelper.maskCardUid(existingStudent.cardUid)} linked to your account.` });
  }

  const existingPending = db.registrationRequests.find(
    r => (r.studentId === studentId || r.email.toLowerCase() === normalizedEmail) &&
      (r.status === 'pending' || r.status === 'approved')
  );
  if (existingPending) {
    return res.status(400).json({ error: 'You already have an active registration request in progress. Visit the library desk.' });
  }

  const newRequest = {
    id: `REQ-${Date.now().toString().slice(-4)}`,
    studentId: studentId.trim(),
    name: name.trim(),
    email: normalizedEmail,
    college: (college || 'CCE').trim(),
    program: (program || 'BS Information Technology').trim(),
    year: year || '3rd Year',
    submittedAt: new Date().toISOString(),
    status: 'pending',
    pairedUid: null
  };

  db.registrationRequests.unshift(newRequest);

  if (!existingStudent) {
    db.students.push({
      id: newRequest.studentId,
      name: newRequest.name,
      email: newRequest.email,
      college: newRequest.college,
      program: newRequest.program,
      year: newRequest.year,
      cardUid: null,
      strikes: 0,
      banned: false,
      status: 'pending_binding',
      registeredAt: new Date().toISOString()
    });
  } else {
    existingStudent.id = newRequest.studentId;
    existingStudent.name = newRequest.name;
    existingStudent.college = newRequest.college;
    existingStudent.program = newRequest.program;
    existingStudent.year = newRequest.year;
    existingStudent.status = 'pending_binding';
  }

  dbHelper.logActivity('REGISTRATION_REQUESTED', `New card request from ${newRequest.name} (${newRequest.studentId})`, null, newRequest.name, newRequest.studentId);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('requests_update', db.registrationRequests);
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));

  res.json({ success: true, request: newRequest });
});

// -------------------------------------------------------------
// 8. Librarian Admin Endpoints
// -------------------------------------------------------------
app.get('/api/admin/overview', (req, res) => {
  const db = dbHelper.getDB();
  res.json({
    storageMode: dbHelper.getStorageMode(),
    roomState: getEnrichedRoomState(db),
    noiseProfiles: db.noiseProfiles,
    students: db.students.map(sanitizeStudent),
    requests: db.registrationRequests,
    logs: db.logs,
    sessionHistory: db.sessionHistory
  });
});

app.post('/api/admin/requests/:id/approve', async (req, res) => {
  const db = dbHelper.getDB();
  const request = db.registrationRequests.find(r => r.id === req.params.id);
  if (!request) return res.status(404).json({ error: 'Request not found' });

  request.status = 'approved';
  request.approvedAt = new Date().toISOString();

  dbHelper.logActivity('REQUEST_APPROVED', `Card request for ${request.name} approved by Librarian.`, null, request.name, request.studentId);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('requests_update', db.registrationRequests);

  res.json({ success: true, request });
});

app.post('/api/admin/requests/:id/reject', async (req, res) => {
  const db = dbHelper.getDB();
  const request = db.registrationRequests.find(r => r.id === req.params.id);
  if (!request) return res.status(404).json({ error: 'Request not found' });

  request.status = 'rejected';
  request.rejectedAt = new Date().toISOString();

  dbHelper.logActivity('REQUEST_REJECTED', `Card request for ${request.name} rejected.`, null, request.name, request.studentId);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('requests_update', db.registrationRequests);

  res.json({ success: true, request });
});

app.post('/api/admin/requests/:id/start-pairing', async (req, res) => {
  const db = dbHelper.getDB();
  const request = db.registrationRequests.find(r => r.id === req.params.id);
  if (!request) return res.status(404).json({ error: 'Request not found' });

  if (request.status === 'pending') {
    request.status = 'approved';
    request.approvedAt = new Date().toISOString();
  }

  const nowMs = Date.now();
  db.roomState.pairingMode = {
    active: true,
    targetStudentId: request.studentId,
    targetStudentName: request.name,
    targetRequestId: request.id,
    startedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + 30000).toISOString()
  };

  dbHelper.logActivity('PAIRING_STARTED', `Binding Tap active (30s) for ${request.name}. Tap RFID card now.`, null, request.name, request.studentId);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('requests_update', db.registrationRequests);
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({ success: true, pairingMode: db.roomState.pairingMode, pairingRemainingSec: 30 });
});

app.post('/api/admin/extend-pairing', async (req, res) => {
  const db = dbHelper.getDB();
  const pm = db.roomState.pairingMode;
  if (!pm || !pm.active) {
    return res.status(400).json({ error: 'No active Binding Tap session to extend.' });
  }
  pm.expiresAt = new Date(Date.now() + 30000).toISOString();
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
  res.json({ success: true, pairingMode: pm, pairingRemainingSec: 30 });
});

app.post('/api/admin/cancel-pairing', async (req, res) => {
  const db = dbHelper.getDB();
  db.roomState.pairingMode = { active: false, targetStudentId: null, targetStudentName: null, targetRequestId: null, expiresAt: null };

  dbHelper.logActivity('PAIRING_CANCELLED', 'Binding Tap cancelled by Librarian.');
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({ success: true });
});

// Unlink physical RFID card from student (frees card for re-binding)
app.post('/api/admin/students/:id/unlink-card', async (req, res) => {
  const db = dbHelper.getDB();
  const student = dbHelper.findStudentById(req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found' });

  const oldUid = student.cardUid;
  student.cardUid = null;
  student.status = 'unregistered';

  if (oldUid) {
    db.roomState.activeOccupants = db.roomState.activeOccupants.filter(u => u !== oldUid);
    if (db.roomState.activeOccupants.length === 0) {
      endRoomSession(db, 'Occupant card unlinked by Librarian');
    }
  }
  db.registrationRequests.forEach(r => {
    if (r.studentId === student.id && r.status === 'bound') {
      r.status = 'unlinked';
    }
  });

  dbHelper.logActivity(
    'CARD_UNLINKED',
    `RFID card ${oldUid ? dbHelper.maskCardUid(oldUid) : ''} unlinked from ${student.name} (${student.id}).`,
    oldUid,
    student.name,
    student.id
  );
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
  res.json({ success: true, student: sanitizeStudent(student) });
});

// Remove student account completely
app.delete('/api/admin/students/:id', async (req, res) => {
  const db = dbHelper.getDB();
  const idx = db.students.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Student not found' });

  const [removed] = db.students.splice(idx, 1);
  if (removed.cardUid) {
    db.roomState.activeOccupants = db.roomState.activeOccupants.filter(u => u !== removed.cardUid);
    if (db.roomState.activeOccupants.length === 0) {
      endRoomSession(db, 'Occupant removed by Librarian');
    }
  }
  db.registrationRequests = db.registrationRequests.filter(
    r => r.studentId !== removed.id && (r.email || '').toLowerCase() !== (removed.email || '').toLowerCase()
  );

  dbHelper.logActivity('STUDENT_REMOVED', `Student ${removed.name} (${removed.id}) removed by Librarian.`, removed.cardUid, removed.name, removed.id);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));
  dbHelper.broadcastEvent('requests_update', db.registrationRequests);
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
  res.json({ success: true });
});

// Manual per-student strike adjustment (+1, -1, or explicit count)
app.post('/api/admin/students/:id/strikes', async (req, res) => {
  const db = dbHelper.getDB();
  const student = dbHelper.findStudentById(req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found' });

  const maxStrikes = db.roomState.policy.maxStrikes || 3;
  const { delta, strikes } = req.body;

  if (strikes !== undefined) {
    student.strikes = Math.max(0, Math.min(maxStrikes, parseInt(strikes, 10) || 0));
  } else if (delta !== undefined) {
    student.strikes = Math.max(0, Math.min(maxStrikes, student.strikes + parseInt(delta, 10)));
  }

  student.banned = student.strikes >= maxStrikes;

  dbHelper.logActivity(
    'STUDENT_STRIKES_ADJUSTED',
    `Librarian set ${student.name}'s strikes to ${student.strikes}/${maxStrikes}${student.banned ? ' (BANNED)' : ''}.`,
    student.cardUid,
    student.name,
    student.id
  );
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({ success: true, student: sanitizeStudent(student) });
});

// Backward-compatible reset-strikes endpoint
app.post('/api/admin/students/:id/reset-strikes', async (req, res) => {
  const db = dbHelper.getDB();
  const student = dbHelper.findStudentById(req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found' });

  student.strikes = 0;
  student.banned = false;

  dbHelper.logActivity('STUDENT_STRIKES_FORGIVEN', `Strikes forgiven & account unbanned for ${student.name}.`, student.cardUid, student.name, student.id);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));

  res.json({ success: true, student: sanitizeStudent(student) });
});

// Librarian adds or updates a feedback note on a completed Room Session
app.post('/api/admin/sessions/:id/note', async (req, res) => {
  const db = dbHelper.getDB();
  const session = db.sessionHistory.find(s => s.id === req.params.id);
  if (!session) return res.status(404).json({ error: 'Session record not found' });

  session.librarianNote = String(req.body.note || '').trim();
  dbHelper.logActivity('SESSION_NOTE_UPDATED', `Librarian updated feedback note on session ${session.id}.`);
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('sessions_update', db.sessionHistory.slice(0, 15));

  res.json({ success: true, session });
});

// Reset demo state cleanly between exhibit judges (keeps registered students & Noise Profiles)
app.post('/api/admin/reset-demo', async (req, res) => {
  const db = dbHelper.getDB();
  db.roomState.activeOccupants = [];
  db.roomState.groupStrikes = 0;
  db.roomState.isBanned = false;
  db.roomState.sessionStatus = 'available';
  db.roomState.lastStrikeAt = null;
  db.roomState.pairingMode = { active: false, targetStudentId: null, targetStudentName: null, targetRequestId: null };

  db.students.forEach(s => {
    s.strikes = 0;
    s.banned = false;
  });

  db.logs = [];
  dbHelper.logActivity('DEMO_RESET', 'System reset cleanly for exhibit demonstration.');
  await dbHelper.saveDB();
  dbHelper.broadcastEvent('room_update', getEnrichedRoomState(db));
  dbHelper.broadcastEvent('students_update', db.students.map(sanitizeStudent));

  res.json({ success: true });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(` UM IoT Library System Backend running on port ${PORT}`);
    console.log(` Storage: ${dbHelper.getStorageMode()}`);
    console.log(` Local:   http://localhost:${PORT}`);
    console.log(`=======================================================`);
  });
}

module.exports = app;
