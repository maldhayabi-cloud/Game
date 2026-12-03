import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  GameMode,
  GamePhase,
  MatchSettings,
  PauseReason,
  PendingPairRequest,
  PublicRoomState,
  QuestionRecord,
  RefereeRoomState,
  RoundSummary,
  WheelSpinState,
} from '../shared/types.ts';
import {
  getCategoryName,
  getOpaqueMediaUrl,
  getPlayableQuestionsForCategory,
} from './questionBank.ts';

const ROOMS_SNAPSHOT_PATH = path.resolve(process.cwd(), 'data', 'rooms_snapshot.json');

export interface InternalRoom {
  roomCode: string;
  mode: GameMode;
  phase: GamePhase;
  pauseReason: PauseReason;
  stateVersion: number;
  settings: MatchSettings;
  hostSecret: string;
  pairToken: string | null;
  refereeToken: string | null;
  pendingPairRequest: PendingPairRequest | null;
  lastApprovedRequestId: string | null;
  lastRejectedRequestId: string | null;
  currentRound: number;
  startingTeam: 1 | 2;
  activeTeam: 1 | 2;
  team1RemainingMs: number;
  team2RemainingMs: number;
  lastTickAt: number | null;
  roundsWon: { 1: number; 2: number };
  roundHistory: RoundSummary[];
  currentCategoryId: string | null;
  wheelSpin: WheelSpinState | null;
  currentQuestion: QuestionRecord | null;
  categoryQueues: Record<string, QuestionRecord[]>;
  usedQuestionIds: string[];
  processedCommandIds: string[];
  displayConnected: boolean;
  refereeConnected: boolean;
  lastEventType: PublicRoomState['lastEventType'];
  lastEventTimestamp: number;
  createdAt: number;
  updatedAt: number;
}

const rooms = new Map<string, InternalRoom>();
const roomListeners = new Map<string, Set<() => void>>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function generateToken(bytes = 18): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function persistRooms(): void {
  try {
    const cutoff = Date.now() - 1000 * 60 * 60 * 6; // Keep last 6h
    const arr = [...rooms.values()].filter(r => r.updatedAt > cutoff);
    fs.mkdirSync(path.dirname(ROOMS_SNAPSHOT_PATH), { recursive: true });
    fs.writeFileSync(ROOMS_SNAPSHOT_PATH, JSON.stringify(arr), 'utf8');
  } catch {
    // Non-fatal
  }
}

export function loadRoomsSnapshot(): void {
  try {
    if (!fs.existsSync(ROOMS_SNAPSHOT_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(ROOMS_SNAPSHOT_PATH, 'utf8')) as InternalRoom[];
    const now = Date.now();
    for (const r of raw) {
      if (now - r.updatedAt > 1000 * 60 * 60 * 6) continue;
      // On server restart, freeze any previously running timer safely
      if (r.phase === 'PLAYING' || r.phase === 'QUESTION_LOADING') {
        r.phase = 'PAUSED';
        r.pauseReason = 'CONNECTION_LOST';
        r.lastTickAt = null;
      }
      r.displayConnected = false;
      r.refereeConnected = false;
      rooms.set(r.roomCode, r);
    }
  } catch {
    // Ignore corrupt snapshot
  }
}

export function subscribeRoom(roomCode: string, cb: () => void): () => void {
  let set = roomListeners.get(roomCode);
  if (!set) {
    set = new Set();
    roomListeners.set(roomCode, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
  };
}

function notifyRoom(room: InternalRoom): void {
  room.updatedAt = Date.now();
  persistRooms();
  const set = roomListeners.get(room.roomCode);
  if (set) {
    for (const cb of set) cb();
  }
}

function buildQueues(settings: MatchSettings, usedIds: Set<string>): Record<string, QuestionRecord[]> {
  const queues: Record<string, QuestionRecord[]> = {};
  for (const catId of settings.selectedCategories) {
    queues[catId] = getPlayableQuestionsForCategory(catId, settings.difficulty, usedIds);
  }
  return queues;
}

function getAvailableCategoryIds(room: InternalRoom): string[] {
  return room.settings.selectedCategories.filter(catId => (room.categoryQueues[catId]?.length || 0) > 0);
}

function syncActiveClock(room: InternalRoom, now = Date.now()): void {
  if (room.phase !== 'PLAYING' || room.lastTickAt === null) return;
  const elapsed = Math.max(0, now - room.lastTickAt);
  room.lastTickAt = now;
  if (room.activeTeam === 1) {
    room.team1RemainingMs = Math.max(0, room.team1RemainingMs - elapsed);
  } else {
    room.team2RemainingMs = Math.max(0, room.team2RemainingMs - elapsed);
  }
}

function endRound(room: InternalRoom, endedBy: RoundSummary['endedBy']): void {
  const winnerTeam: 1 | 2 = room.activeTeam === 1 ? 2 : 1;
  if (room.activeTeam === 1) room.team1RemainingMs = 0;
  else room.team2RemainingMs = 0;
  room.lastTickAt = null;
  room.roundsWon[winnerTeam] += 1;

  room.roundHistory.push({
    roundNumber: room.currentRound,
    categoryId: room.currentCategoryId || room.settings.selectedCategories[0],
    categoryNameAr: getCategoryName(room.currentCategoryId || room.settings.selectedCategories[0]),
    winnerTeam,
    team1RemainingMs: room.team1RemainingMs,
    team2RemainingMs: room.team2RemainingMs,
    endedBy,
  });

  const neededWins = Math.ceil(room.settings.totalRounds / 2);
  if (room.roundsWon[winnerTeam] >= neededWins || room.currentRound >= room.settings.totalRounds) {
    room.phase = 'MATCH_OVER';
    room.lastEventType = 'match_end';
  } else {
    room.phase = 'ROUND_OVER';
    room.lastEventType = 'round_end';
  }
  room.lastEventTimestamp = Date.now();
  room.stateVersion += 1;
}

function drawNextQuestion(room: InternalRoom): boolean {
  const catId = room.currentCategoryId;
  if (!catId) return false;
  const queue = room.categoryQueues[catId] || [];
  const usedSet = new Set(room.usedQuestionIds);
  while (queue.length > 0) {
    const next = queue.shift()!;
    if (!usedSet.has(next.id)) {
      room.currentQuestion = next;
      room.usedQuestionIds.push(next.id);
      return true;
    }
  }
  room.currentQuestion = null;
  return false;
}

function startRoundCategoryFlow(room: InternalRoom): void {
  const available = getAvailableCategoryIds(room);
  if (available.length === 0) {
    room.phase = 'PAUSED';
    room.pauseReason = 'CATEGORY_EMPTY';
    room.lastTickAt = null;
    room.stateVersion += 1;
    return;
  }

  if (available.length === 1) {
    room.currentCategoryId = available[0];
    room.wheelSpin = null;
    room.phase = 'READY';
    room.stateVersion += 1;
    return;
  }

  // Multiple categories: server determines target first, then syncs wheel animation
  const targetIdx = crypto.randomInt(0, available.length);
  const targetCategoryId = available[targetIdx];
  room.currentCategoryId = targetCategoryId;
  room.wheelSpin = {
    availableCategoryIds: available,
    targetCategoryId,
    spinStartedAt: Date.now(),
    spinDurationMs: room.settings.reducedMotion ? 400 : 3400,
  };
  room.phase = 'WHEEL_SPINNING';
  room.stateVersion += 1;
}

export function createRoom(settings: MatchSettings, mode: GameMode): {
  room: InternalRoom;
  hostSecret: string;
  pairToken: string | null;
  refereeToken: string | null;
} {
  const roomCode = generateRoomCode();
  const hostSecret = generateToken(20);
  const pairToken = mode === 'live' ? generateToken(16) : null;
  const refereeToken = mode === 'trial' ? generateToken(20) : null;
  const initialMs = settings.initialTimeSec * 1000;
  const usedSet = new Set<string>();

  const room: InternalRoom = {
    roomCode,
    mode,
    phase: mode === 'trial' ? 'READY' : 'WAITING_FOR_REFEREE',
    pauseReason: null,
    stateVersion: 1,
    settings,
    hostSecret,
    pairToken,
    refereeToken,
    pendingPairRequest: null,
    lastApprovedRequestId: null,
    lastRejectedRequestId: null,
    currentRound: 1,
    startingTeam: 1,
    activeTeam: 1,
    team1RemainingMs: initialMs,
    team2RemainingMs: initialMs,
    lastTickAt: null,
    roundsWon: { 1: 0, 2: 0 },
    roundHistory: [],
    currentCategoryId: null,
    wheelSpin: null,
    currentQuestion: null,
    categoryQueues: buildQueues(settings, usedSet),
    usedQuestionIds: [],
    processedCommandIds: [],
    displayConnected: mode === 'trial',
    refereeConnected: mode === 'trial',
    lastEventType: null,
    lastEventTimestamp: Date.now(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  if (mode === 'trial') {
    startRoundCategoryFlow(room);
  }

  rooms.set(roomCode, room);
  persistRooms();
  return { room, hostSecret, pairToken, refereeToken };
}

export function getRoom(roomCode: string): InternalRoom | undefined {
  return rooms.get(roomCode.toUpperCase());
}

export function requestPairing(roomCode: string, pairToken: string, deviceLabel: string): {
  ok: boolean;
  error?: string;
  requestId?: string;
} {
  const room = getRoom(roomCode);
  if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
  if (room.mode === 'trial') return { ok: false, error: 'هذه الغرفة في وضع التجربة على جهاز واحد.' };
  if (!room.pairToken || room.pairToken !== pairToken) {
    return { ok: false, error: 'رمز الاقتران غير صالح أو منتهي الصلاحية. اطلب تحديث الرمز من الشاشة.' };
  }
  const requestId = generateToken(12);
  room.pendingPairRequest = {
    requestId,
    deviceLabel: (deviceLabel || 'هاتف الحكم').slice(0, 60),
    requestedAt: Date.now(),
  };
  room.stateVersion += 1;
  notifyRoom(room);
  return { ok: true, requestId };
}

export function approvePairing(
  roomCode: string,
  hostSecret: string,
  requestId: string,
  approve: boolean,
): { ok: boolean; refereeToken?: string; error?: string } {
  const room = getRoom(roomCode);
  if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
  if (room.hostSecret !== hostSecret) return { ok: false, error: 'غير مصرح.' };
  if (!room.pendingPairRequest || room.pendingPairRequest.requestId !== requestId) {
    return { ok: false, error: 'لا يوجد طلب ربط مطابق.' };
  }

  room.pendingPairRequest = null;
  if (!approve) {
    room.lastRejectedRequestId = requestId;
    room.stateVersion += 1;
    notifyRoom(room);
    return { ok: true };
  }

  // Consume one-time pair token and issue exclusive refereeToken
  room.pairToken = null;
  room.refereeToken = generateToken(24);
  room.lastApprovedRequestId = requestId;
  room.lastRejectedRequestId = null;
  room.refereeConnected = true;
  if (room.phase === 'WAITING_FOR_REFEREE') {
    startRoundCategoryFlow(room);
  }
  notifyRoom(room);
  return { ok: true, refereeToken: room.refereeToken };
}

export function refreshPairToken(roomCode: string, hostSecret: string): { ok: boolean; pairToken?: string; error?: string } {
  const room = getRoom(roomCode);
  if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
  if (room.hostSecret !== hostSecret) return { ok: false, error: 'غير مصرح.' };
  room.pairToken = generateToken(16);
  room.pendingPairRequest = null;
  room.lastApprovedRequestId = null;
  room.lastRejectedRequestId = null;
  room.refereeToken = null;
  room.refereeConnected = false;
  room.stateVersion += 1;
  notifyRoom(room);
  return { ok: true, pairToken: room.pairToken };
}

export function setDeviceConnection(
  roomCode: string,
  role: 'display' | 'referee' | 'trial',
  connected: boolean,
): void {
  const room = getRoom(roomCode);
  if (!room) return;
  if (role === 'trial') {
    room.displayConnected = connected;
    room.refereeConnected = connected;
  } else if (role === 'display') {
    room.displayConnected = connected;
  } else if (role === 'referee') {
    room.refereeConnected = connected;
  }

  // Auto-pause active play if either device drops in live mode
  if (!connected && room.mode === 'live' && (room.phase === 'PLAYING' || room.phase === 'QUESTION_LOADING')) {
    syncActiveClock(room);
    room.phase = 'PAUSED';
    room.pauseReason = 'CONNECTION_LOST';
    room.lastTickAt = null;
    room.stateVersion += 1;
  }
  notifyRoom(room);
}

export function handleDisplayImageReady(
  roomCode: string,
  questionId: string,
  stateVersion: number,
): boolean {
  const room = getRoom(roomCode);
  if (!room) return false;
  if (room.phase !== 'QUESTION_LOADING') return false;
  if (!room.currentQuestion || room.currentQuestion.id !== questionId) return false;
  if (room.stateVersion !== stateVersion) return false;

  room.phase = 'PLAYING';
  room.lastTickAt = Date.now();
  room.stateVersion += 1;
  notifyRoom(room);
  return true;
}

export function handleDisplayImageError(
  roomCode: string,
  questionId: string,
  stateVersion: number,
): boolean {
  const room = getRoom(roomCode);
  if (!room) return false;
  if (room.phase !== 'QUESTION_LOADING' && room.phase !== 'PLAYING') return false;
  if (!room.currentQuestion || room.currentQuestion.id !== questionId) return false;
  if (room.stateVersion !== stateVersion) return false;

  // Replace broken image without deducting any team time
  room.lastTickAt = null;
  if (drawNextQuestion(room)) {
    room.phase = 'QUESTION_LOADING';
    room.lastEventType = 'image_replaced';
  } else {
    room.phase = 'PAUSED';
    room.pauseReason = 'CATEGORY_EMPTY';
  }
  room.lastEventTimestamp = Date.now();
  room.stateVersion += 1;
  notifyRoom(room);
  return true;
}

export function completeWheelSpin(roomCode: string): void {
  const room = getRoom(roomCode);
  if (!room || room.phase !== 'WHEEL_SPINNING') return;
  room.wheelSpin = null;
  room.phase = 'READY';
  room.stateVersion += 1;
  notifyRoom(room);
}

export interface RefereeCommandPayload {
  action:
    | 'start_round'
    | 'correct'
    | 'skip'
    | 'toggle_pause'
    | 'next_round'
    | 'select_category'
    | 'end_match'
    | 'play_again'
    | 'finish_wheel';
  commandId: string;
  questionId?: string;
  stateVersion?: number;
  categoryId?: string;
}

export function executeRefereeCommand(
  roomCode: string,
  token: string,
  cmd: RefereeCommandPayload,
): { ok: boolean; ignored?: boolean; error?: string } {
  const room = getRoom(roomCode);
  if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };

  const authorized =
    (room.refereeToken && room.refereeToken === token) ||
    (room.mode === 'trial' && room.hostSecret === token);
  if (!authorized) {
    return { ok: false, error: 'صلاحيات الحكم غير صالحة.' };
  }

  if (!cmd.commandId) return { ok: false, error: 'معرّف الأمر مفقود.' };
  if (room.processedCommandIds.includes(cmd.commandId)) {
    return { ok: true, ignored: true };
  }

  // Record commandId (keep bounded last 200)
  room.processedCommandIds.push(cmd.commandId);
  if (room.processedCommandIds.length > 200) {
    room.processedCommandIds.shift();
  }

  const now = Date.now();

  switch (cmd.action) {
    case 'finish_wheel': {
      if (room.phase === 'WHEEL_SPINNING') {
        room.wheelSpin = null;
        room.phase = 'READY';
        room.stateVersion += 1;
        notifyRoom(room);
      }
      return { ok: true };
    }

    case 'start_round': {
      if (room.phase !== 'READY' && room.phase !== 'WHEEL_SPINNING') {
        return { ok: true, ignored: true };
      }
      room.wheelSpin = null;
      if (!drawNextQuestion(room)) {
        room.phase = 'PAUSED';
        room.pauseReason = 'CATEGORY_EMPTY';
        room.stateVersion += 1;
        notifyRoom(room);
        return { ok: true };
      }
      room.phase = 'QUESTION_LOADING';
      room.pauseReason = null;
      room.lastTickAt = null;
      room.lastEventType = null;
      room.stateVersion += 1;
      notifyRoom(room);
      return { ok: true };
    }

    case 'correct': {
      if (room.phase !== 'PLAYING') return { ok: true, ignored: true };
      if (!room.currentQuestion || cmd.questionId !== room.currentQuestion.id || cmd.stateVersion !== room.stateVersion) {
        return { ok: true, ignored: true };
      }
      syncActiveClock(room, now);
      const activeRemaining = room.activeTeam === 1 ? room.team1RemainingMs : room.team2RemainingMs;
      if (activeRemaining <= 0) {
        endRound(room, 'timeout');
        notifyRoom(room);
        return { ok: true };
      }
      // Switch turn and freeze time until next image is ready
      room.activeTeam = room.activeTeam === 1 ? 2 : 1;
      room.lastTickAt = null;
      room.lastEventType = 'correct';
      room.lastEventTimestamp = now;
      if (drawNextQuestion(room)) {
        room.phase = 'QUESTION_LOADING';
      } else {
        room.phase = 'PAUSED';
        room.pauseReason = 'CATEGORY_EMPTY';
      }
      room.stateVersion += 1;
      notifyRoom(room);
      return { ok: true };
    }

    case 'skip': {
      if (room.phase !== 'PLAYING') return { ok: true, ignored: true };
      if (!room.currentQuestion || cmd.questionId !== room.currentQuestion.id || cmd.stateVersion !== room.stateVersion) {
        return { ok: true, ignored: true };
      }
      syncActiveClock(room, now);
      const penaltyMs = Math.max(0, room.settings.skipPenaltySec) * 1000;
      if (room.activeTeam === 1) {
        room.team1RemainingMs = Math.max(0, room.team1RemainingMs - penaltyMs);
        if (room.team1RemainingMs <= 0) {
          endRound(room, 'skip_timeout');
          notifyRoom(room);
          return { ok: true };
        }
      } else {
        room.team2RemainingMs = Math.max(0, room.team2RemainingMs - penaltyMs);
        if (room.team2RemainingMs <= 0) {
          endRound(room, 'skip_timeout');
          notifyRoom(room);
          return { ok: true };
        }
      }
      // Same team keeps turn; freeze timer until replacement photo loads
      room.lastTickAt = null;
      room.lastEventType = 'skip';
      room.lastEventTimestamp = now;
      if (drawNextQuestion(room)) {
        room.phase = 'QUESTION_LOADING';
      } else {
        room.phase = 'PAUSED';
        room.pauseReason = 'CATEGORY_EMPTY';
      }
      room.stateVersion += 1;
      notifyRoom(room);
      return { ok: true };
    }

    case 'toggle_pause': {
      if (room.phase === 'PLAYING') {
        syncActiveClock(room, now);
        room.phase = 'PAUSED';
        room.pauseReason = 'MANUAL';
        room.lastTickAt = null;
        room.stateVersion += 1;
        notifyRoom(room);
        return { ok: true };
      }
      if (room.phase === 'PAUSED' && room.pauseReason !== 'CATEGORY_EMPTY') {
        if (room.mode === 'live' && (!room.displayConnected || !room.refereeConnected)) {
          return { ok: false, error: 'يجب اتصال الشاشة والحكم معاً قبل الاستئناف.' };
        }
        room.pauseReason = null;
        if (room.currentQuestion) {
          room.phase = 'PLAYING';
          room.lastTickAt = now;
        } else if (drawNextQuestion(room)) {
          room.phase = 'QUESTION_LOADING';
        }
        room.stateVersion += 1;
        notifyRoom(room);
        return { ok: true };
      }
      return { ok: true, ignored: true };
    }

    case 'select_category': {
      if (!cmd.categoryId) return { ok: false, error: 'يرجى اختيار تصنيف.' };
      const qList = room.categoryQueues[cmd.categoryId];
      if (!qList || qList.length === 0) {
        return { ok: false, error: 'لا توجد أسئلة متبقية في هذا التصنيف.' };
      }
      room.currentCategoryId = cmd.categoryId;
      room.pauseReason = null;
      if (drawNextQuestion(room)) {
        room.phase = 'QUESTION_LOADING';
        room.lastTickAt = null;
      }
      room.stateVersion += 1;
      notifyRoom(room);
      return { ok: true };
    }

    case 'next_round': {
      if (room.phase !== 'ROUND_OVER') return { ok: true, ignored: true };
      const initialMs = room.settings.initialTimeSec * 1000;
      room.currentRound += 1;
      room.startingTeam = room.startingTeam === 1 ? 2 : 1;
      room.activeTeam = room.startingTeam;
      room.team1RemainingMs = initialMs;
      room.team2RemainingMs = initialMs;
      room.lastTickAt = null;
      room.currentQuestion = null;
      room.lastEventType = null;
      startRoundCategoryFlow(room);
      notifyRoom(room);
      return { ok: true };
    }

    case 'end_match': {
      if (room.phase === 'MATCH_OVER') return { ok: true, ignored: true };
      syncActiveClock(room, now);
      room.lastTickAt = null;
      room.phase = 'MATCH_OVER';
      room.lastEventType = 'match_end';
      room.lastEventTimestamp = now;
      room.stateVersion += 1;
      notifyRoom(room);
      return { ok: true };
    }

    case 'play_again': {
      const initialMs = room.settings.initialTimeSec * 1000;
      room.currentRound = 1;
      room.startingTeam = 1;
      room.activeTeam = 1;
      room.team1RemainingMs = initialMs;
      room.team2RemainingMs = initialMs;
      room.lastTickAt = null;
      room.roundsWon = { 1: 0, 2: 0 };
      room.roundHistory = [];
      room.currentQuestion = null;
      room.usedQuestionIds = [];
      room.categoryQueues = buildQueues(room.settings, new Set());
      room.pauseReason = null;
      room.lastEventType = null;
      startRoundCategoryFlow(room);
      notifyRoom(room);
      return { ok: true };
    }

    default:
      return { ok: false, error: 'أمر غير معروف.' };
  }
}

export function serializePublicState(room: InternalRoom): PublicRoomState {
  const now = Date.now();
  let t1 = room.team1RemainingMs;
  let t2 = room.team2RemainingMs;
  if (room.phase === 'PLAYING' && room.lastTickAt !== null) {
    const elapsed = Math.max(0, now - room.lastTickAt);
    if (room.activeTeam === 1) t1 = Math.max(0, t1 - elapsed);
    else t2 = Math.max(0, t2 - elapsed);
  }

  const preloadMediaUrls: string[] = [];
  if (room.currentCategoryId) {
    const qQueue = room.categoryQueues[room.currentCategoryId] || [];
    for (let i = 0; i < Math.min(2, qQueue.length); i++) {
      const u = getOpaqueMediaUrl(qQueue[i].id);
      if (u) preloadMediaUrls.push(u);
    }
  }

  return {
    roomCode: room.roomCode,
    mode: room.mode,
    phase: room.phase,
    pauseReason: room.pauseReason,
    stateVersion: room.stateVersion,
    settings: room.settings,
    currentRound: room.currentRound,
    startingTeam: room.startingTeam,
    activeTeam: room.activeTeam,
    team1RemainingMs: t1,
    team2RemainingMs: t2,
    roundsWon: { ...room.roundsWon },
    roundHistory: [...room.roundHistory],
    currentCategoryId: room.currentCategoryId,
    currentCategoryNameAr: room.currentCategoryId ? getCategoryName(room.currentCategoryId) : null,
    availableCategoriesInMatch: room.settings.selectedCategories.map(id => ({
      id,
      nameAr: getCategoryName(id),
      remainingCount: room.categoryQueues[id]?.length || 0,
    })),
    wheelSpin: room.wheelSpin,
    currentQuestion: room.currentQuestion
      ? {
          questionId: room.currentQuestion.id,
          categoryId: room.currentQuestion.categoryId,
          categoryNameAr: getCategoryName(room.currentQuestion.categoryId),
          difficulty: room.currentQuestion.difficulty,
          questionText: room.currentQuestion.questionText,
          mediaUrl: getOpaqueMediaUrl(room.currentQuestion.id),
        }
      : null,
    preloadMediaUrls,
    timerRunning: room.phase === 'PLAYING' && room.lastTickAt !== null,
    serverTimestamp: now,
    displayConnected: room.displayConnected,
    refereeConnected: room.refereeConnected,
    refereePaired: Boolean(room.refereeToken),
    pendingPairRequest: room.pendingPairRequest,
    pairToken: room.pairToken,
    lastEventType: room.lastEventType,
    lastEventTimestamp: room.lastEventTimestamp,
  };
}

export function serializeRefereeState(room: InternalRoom): RefereeRoomState {
  const pub = serializePublicState(room);
  return {
    ...pub,
    currentQuestion: room.currentQuestion
      ? {
          ...pub.currentQuestion!,
          answer: room.currentQuestion.answer,
          acceptedAnswers: room.currentQuestion.acceptedAnswers,
          refereeNote: room.currentQuestion.refereeNote,
        }
      : null,
  };
}

// High-precision authoritative server ticker (100ms) for zero-second round termination & wheel finish
export function startGameLoop(): void {
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.phase === 'WHEEL_SPINNING' && room.wheelSpin) {
        if (now >= room.wheelSpin.spinStartedAt + room.wheelSpin.spinDurationMs + 150) {
          completeWheelSpin(room.roomCode);
        }
      }
      if (room.phase === 'PLAYING' && room.lastTickAt !== null) {
        const elapsed = Math.max(0, now - room.lastTickAt);
        const currentRemaining = room.activeTeam === 1 ? room.team1RemainingMs : room.team2RemainingMs;
        if (currentRemaining - elapsed <= 0) {
          endRound(room, 'timeout');
          notifyRoom(room);
        }
      }
    }
  }, 100);
}
