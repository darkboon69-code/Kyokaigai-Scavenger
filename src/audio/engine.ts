import index from "../../assets/sounds.json";
import { assetBytes } from "../platform/assets";

interface Entry { at: number; size: number; sec: number; loop?: number }
const INDEX = index as Record<string, Entry>;

/** 名前ごとの種類の数。"shot" → 4 */
export const VARIANTS = new Map<string, number>();
for (const id of Object.keys(INDEX)) {
  const m = /^(.*)\.\d+$/.exec(id);
  if (m?.[1]) VARIANTS.set(m[1], (VARIANTS.get(m[1]) ?? 0) + 1);
}

export interface Volumes { sfx: number; amb: number; bgm: number }
export type Bus = "sfx" | "amb" | "bgm";
export interface PlayOptions {
  v?: number; rate?: number; pan?: number;
  /** 遅らせる秒数 */
  delay?: number;
  /** 響きに送る量 */
  echo?: number;
  /** これより高い音を削る（Hz）。遠い音ほど低くする */
  dull?: number;
  bus?: Bus;
  /** 繰り返す音を、途中からでなく頭から鳴らす */
  head?: boolean;
}
export interface Loop { set(v: number, rate?: number, pan?: number, dull?: number): void; /** fade は消えるまでのなめらかさ（秒） */ stop(fade?: number): void }

const MAX_VOICES = 30;
/** 音の高さと大きさのばらつき。同じ音の繰り返しに聞こえないようにする */
const JITTER = 0.05;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** 響きの元。早い反射（壁までの距離）と、消えていく尾で作る */
function impulse(ctx: AudioContext, sec: number, taps: [number, number][], tail: number, dark: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * sec);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buffer.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      low += (Math.random() * 2 - 1 - low) * (dark * (1 - t * 0.7)); // 時間がたつほど、こもった音になる
      d[i] = low * tail * Math.exp(-6 * t);
    }
    for (const [at, g] of taps) {
      const from = Math.floor(ctx.sampleRate * at * (c ? 1.06 : 1));
      for (let i = 0; i < 90 && from + i < n; i++) d[from + i] = (d[from + i] ?? 0) + (Math.random() * 2 - 1) * g * Math.exp(-i / 22);
    }
  }
  return buffer;
}

/** 音の出口。録音を読み込み、2つの音量と、屋外・屋内の響きを通して鳴らす。 */
export class AudioEngine {
  private readonly ctx: AudioContext | null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly buses = {} as Record<Bus, GainNode>;
  private readonly echoes: GainNode[] = [];
  private send: GainNode | null = null;
  private muffle: BiquadFilterNode | null = null;
  private duck: GainNode | null = null;
  private last = new Map<string, number>();
  private voices = 0;
  private readonly loops = new Set<Loop>();
  /** 鳴らした回数（確認用） */
  readonly played = new Map<string, number>();
  failed = 0;
  /** 曲の音量が0でないか */
  music = true;

  constructor(volumes: Volumes) {
    const Ctor = window.AudioContext as typeof AudioContext | undefined;
    let ctx: AudioContext | null = null;
    try {
      ctx = Ctor ? new Ctor({ latencyHint: "interactive" }) : null;
    } catch {
      // 音が使えない環境でも、ゲームは続けられる
    }
    this.ctx = ctx;
    if (!ctx) return;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.ratio.value = 8;
    limit.knee.value = 8;
    limit.attack.value = 0.002;
    limit.release.value = 0.16;
    limit.connect(ctx.destination);
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = "lowpass";
    this.muffle.frequency.value = 20000;
    this.muffle.connect(limit);
    this.duck = ctx.createGain();
    this.duck.connect(this.muffle);
    const sfx = ctx.createGain(), amb = ctx.createGain(), bgm = ctx.createGain();
    sfx.connect(this.muffle);
    amb.connect(this.duck);
    bgm.connect(this.muffle); // 銃声のたびに曲が引っ込まないよう、duck は通さない
    this.buses.bgm = bgm;
    this.buses.sfx = sfx;
    this.buses.amb = amb;
    this.send = ctx.createGain();
    // 屋外：向かいの廃ビルからのはね返り。屋内：近い壁に囲まれた短い響き
    const rooms = [impulse(ctx, 1.9, [[0.09, 0.5], [0.17, 0.42], [0.29, 0.26], [0.43, 0.16]], 0.24, 0.22), impulse(ctx, 0.75, [[0.011, 0.6], [0.019, 0.5], [0.031, 0.45], [0.047, 0.35]], 0.75, 0.5)];
    for (const b of rooms) {
      const conv = ctx.createConvolver(), g = ctx.createGain();
      conv.buffer = b;
      this.send.connect(conv).connect(g).connect(sfx);
      this.echoes.push(g);
    }
    this.enclose(0);
    this.setVolumes(volumes);
  }

  get state(): string {
    return this.ctx?.state ?? "none";
  }

  get loaded(): number {
    return this.buffers.size;
  }

  setVolumes(v: Volumes): void {
    if (!this.ctx) return;
    // 耳の感じ方に合わせて、つまみの2乗を音量にする
    this.buses.sfx.gain.setTargetAtTime(v.sfx ** 2 * 1.4, this.ctx.currentTime, 0.03);
    this.buses.amb.gain.setTargetAtTime(v.amb ** 2 * 1.9, this.ctx.currentTime, 0.03);
    this.buses.bgm.gain.setTargetAtTime(v.bgm ** 2 * 1.4, this.ctx.currentTime, 0.03);
    this.music = v.bgm > 0;
  }

  /** 録音をほどく。終わった物から鳴らせる */
  async load(): Promise<void> {
    const bytes = assetBytes("sounds.bin");
    if (!this.ctx || !bytes) return;
    const { ctx } = this;
    const list = Object.entries(INDEX);
    const work = async (): Promise<void> => {
      for (let e = list.shift(); e; e = list.shift()) {
        const [id, { at, size }] = e;
        try {
          this.buffers.set(id, await ctx.decodeAudioData(bytes.buffer.slice(at, at + size) as ArrayBuffer));
        } catch {
          this.failed++;
        }
      }
    };
    await Promise.all([work(), work(), work()]);
  }

  /** 画面に触れたときに呼ぶ。スマホは、触れるまで音を出せない */
  wake(): void {
    if (this.ctx && this.ctx.state !== "running" && !document.hidden) this.ctx.resume().catch(() => undefined);
  }

  sleep(): void {
    if (this.ctx?.state === "running") this.ctx.suspend().catch(() => undefined);
  }

  /** 囲まれ具合（0屋外〜1屋内）で、響きを切り替える */
  enclose(k: number): void {
    const t = this.ctx?.currentTime ?? 0;
    this.echoes[0]?.gain.setTargetAtTime(1 - k, t, 0.12);
    this.echoes[1]?.gain.setTargetAtTime(k * 1.1, t, 0.12);
  }

  /** 画面を開いて止まっている間は、壁越しのようにこもらせる */
  setMuffled(on: boolean): void {
    this.muffle?.frequency.setTargetAtTime(on ? 1100 : 20000, this.ctx?.currentTime ?? 0, 0.08);
  }

  /** 大きな音の直後、まわりの音を一瞬遠のかせる */
  dip(depth: number): void {
    const g = this.duck?.gain;
    if (!g || !this.ctx) return;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(1 - depth, t, 0.015);
    g.setTargetAtTime(1, t + 0.16, 0.35);
  }

  private pick(name: string): AudioBuffer | undefined {
    const n = VARIANTS.get(name);
    if (!n) return this.buffers.get(name);
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === this.last.get(name)) i = (i + 1) % n; // 同じ録音を続けて使わない
    this.last.set(name, i);
    return this.buffers.get(`${name}.${i}`);
  }

  play(name: string, o: PlayOptions = {}): void {
    const { ctx } = this;
    const v = (o.v ?? 1) * (1 + (Math.random() * 2 - 1) * JITTER * 2);
    if (!ctx || ctx.state !== "running" || v < 0.006 || this.voices >= MAX_VOICES) return;
    const buffer = this.pick(name);
    if (!buffer) return;
    this.played.set(name, (this.played.get(name) ?? 0) + 1);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * JITTER);
    const { out, gain } = this.chain(src, o);
    gain.gain.value = v;
    if (o.echo && this.send) {
      const s = ctx.createGain();
      s.gain.value = o.echo;
      out.connect(s).connect(this.send);
    }
    this.voices++;
    src.onended = () => { this.voices--; out.disconnect(); };
    src.start(ctx.currentTime + (o.delay ?? 0));
  }

  private chain(src: AudioBufferSourceNode, o: PlayOptions): { out: AudioNode; gain: GainNode; pan: StereoPannerNode | null; filter: BiquadFilterNode | null } {
    const ctx = this.ctx as AudioContext;
    const gain = ctx.createGain();
    let node: AudioNode = src.connect(gain);
    let filter: BiquadFilterNode | null = null;
    if (o.dull !== undefined && o.dull < 16000) {
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = o.dull;
      node = node.connect(filter);
    }
    let pan: StereoPannerNode | null = null;
    if (o.pan !== undefined) {
      pan = ctx.createStereoPanner();
      pan.pan.value = clamp(o.pan, -0.85, 0.85);
      node = node.connect(pan);
    }
    node.connect(this.buses[o.bus ?? "sfx"]);
    return { out: node, gain, pan, filter };
  }

  /** 鳴り続ける音。読み込みが終わっていなければ null */
  loop(name: string, o: PlayOptions = {}): Loop | null {
    const { ctx } = this;
    const buffer = this.buffers.get(name), entry = INDEX[name];
    if (!ctx || !buffer || !entry?.loop) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = entry.loop; // 前後の余分も同じ繰り返しなので、MP3の無音でずれてもつながる
    src.loopEnd = entry.loop + entry.sec;
    const { out, gain, pan, filter } = this.chain(src, o);
    gain.gain.value = 0;
    src.start(0, entry.loop + (o.head ? 0 : Math.random() * entry.sec * 0.9));
    this.played.set(name, (this.played.get(name) ?? 0) + 1);
    const handle: Loop = {
      set: (v, rate, p, dull) => {
        const t = ctx.currentTime;
        gain.gain.setTargetAtTime(v, t, 0.12);
        if (rate !== undefined) src.playbackRate.setTargetAtTime(rate, t, 0.1);
        if (p !== undefined) pan?.pan.setTargetAtTime(clamp(p, -0.85, 0.85), t, 0.08);
        if (dull !== undefined) filter?.frequency.setTargetAtTime(dull, t, 0.12);
      },
      stop: (fade = 0.12) => {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0, ctx.currentTime, fade);
        src.onended = () => out.disconnect();
        src.stop(ctx.currentTime + fade * 6.5);
        this.loops.delete(handle);
      },
    };
    this.loops.add(handle);
    return handle;
  }
}
