import { get } from 'svelte/store';
import { currentSong, volume, errorMessage } from './stores.js';
import { playbackBusy } from './api.js';
import { nui } from './nui.js';
import { gameTimer, getCurrentDuration } from './audio.js';

export function modeLabel(mode) {
  return mode === 'dj' ? 'Mesa DJ' : mode === 'bluetooth' ? 'Bluetooth' : 'Caixa de som';
}

async function request(...args) {
  const response = await nui(...args);
  if (response?.error) throw new Error(response.error);
  return response;
}

async function control(action) {
  if (get(playbackBusy)) return false;
  playbackBusy.set(true);
  try {
    await action();
    return true;
  } catch (error) {
    errorMessage.set(error.message || 'Não foi possível atualizar a reprodução.');
    return false;
  } finally {
    playbackBusy.set(false);
  }
}

function updateSong(original, patch) {
  currentSong.update(song => song === original ? { ...song, ...patch } : song);
}

export function togglePlayback() {
  return control(async () => {
    const song = get(currentSong);
    if (!song) return;
    if (song.paused_at != null) {
      const playedAt = gameTimer() - (song.paused_at - song.played_at);
      let mode = song.mode;
      if (!(await request('server', 'resume'))) {
        const vehicle = await request('getVehicle');
        const response = await request('server', 'play', vehicle, song.url, get(volume) / 100, playedAt);
        mode = response?.mode || mode;
      }
      updateSong(song, { paused_at: undefined, played_at: playedAt, mode });
    } else if (song.mode === 'dj') {
      await request('server', 'stop');
      if (get(currentSong) === song) currentSong.set(null);
    } else {
      const inHand = await request('isInHand');
      const pausedAt = gameTimer();
      await request('server', inHand ? 'stop' : 'pause');
      updateSong(song, { paused_at: pausedAt });
    }
  });
}

export function togglePlaybackMode() {
  return control(async () => {
    const song = get(currentSong);
    if (!song || song.mode === 'dj') return;
    const vehicle = await request('getVehicle');
    const mode = await request('server', 'toggleMode', vehicle);
    if (mode === 'radio' || mode === 'bluetooth') updateSong(song, { mode });
  });
}

export function seekPlayback(fraction) {
  return control(async () => {
    const song = get(currentSong);
    const duration = getCurrentDuration();
    if (!song || !Number.isFinite(duration) || duration <= 0) return;
    const playedAt = gameTimer() - Math.round(Math.max(0, Math.min(1, fraction)) * duration * 1000);
    const vehicle = await request('getVehicle');
    // client.lua encaminha play para play_dj quando a mesa está aberta.
    const response = await request('server', 'play', vehicle, song.url, get(volume) / 100, playedAt);
    updateSong(song, { played_at: playedAt, paused_at: undefined, mode: response?.mode || song.mode });
  });
}

export function setPlaybackVolume(value) {
  const previous = get(volume);
  return control(async () => {
    const next = Math.max(1, Math.min(100, Math.round(value)));
    volume.set(next);
    try {
      await request('server', 'setVolume', next / 100);
    } catch (error) {
      volume.set(previous);
      throw error;
    }
  });
}
