'use client';

import * as React from 'react';

import { presenceApi } from '@/features/presence/api/presence-api';

const TAB_KEY = 'laam-presence-tab';
/** No mouse, key, or scroll for this long while the tab is open → Away. */
const IDLE_MS = 3 * 60_000;
const BEAT_MS = 15_000;

function presenceTabId() {
  const existing = window.sessionStorage.getItem(TAB_KEY);
  if (existing) return existing;
  const next = crypto.randomUUID();
  window.sessionStorage.setItem(TAB_KEY, next);
  return next;
}

/** Reports whether this tab is being used, sitting idle, or closed. */
export function PresenceHeartbeat() {
  React.useEffect(() => {
    const tabId = presenceTabId();
    let lastInput = Date.now();
    let idleTimer = 0;
    let moveAt = 0;

    function state(): 'active' | 'away' {
      if (document.visibilityState !== 'visible') return 'away';
      if (Date.now() - lastInput >= IDLE_MS) return 'away';
      return 'active';
    }

    function send() {
      void presenceApi.heartbeat(tabId, state()).catch(() => undefined);
    }

    function armIdle() {
      window.clearTimeout(idleTimer);
      if (document.visibilityState !== 'visible') return;
      const wait = Math.max(0, IDLE_MS - (Date.now() - lastInput));
      idleTimer = window.setTimeout(send, wait);
    }

    function onInput() {
      const wasAway = state() === 'away';
      lastInput = Date.now();
      if (document.visibilityState !== 'visible') return;
      if (wasAway) send();
      armIdle();
    }

    function onMove() {
      const now = Date.now();
      if (now - moveAt < 2_000) return;
      moveAt = now;
      onInput();
    }

    function onVisible() {
      send();
      armIdle();
    }

    const leave = () => presenceApi.leave(tabId);
    send();
    armIdle();
    const beat = window.setInterval(send, BEAT_MS);
    const inputEvents = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    for (const name of inputEvents) {
      window.addEventListener(name, onInput, { passive: true });
    }
    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pagehide', leave);

    return () => {
      window.clearInterval(beat);
      window.clearTimeout(idleTimer);
      for (const name of inputEvents) window.removeEventListener(name, onInput);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, []);

  return null;
}
