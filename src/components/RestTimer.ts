import { useEffect, useState } from 'react';

/**
 * Temporizador de descanso baseado em timestamps (não em contagem de ticks):
 * continua correto se o iPhone bloquear ou a app for para segundo plano.
 */
const KEY = 'forja.rest';
type Rest = { endsAt: number; total: number } | null;

const read = (): Rest => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(f => f());

export const rest = {
  start(sec: number) { localStorage.setItem(KEY, JSON.stringify({ endsAt: Date.now() + sec * 1000, total: sec })); beeped = false; emit(); },
  add(sec: number) { const r = read(); if (r) { localStorage.setItem(KEY, JSON.stringify({ endsAt: r.endsAt + sec * 1000, total: r.total + sec })); emit(); } },
  stop() { localStorage.removeItem(KEY); emit(); }
};

let beeped = false;
let audio: AudioContext | null = null;

/** Tem de ser chamado num toque do utilizador (regra do iOS para áudio). */
export function unlockAudio() {
  try { audio ??= new AudioContext(); if (audio.state === 'suspended') void audio.resume(); } catch { /* sem áudio */ }
}

function beep() {
  try {
    if (!audio) return;
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0.0001, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.5);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.55);
  } catch { /* ignora */ }
  if ('vibrate' in navigator) navigator.vibrate?.([200, 100, 200]);
}

export function useRest() {
  const [r, setR] = useState<Rest>(read);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const f = () => setR(read());
    listeners.add(f);
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => { listeners.delete(f); clearInterval(id); };
  }, []);
  const remaining = r ? (r.endsAt - now) / 1000 : 0;
  useEffect(() => {
    if (r && remaining <= 0 && remaining > -5 && !beeped) { beeped = true; beep(); }
  }, [r, remaining]);
  return { active: !!r, remaining, total: r?.total ?? 0 };
}
