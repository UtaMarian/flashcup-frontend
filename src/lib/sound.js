/**
 * Game audio + haptics — everything is synthesised with the Web Audio API
 * (filtered noise for the crowd, oscillators for whistles / chimes), so the
 * app ships no audio files at all.
 *
 * One global mute switch (persisted in localStorage) covers both sound and
 * vibration. The AudioContext is created lazily on the first play() — by
 * then the user has already clicked something in the SPA, which is what
 * browsers' autoplay policies require.
 */
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "fl_sound";

let muted = false;
try { muted = localStorage.getItem(STORAGE_KEY) === "off"; } catch { /* storage blocked — default on */ }

const listeners = new Set();
let ctx = null;
let master = null;
let noiseBuffer = null;
let ambience = null; // { source, gain, lfo }

function ensureContext() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

/** A looping noise source run through a band-pass — the raw material for every crowd sound. */
function crowdNoise(freq, q) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = freq;
  band.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(band).connect(gain).connect(master);
  return { source, band, gain };
}

function swell({ from, to, peak, attack, hold, release }) {
  const now = ctx.currentTime;
  const n = crowdNoise(from, 0.7);
  n.band.frequency.setValueAtTime(from, now);
  n.band.frequency.linearRampToValueAtTime(to, now + attack + hold);
  n.gain.gain.setValueAtTime(0, now);
  n.gain.gain.linearRampToValueAtTime(peak, now + attack);
  n.gain.gain.setValueAtTime(peak, now + attack + hold);
  n.gain.gain.exponentialRampToValueAtTime(0.0001, now + attack + hold + release);
  n.source.start(now);
  n.source.stop(now + attack + hold + release + 0.05);
}

function whistle(blasts) {
  let at = ctx.currentTime;
  for (const dur of blasts) {
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.value = 2850;
    // The pea in a referee's whistle — a fast wobble on the pitch.
    const trill = ctx.createOscillator();
    trill.frequency.value = 38;
    const trillDepth = ctx.createGain();
    trillDepth.gain.value = 90;
    trill.connect(trillDepth).connect(osc.frequency);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.09, at + 0.02);
    gain.gain.setValueAtTime(0.09, at + dur - 0.05);
    gain.gain.linearRampToValueAtTime(0, at + dur);
    osc.connect(gain).connect(master);
    osc.start(at); trill.start(at);
    osc.stop(at + dur + 0.02); trill.stop(at + dur + 0.02);
    at += dur + 0.12;
  }
}

function thud() {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(170, now);
  osc.frequency.exponentialRampToValueAtTime(48, now + 0.13);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.5, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  osc.connect(gain).connect(master);
  osc.start(now);
  osc.stop(now + 0.18);
}

function notes(freqs, { step = 0.09, dur = 0.16, type = "triangle", peak = 0.16 } = {}) {
  let at = ctx.currentTime;
  for (const f of freqs) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + dur + 0.02);
    at += step;
  }
}

const SOUNDS = {
  // Match day
  kickoff: () => whistle([0.45]),
  halftime: () => whistle([0.28, 0.5]),
  fulltime: () => whistle([0.3, 0.3, 0.75]),
  card: () => whistle([0.2]),
  kick: () => thud(),
  goal: () => { thud(); swell({ from: 520, to: 1250, peak: 0.42, attack: 0.18, hold: 1.1, release: 1.9 }); },
  cheer: () => swell({ from: 600, to: 1050, peak: 0.26, attack: 0.1, hold: 0.3, release: 0.7 }),
  ooh: () => swell({ from: 700, to: 430, peak: 0.2, attack: 0.1, hold: 0.25, release: 0.8 }),
  // Training
  train: () => notes([660, 990], { step: 0.06, dur: 0.12, peak: 0.12 }),
  perfect: () => notes([880, 1320, 1760], { step: 0.07, dur: 0.2, peak: 0.16 }),
  levelUp: () => notes([523, 659, 784, 1047, 1319], { step: 0.1, dur: 0.32, peak: 0.18 }),
  denied: () => notes([220, 165], { step: 0.09, dur: 0.14, type: "sawtooth", peak: 0.07 }),
};

const HAPTICS = {
  goal: [60, 40, 60, 40, 140],
  kickoff: 30, halftime: 30, fulltime: [40, 60, 40, 60, 120],
  card: 25, kick: 20, ooh: 15, cheer: [30, 30, 60],
  train: 12, perfect: [15, 30, 40], levelUp: [30, 40, 30, 40, 90], denied: [20, 30, 20],
};

function vibrate(name) {
  const pattern = HAPTICS[name];
  if (!pattern || typeof navigator === "undefined" || !navigator.vibrate) return;
  // Browsers refuse (and log) vibration before the first tap on the page.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try { navigator.vibrate(pattern); } catch { /* not allowed in this context */ }
}

/** Plays a named sound effect + its vibration pattern. A no-op while muted. */
export function playSound(name) {
  if (muted) return;
  vibrate(name);
  const play = SOUNDS[name];
  if (!play || !ensureContext()) return;
  try { play(); } catch { /* audio graph hiccup — never break the UI over a sound */ }
}

/** Starts the looping stadium murmur (idempotent). */
export function startAmbience() {
  if (muted || ambience || !ensureContext()) return;
  try {
    const n = crowdNoise(620, 0.5);
    n.gain.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 1.2);
    // Slow breathing so the murmur doesn't sound like static.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.23;
    const depth = ctx.createGain();
    depth.gain.value = 0.02;
    lfo.connect(depth).connect(n.gain.gain);
    n.source.start();
    lfo.start();
    ambience = { ...n, lfo };
  } catch { ambience = null; }
}

export function stopAmbience() {
  if (!ambience || !ctx) return;
  const a = ambience;
  ambience = null;
  try {
    const now = ctx.currentTime;
    a.gain.gain.cancelScheduledValues(now);
    a.gain.gain.setValueAtTime(a.gain.gain.value, now);
    a.gain.gain.linearRampToValueAtTime(0, now + 0.4);
    a.source.stop(now + 0.45);
    a.lfo.stop(now + 0.45);
  } catch { /* already stopped */ }
}

export function isMuted() { return muted; }

export function setMuted(next) {
  muted = !!next;
  try { localStorage.setItem(STORAGE_KEY, muted ? "off" : "on"); } catch { /* storage blocked */ }
  if (muted) stopAmbience();
  listeners.forEach(fn => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** `[muted, toggle]` — re-renders every component using it when the switch flips. */
export function useSoundMuted() {
  const value = useSyncExternalStore(subscribe, isMuted, () => false);
  return [value, () => setMuted(!value)];
}
