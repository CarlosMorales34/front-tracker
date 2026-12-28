// Rest between sets: the remembered length and the end-of-rest signal.
const REST_KEY = 'vitalis:rest-seconds';
const DEFAULT_REST_SECONDS = 90;

export const REST_STEP_SECONDS = 15;

export function clampRestSeconds(seconds: number): number {
  return Math.min(600, Math.max(5, Math.round(seconds)));
}

export function loadRestSeconds(): number {
  try {
    const stored = Number(localStorage.getItem(REST_KEY));
    return stored > 0 ? clampRestSeconds(stored) : DEFAULT_REST_SECONDS;
  } catch {
    return DEFAULT_REST_SECONDS;
  }
}

export function saveRestSeconds(seconds: number): void {
  try {
    localStorage.setItem(REST_KEY, String(seconds));
  } catch {
    // Without storage the value simply is not remembered.
  }
}

// From the end time, so a throttled background tab does not drift.
export function remainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

// Must run from a tap: mobile browsers only allow sound that way.
export function createRestAudio(current: AudioContext | null): AudioContext | null {
  try {
    const audio = current ?? new AudioContext();
    void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

// Vibrates and beeps three times, wherever the device allows it.
export function signalRestDone(audio: AudioContext | null): void {
  if (typeof navigator !== 'undefined') navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  try {
    const gain = audio.createGain();
    gain.gain.value = 0.2;
    gain.connect(audio.destination);
    for (const delay of [0, 0.3, 0.6]) {
      const tone = audio.createOscillator();
      tone.frequency.value = 880;
      tone.connect(gain);
      tone.start(audio.currentTime + delay);
      tone.stop(audio.currentTime + delay + 0.18);
    }
  } catch {
    // Sound is a bonus; the screen already says the rest is over.
  }
}
