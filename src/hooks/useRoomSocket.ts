import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicRoomState, RefereeRoomState } from '../../shared/types';

export type SocketRole = 'display' | 'referee' | 'trial';

interface UseRoomSocketOptions {
  roomCode: string;
  role: SocketRole;
  token?: string;
}

export function useRoomSocket<T extends PublicRoomState = PublicRoomState>({
  roomCode,
  role,
  token,
}: UseRoomSocketOptions) {
  const [state, setState] = useState<T | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [pendingAction, setPendingAction] = useState(false);

  // Smooth local timer values interpolated via requestAnimationFrame
  const [displayTimers, setDisplayTimers] = useState<{ t1: number; t2: number }>({ t1: 0, t2: 0 });
  const snapshotRef = useRef<{
    t1: number;
    t2: number;
    activeTeam: 1 | 2;
    running: boolean;
    capturedAt: number;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);

  const connect = useCallback(() => {
    if (!roomCode) return;
    if (role === 'referee' && !token) return;
    if (role === 'trial' && !token) return;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttemptsRef.current = 0;
      setWsConnected(true);
      setError(null);
      ws.send(
        JSON.stringify({
          type: 'join',
          roomCode,
          role,
          hostSecret: role === 'display' ? token : undefined,
          refereeToken: role === 'referee' ? token : undefined,
          token: role === 'trial' ? token : undefined,
        }),
      );
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'state') {
          const next = msg.state as T;
          setState(next);
          setPendingAction(false);
          snapshotRef.current = {
            t1: next.team1RemainingMs,
            t2: next.team2RemainingMs,
            activeTeam: next.activeTeam,
            running: next.timerRunning,
            capturedAt: performance.now(),
          };
          setDisplayTimers({ t1: next.team1RemainingMs, t2: next.team2RemainingMs });
        } else if (msg.type === 'command_ack') {
          setPendingAction(false);
          if (!msg.ok && msg.error) setError(msg.error);
        } else if (msg.type === 'unauthorized') {
          setUnauthorized(true);
          setPendingAction(false);
        } else if (msg.type === 'error') {
          setError(msg.message || 'حدث خطأ في الاتصال.');
          setPendingAction(false);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      const delay = Math.min(4000, 600 * Math.pow(1.5, reconnectAttemptsRef.current));
      reconnectAttemptsRef.current += 1;
      reconnectTimerRef.current = window.setTimeout(() => {
        connect();
      }, delay);
    };
  }, [roomCode, role, token]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [connect]);

  // Smooth RAF countdown interpolation
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const snap = snapshotRef.current;
      if (snap && snap.running) {
        const elapsed = performance.now() - snap.capturedAt;
        if (snap.activeTeam === 1) {
          setDisplayTimers({ t1: Math.max(0, snap.t1 - elapsed), t2: snap.t2 });
        } else {
          setDisplayTimers({ t1: snap.t1, t2: Math.max(0, snap.t2 - elapsed) });
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const sendCommand = useCallback(
    (
      action:
        | 'start_round'
        | 'correct'
        | 'skip'
        | 'toggle_pause'
        | 'next_round'
        | 'select_category'
        | 'end_match'
        | 'play_again'
        | 'finish_wheel',
      extra?: { questionId?: string; stateVersion?: number; categoryId?: string },
    ) => {
      if (pendingAction) return;
      const commandId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setPendingAction(true);
      const payload = { action, commandId, ...extra };

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'command', payload }));
        // Safety unlock if network drops mid-flight
        window.setTimeout(() => setPendingAction(false), 1800);
      } else if (token) {
        fetch(`/api/rooms/${roomCode}/action`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        })
          .catch(() => setError('تعذر إرسال الأمر.'))
          .finally(() => setPendingAction(false));
      } else {
        setPendingAction(false);
      }
    },
    [pendingAction, roomCode, token],
  );

  const notifyImageReady = useCallback((questionId: string, stateVersion: number) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'image_ready', questionId, stateVersion }));
    }
  }, []);

  const notifyImageError = useCallback((questionId: string, stateVersion: number) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'image_error', questionId, stateVersion }));
    }
  }, []);

  return {
    state: state as T | null,
    refereeState: state as unknown as RefereeRoomState | null,
    wsConnected,
    error,
    unauthorized,
    pendingAction,
    displayTimers,
    sendCommand,
    notifyImageReady,
    notifyImageError,
  };
}
