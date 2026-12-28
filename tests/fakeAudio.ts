/** An audio context that plays nothing and writes down what it is asked: enough to test the rules of the mixer. */
export class FakeParam {
  value = 0;
  /** The last value asked for, and when. */
  target = 0;
  calls: [string, number, number][] = [];
  private put(kind: string, value: number, at: number) {
    this.calls.push([kind, value, at]);
    this.target = value;
  }
  setValueAtTime(v: number, at: number) {
    this.put('set', v, at);
  }
  linearRampToValueAtTime(v: number, at: number) {
    this.put('ramp', v, at);
  }
  setTargetAtTime(v: number, at: number) {
    this.put('glide', v, at);
  }
  cancelScheduledValues(at: number) {
    this.calls = this.calls.filter((c) => c[2] < at);
  }
}

export class FakeSource {
  buffer: { duration: number; name?: string } | null = null;
  loop = false;
  playbackRate = new FakeParam();
  onended: (() => void) | null = null;
  from = -1;
  to = Infinity;
  out: FakeGain | null = null;
  connect(node: FakeGain) {
    this.out = node;
  }
  start(at: number) {
    this.from = at;
    if (!this.loop && this.buffer) this.to = at + this.buffer.duration;
  }
  stop(at: number) {
    this.to = Math.min(this.loop ? Infinity : this.to, at);
  }
}

export class FakeGain {
  gain = new FakeParam();
  pan = new FakeParam();
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
  connect() {}
  disconnect() {}
}

export class FakeContext {
  currentTime = 0;
  destination = new FakeGain();
  sources: FakeSource[] = [];
  createBuffer(_channels: number, length: number, rate: number) {
    return { duration: length / rate, getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  createGain = () => new FakeGain();
  createStereoPanner = () => new FakeGain();
  createDynamicsCompressor = () => new FakeGain();
  /** Single sounds on at a time: not the six loops of the crowds. */
  on(at: number): FakeSource[] {
    return this.sources.slice(6).filter((s) => s.from <= at && at < s.to);
  }
}
