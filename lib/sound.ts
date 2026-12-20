// 소리 파일 없이 브라우저가 직접 만든다. 첫 터치 뒤에만 소리가 날 수 있다(브라우저 규칙).
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = ctx ?? new Ctor();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(c: AudioContext, freq: number, start: number, len: number, type: OscillatorType, vol: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  o.connect(g);
  g.connect(c.destination);
  const t = c.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.start(t);
  o.stop(t + len + 0.05);
}

/** 정답: 맑은 두 음 */
export function ding() {
  const c = audio();
  if (!c) return;
  tone(c, 880, 0, 0.7, "sine", 0.35);
  tone(c, 659, 0.17, 0.7, "sine", 0.35);
}

/** 오답: 낮은 종소리 */
export function buzz() {
  const c = audio();
  if (!c) return;
  tone(c, 392, 0, 0.8, "sine", 0.5);
  tone(c, 392 * 3.93, 0, 0.3, "sine", 0.15);
  tone(c, 392 * 9.2, 0, 0.15, "sine", 0.05);
}

/** 100점: 나팔 소리 */
export function fanfare() {
  const c = audio();
  if (!c) return;
  const notes: [number, number, number][] = [
    [392, 0, 0.14],
    [392, 0.16, 0.14],
    [392, 0.32, 0.14],
    [523.25, 0.5, 0.45],
    [440, 1.0, 0.2],
    [523.25, 1.22, 0.2],
    [659.25, 1.44, 0.9],
    [783.99, 1.44, 0.9],
    [1046.5, 1.44, 0.9],
  ];
  for (const [f, s, l] of notes) tone(c, f, s, l + 0.15, "sawtooth", 0.1);
}

export function speakKorean(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR";
    u.rate = 0.9;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {
    // 한국어 음성이 없으면 조용히 건너뜀
  }
}

export function stopSpeaking() {
  try {
    speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
