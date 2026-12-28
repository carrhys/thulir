'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './client';
import { getLang } from './language';

/**
 * unsupported: this browser cannot do it. install: an iPhone that must first add
 * Thulir to its home screen. blocked: turned off in the phone's own settings.
 */
export type PushState = 'checking' | 'unsupported' | 'install' | 'blocked' | 'off' | 'on';

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const save = (sub: PushSubscription) =>
  api('push/on', { ...sub.toJSON(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: getLang() });

/** Gives the server this browser's address and language again, if notifications are on here. */
export async function renewPush() {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (sub) await save(sub);
}

export function usePush() {
  const [state, setState] = useState<PushState>('checking');
  const reg = useRef<ServiceWorkerRegistration | null>(null);
  const key = useRef('');

  useEffect(() => {
    let gone = false;
    void (async () => {
      const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
        return setState(apple && !installed ? 'install' : 'unsupported');
      // Fetched before the tap: iPhones only allow the question right after one.
      const [r, k] = await Promise.all([navigator.serviceWorker.register('/sw.js'), api<{ key: string }>('push')]);
      const sub = await r.pushManager.getSubscription();
      if (gone) return;
      reg.current = r;
      key.current = k.key;
      if (Notification.permission === 'denied') return setState('blocked');
      if (!sub) return setState('off');
      // Phones change their address now and then, so tell the server again.
      await save(sub);
      if (!gone) setState('on');
    })().catch(() => !gone && setState('unsupported'));
    return () => {
      gone = true;
    };
  }, []);

  const turnOn = useCallback(async () => {
    if ((await Notification.requestPermission()) !== 'granted') {
      setState(Notification.permission === 'denied' ? 'blocked' : 'off');
      return;
    }
    const r = await navigator.serviceWorker.ready;
    let sub: PushSubscription;
    try {
      sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key.current) });
    } catch {
      throw new Error('This phone refused to set up notifications. Check your connection and try again.');
    }
    await save(sub);
    setState('on');
  }, []);
  const turnOff = useCallback(async () => {
    const sub = await reg.current?.pushManager.getSubscription();
    if (sub) {
      await api('push/off', { endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
    setState('off');
  }, []);
  return { state, turnOn, turnOff };
}
