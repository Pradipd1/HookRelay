'use client';

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '@/lib/auth';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

interface WSEvent {
  type: string;
  payload: any;
  timestamp: string;
}

export function useWebSocket(onEvent?: (event: WSEvent) => void) {
  const { accessToken } = useAuth();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!accessToken) return;

    const socket = io(WS_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      console.log('WS connected');
    });

    socket.on('disconnect', (reason) => {
      console.log('WS disconnected:', reason);
    });

    socket.on('event:created', (payload) => {
      onEvent?.({ type: 'event:created', payload, timestamp: new Date().toISOString() });
    });

    socket.on('event:updated', (payload) => {
      onEvent?.({ type: 'event:updated', payload, timestamp: new Date().toISOString() });
    });

    socket.on('attempt:created', (payload) => {
      onEvent?.({ type: 'attempt:created', payload, timestamp: new Date().toISOString() });
    });

    socket.on('stats:updated', (payload) => {
      onEvent?.({ type: 'stats:updated', payload, timestamp: new Date().toISOString() });
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [accessToken, onEvent]);

  const emit = useCallback((event: string, data: any) => {
    socketRef.current?.emit(event, data);
  }, []);

  return { emit };
}