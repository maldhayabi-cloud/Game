import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import type { MatchSettings, GameMode } from './shared/types.ts';
import {
  claimInitialAdminPasscode,
  getAdminAuthStatus,
  issueAdminToken,
  verifyAdminPasscode,
  verifyAdminToken,
} from './server/auth.ts';
import {
  approvePairing,
  createRoom,
  executeRefereeCommand,
  getRoom,
  handleDisplayImageError,
  handleDisplayImageReady,
  loadRoomsSnapshot,
  refreshPairToken,
  requestPairing,
  serializePublicState,
  serializeRefereeState,
  setDeviceConnection,
  startGameLoop,
  subscribeRoom,
} from './server/gameEngine.ts';
import {
  createAdminQuestion,
  deleteAdminQuestion,
  getAdminQuestions,
  getCategoriesSummary,
  getSourceCredits,
  loadQuestionBank,
  resolveMediaFileByOpaque,
  saveUploadedMedia,
  updateAdminQuestion,
} from './server/questionBank.ts';

const PORT = 3000;

loadQuestionBank();
loadRoomsSnapshot();
startGameLoop();

const app = express();
app.use(express.json({ limit: '8mb' }));

// Serve verified local assets (e.g. for /sources and /admin)
app.use('/assets', express.static(path.resolve(process.cwd(), 'public', 'assets')));

// Opaque media endpoint for active gameplay (never reveals answer or category in URL)
app.get('/api/m/:opaqueId', (req, res) => {
  const resolved = resolveMediaFileByOpaque(req.params.opaqueId);
  if (!resolved) {
    res.status(404).end();
    return;
  }
  const mimeMap: Record<string, string> = {
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
  };
  res.setHeader('Content-Type', mimeMap[resolved.ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(resolved.absPath);
});

app.get('/api/categories', (_req, res) => {
  res.json({ categories: getCategoriesSummary() });
});

app.get('/api/sources', (_req, res) => {
  res.json({ sources: getSourceCredits() });
});

// Create room
app.post('/api/rooms', (req, res) => {
  const body = req.body as { settings?: MatchSettings; mode?: GameMode };
  if (!body?.settings || !Array.isArray(body.settings.selectedCategories) || body.settings.selectedCategories.length === 0) {
    res.status(400).json({ error: 'يرجى اختيار تصنيف واحد على الأقل.' });
    return;
  }
  const categories = getCategoriesSummary();
  const validCatIds = new Set(categories.filter(c => c.approvedCount > 0).map(c => c.id));
  const selected = body.settings.selectedCategories.filter(id => validCatIds.has(id));
  if (selected.length === 0) {
    res.status(400).json({ error: 'التصنيفات المختارة لا تحتوي على أسئلة جاهزة.' });
    return;
  }

  const mode: GameMode = body.mode === 'trial' ? 'trial' : 'live';
  const cleanSettings: MatchSettings = {
    team1: {
      id: 1,
      name: (body.settings.team1?.name || 'الفريق الأول').trim().slice(0, 28) || 'الفريق الأول',
      color: body.settings.team1?.color || '#8B5CF6',
    },
    team2: {
      id: 2,
      name: (body.settings.team2?.name || 'الفريق الثاني').trim().slice(0, 28) || 'الفريق الثاني',
      color: body.settings.team2?.color || '#06B6D4',
    },
    initialTimeSec: [30, 45, 60, 90].includes(body.settings.initialTimeSec) ? body.settings.initialTimeSec : 45,
    skipPenaltySec: Math.min(15, Math.max(0, Number(body.settings.skipPenaltySec ?? 3))),
    totalRounds: [1, 3, 5].includes(body.settings.totalRounds) ? body.settings.totalRounds : 3,
    difficulty: ['easy', 'medium', 'hard'].includes(body.settings.difficulty) ? body.settings.difficulty : 'medium',
    selectedCategories: selected,
    soundEnabled: body.settings.soundEnabled !== false,
    reducedMotion: Boolean(body.settings.reducedMotion),
  };

  const created = createRoom(cleanSettings, mode);
  res.json({
    roomCode: created.room.roomCode,
    hostSecret: created.hostSecret,
    pairToken: created.pairToken,
    refereeToken: created.refereeToken,
    publicState: serializePublicState(created.room),
  });
});

app.get('/api/rooms/:code/public', (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) {
    res.status(404).json({ error: 'الغرفة غير موجودة.' });
    return;
  }
  res.json({ state: serializePublicState(room) });
});

app.post('/api/rooms/:code/pair/request', (req, res) => {
  const { pairToken, deviceLabel } = req.body || {};
  const result = requestPairing(req.params.code, String(pairToken || ''), String(deviceLabel || ''));
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/rooms/:code/pair/approve', (req, res) => {
  const { hostSecret, requestId, approve } = req.body || {};
  const result = approvePairing(req.params.code, String(hostSecret || ''), String(requestId || ''), Boolean(approve));
  if (!result.ok) {
    res.status(403).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/rooms/:code/pair/refresh', (req, res) => {
  const { hostSecret } = req.body || {};
  const result = refreshPairToken(req.params.code, String(hostSecret || ''));
  if (!result.ok) {
    res.status(403).json({ error: result.error });
    return;
  }
  res.json({ pairToken: result.pairToken });
});

app.post('/api/rooms/:code/action', (req, res) => {
  const auth = req.headers.authorization;
  const token = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const result = executeRefereeCommand(req.params.code, token, req.body);
  if (!result.ok) {
    res.status(403).json({ error: result.error });
    return;
  }
  res.json(result);
});

// Admin auth & management endpoints
app.get('/api/admin/status', (_req, res) => {
  res.json(getAdminAuthStatus());
});

app.post('/api/admin/bootstrap', (req, res) => {
  const { passcode } = req.body || {};
  const result = claimInitialAdminPasscode(String(passcode || ''));
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ token: result.token });
});

app.post('/api/admin/login', (req, res) => {
  const { passcode } = req.body || {};
  if (!verifyAdminPasscode(String(passcode || ''))) {
    res.status(401).json({ error: 'رمز الإدارة غير صحيح.' });
    return;
  }
  res.json({ token: issueAdminToken() });
});

app.get('/api/admin/questions', (req, res) => {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'غير مصرح.' });
    return;
  }
  res.json(getAdminQuestions());
});

app.post('/api/admin/questions', (req, res) => {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'غير مصرح.' });
    return;
  }
  const body = req.body;
  if (!body?.categoryId || !body?.questionText || !body?.answer) {
    res.status(400).json({ error: 'يرجى تعبئة الحقول الأساسية.' });
    return;
  }
  const created = createAdminQuestion({
    categoryId: String(body.categoryId),
    difficulty: ['easy', 'medium', 'hard'].includes(body.difficulty) ? body.difficulty : 'medium',
    questionText: String(body.questionText).trim(),
    imagePath: String(body.imagePath || ''),
    answer: String(body.answer).trim(),
    acceptedAnswers: Array.isArray(body.acceptedAnswers) ? body.acceptedAnswers.map(String) : [],
    refereeNote: String(body.refereeNote || '').trim(),
    sourceTitle: String(body.sourceTitle || '').trim(),
    sourceUrl: String(body.sourceUrl || '').trim(),
    author: String(body.author || '').trim(),
    license: String(body.license || '').trim(),
    attributionRequired: Boolean(body.attributionRequired),
    reviewStatus: body.imagePath ? (body.reviewStatus || 'approved') : 'needs_image',
    hasTextInLogo: Boolean(body.hasTextInLogo),
  });
  res.json({ question: created });
});

app.patch('/api/admin/questions/:id', (req, res) => {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'غير مصرح.' });
    return;
  }
  const updated = updateAdminQuestion(req.params.id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: 'السؤال غير موجود.' });
    return;
  }
  res.json({ question: updated });
});

app.delete('/api/admin/questions/:id', (req, res) => {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'غير مصرح.' });
    return;
  }
  const ok = deleteAdminQuestion(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'السؤال غير موجود.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/admin/upload', (req, res) => {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'غير مصرح.' });
    return;
  }
  try {
    const { dataUrl, questionId } = req.body || {};
    const result = saveUploadedMedia(String(dataUrl || ''), String(questionId || 'new'));
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'فشل رفع الصورة.' });
  }
});

// HTTP + WebSocket Server
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface ClientMeta {
  roomCode: string;
  role: 'display' | 'referee' | 'trial' | 'pairing_waiter';
  token?: string;
  requestId?: string;
  unsubscribe?: () => void;
}

const clients = new Map<WebSocket, ClientMeta>();

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function pushRoomStateToSocket(ws: WebSocket, meta: ClientMeta): void {
  const room = getRoom(meta.roomCode);
  if (!room) {
    sendJson(ws, { type: 'error', message: 'الغرفة غير موجودة.' });
    return;
  }
  if (meta.role === 'trial' && meta.token && (room.hostSecret === meta.token || room.refereeToken === meta.token)) {
    sendJson(ws, { type: 'state', state: serializeRefereeState(room), role: 'trial' });
    return;
  }
  if (meta.role === 'referee') {
    if (meta.token && room.refereeToken === meta.token) {
      sendJson(ws, { type: 'state', state: serializeRefereeState(room), role: 'referee' });
      return;
    }
    sendJson(ws, { type: 'unauthorized' });
    return;
  }
  if (meta.role === 'pairing_waiter') {
    // Waiter does not receive answers until approved and given refereeToken
    if (room.refereeToken && room.pendingPairRequest === null && meta.requestId) {
      // Check if this waiter was just approved!
      sendJson(ws, { type: 'pair_status', approved: true, refereeToken: room.refereeToken });
    } else if (room.pendingPairRequest === null && !room.refereeToken) {
      sendJson(ws, { type: 'pair_status', approved: false, rejected: true });
    }
    return;
  }
  // Display always receives ONLY sanitized PublicRoomState (never answers!)
  sendJson(ws, { type: 'state', state: serializePublicState(room), role: 'display' });
}

// Track active room WebSocket clients

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'join') {
        const roomCode = String(msg.roomCode || '').toUpperCase();
        const room = getRoom(roomCode);
        if (!room) {
          sendJson(ws, { type: 'error', message: 'الغرفة غير موجودة أو انتهت صلاحيتها.' });
          return;
        }
        const role = msg.role as ClientMeta['role'];
        const prev = clients.get(ws);
        prev?.unsubscribe?.();

        if (role === 'pairing_waiter') {
          const requestId = String(msg.requestId || '');
          const meta: ClientMeta = { roomCode, role: 'pairing_waiter', requestId };
          meta.unsubscribe = subscribeRoom(roomCode, () => {
            const r = getRoom(roomCode);
            if (!r) return;
            if (meta.role === 'referee') {
              pushRoomStateToSocket(ws, meta);
              return;
            }
            if (r.lastApprovedRequestId === requestId && r.refereeToken) {
              const token = r.refereeToken;
              meta.role = 'referee';
              meta.token = token;
              sendJson(ws, { type: 'pair_approved', refereeToken: token, state: serializeRefereeState(r) });
              if (!r.refereeConnected) {
                setDeviceConnection(roomCode, 'referee', true);
              }
            } else if (r.lastRejectedRequestId === requestId) {
              sendJson(ws, { type: 'pair_rejected' });
            } else if (r.pendingPairRequest?.requestId === requestId) {
              sendJson(ws, { type: 'pair_pending' });
            }
          });
          clients.set(ws, meta);
          // Immediately check in case approval already happened before WS connected
          if (room.lastApprovedRequestId === requestId && room.refereeToken) {
            meta.role = 'referee';
            meta.token = room.refereeToken;
            sendJson(ws, { type: 'pair_approved', refereeToken: room.refereeToken, state: serializeRefereeState(room) });
            if (!room.refereeConnected) {
              setDeviceConnection(roomCode, 'referee', true);
            }
          } else {
            sendJson(ws, { type: 'pair_pending' });
          }
          return;
        }

        if (role === 'referee') {
          const token = String(msg.refereeToken || '');
          if (!room.refereeToken || room.refereeToken !== token) {
            sendJson(ws, { type: 'unauthorized' });
            return;
          }
          const meta: ClientMeta = { roomCode, role: 'referee', token };
          meta.unsubscribe = subscribeRoom(roomCode, () => pushRoomStateToSocket(ws, meta));
          clients.set(ws, meta);
          setDeviceConnection(roomCode, 'referee', true);
          pushRoomStateToSocket(ws, meta);
          return;
        }

        if (role === 'trial') {
          const token = String(msg.token || '');
          if (room.mode !== 'trial' || (room.hostSecret !== token && room.refereeToken !== token)) {
            sendJson(ws, { type: 'unauthorized' });
            return;
          }
          const meta: ClientMeta = { roomCode, role: 'trial', token };
          meta.unsubscribe = subscribeRoom(roomCode, () => pushRoomStateToSocket(ws, meta));
          clients.set(ws, meta);
          setDeviceConnection(roomCode, 'trial', true);
          pushRoomStateToSocket(ws, meta);
          return;
        }

        // Default: display
        const meta: ClientMeta = { roomCode, role: 'display', token: msg.hostSecret };
        meta.unsubscribe = subscribeRoom(roomCode, () => pushRoomStateToSocket(ws, meta));
        clients.set(ws, meta);
        setDeviceConnection(roomCode, 'display', true);
        pushRoomStateToSocket(ws, meta);
        return;
      }

      const meta = clients.get(ws);
      if (!meta) return;

      if (msg.type === 'image_ready') {
        if (meta.role === 'display' || meta.role === 'trial') {
          handleDisplayImageReady(meta.roomCode, String(msg.questionId || ''), Number(msg.stateVersion || 0));
        }
        return;
      }

      if (msg.type === 'image_error') {
        if (meta.role === 'display' || meta.role === 'trial') {
          handleDisplayImageError(meta.roomCode, String(msg.questionId || ''), Number(msg.stateVersion || 0));
        }
        return;
      }

      if (msg.type === 'command') {
        if ((meta.role === 'referee' || meta.role === 'trial') && meta.token) {
          const result = executeRefereeCommand(meta.roomCode, meta.token, msg.payload);
          sendJson(ws, { type: 'command_ack', commandId: msg.payload?.commandId, ...result });
        } else {
          sendJson(ws, { type: 'error', message: 'غير مصرح بإرسال أوامر الحكم.' });
        }
        return;
      }

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong', serverTimestamp: Date.now() });
      }
    } catch {
      // Ignore malformed message
    }
  });

  ws.on('close', () => {
    const meta = clients.get(ws);
    if (meta) {
      meta.unsubscribe?.();
      clients.delete(ws);
      if (meta.role === 'display' || meta.role === 'referee' || meta.role === 'trial') {
        // Check if another socket for same room & role is still open
        const stillOpen = [...clients.values()].some(
          c => c.roomCode === meta.roomCode && c.role === meta.role,
        );
        if (!stillOpen) {
          setDeviceConnection(meta.roomCode, meta.role, false);
        }
      }
    }
  });
});

// Vite dev middleware OR production static files
if (process.env.NODE_ENV !== 'production') {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  const distDir = path.resolve(process.cwd(), 'dist');
  app.use(express.static(distDir));
  app.get('/{*path}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Shoofha game server listening on http://0.0.0.0:${PORT}`);
});
