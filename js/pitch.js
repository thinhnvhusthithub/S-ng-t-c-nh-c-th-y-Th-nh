// Nhận diện cao độ (thuật toán YIN) và lượng tử hoá thành nốt. Không phụ thuộc thư viện.
(function (root) {
  function detectPitch(buf, sampleRate, opts = {}) {
    const { fmin = 70, fmax = 1100, threshold = 0.15, minRms = 0.01 } = opts;
    let energy = 0;
    for (const v of buf) energy += v * v;
    if (Math.sqrt(energy / buf.length) < minRms) return null;
    const maxLag = Math.min(Math.floor(sampleRate / fmin), buf.length >> 1);
    const minLag = Math.max(2, Math.floor(sampleRate / fmax));
    const win = buf.length - maxLag;
    const d = new Float32Array(maxLag + 1);
    d[0] = 1;
    let sum = 0;
    for (let lag = 1; lag <= maxLag; lag++) {
      let s = 0;
      for (let i = 0; i < win; i++) { const x = buf[i] - buf[i + lag]; s += x * x; }
      sum += s;
      d[lag] = sum ? (s * lag) / sum : 1;
    }
    for (let lag = minLag; lag < maxLag; lag++) {
      if (d[lag] >= threshold) continue;
      while (lag + 1 < maxLag && d[lag + 1] < d[lag]) lag++;
      const a = d[lag - 1], b = d[lag], c = d[lag + 1];
      const den = a - 2 * b + c;
      return sampleRate / (lag + (den ? (0.5 * (a - c)) / den : 0));
    }
    return null;
  }

  const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);

  function median(a) {
    const s = [...a].sort((x, y) => x - y);
    return s[s.length >> 1];
  }

  // samples -> [{midi: số|null (null = dấu lặng), beats}]
  function transcribe(samples, sampleRate, bpm = 90, grid = 0.5) {
    // Giảm tần số lấy mẫu xuống ~11 kHz để phân tích nhanh hơn
    const k = Math.max(1, Math.floor(sampleRate / 11025));
    const x = new Float32Array(Math.floor(samples.length / k));
    for (let i = 0; i < x.length; i++) {
      let s = 0;
      for (let j = 0; j < k; j++) s += samples[i * k + j];
      x[i] = s / k;
    }
    const sr = sampleRate / k, size = 1024, hop = 128;
    let peak = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v));
    const frames = [], quiet = [];
    for (let i = 0; i + size <= x.length; i += hop) {
      const f = detectPitch(x.subarray(i, i + size), sr, { minRms: Math.max(0.005, peak * 0.05) });
      // độ to đo trên cửa sổ ngắn (~23 ms) để thấy được khe ngắt giữa hai nốt giống nhau
      let e = 0;
      for (let j = i + size / 2 - 128; j < i + size / 2 + 128; j++) e += x[j] * x[j];
      quiet.push(Math.sqrt(e / 256) < peak * 0.08);
      frames.push(f ? freqToMidi(f) : null);
    }
    // Lọc trung vị 5 khung để bỏ rung và nhiễu
    const smooth = frames.map((v, i) => {
      const w = frames.slice(Math.max(0, i - 2), i + 3).filter((n) => n !== null);
      return w.length >= 3 ? median(w) : null;
    });
    // Mỗi ô lưới nhận cao độ chiếm đa số
    const perSlot = ((60 / bpm) * grid * sr) / hop;
    const offset = size / 2 / hop;
    const slots = [];
    for (let s = 0; ; s++) {
      const a = Math.max(0, Math.round(s * perSlot - offset));
      const b = Math.min(smooth.length, Math.round((s + 1) * perSlot - offset));
      if (a >= smooth.length || b <= a) break;
      const part = smooth.slice(a, b);
      const voiced = part.filter((n) => n !== null);
      slots.push({
        midi: voiced.length >= part.length * 0.5 ? Math.round(median(voiced)) : null,
        // ngắt hơi quanh ranh giới ô: coi là bắt đầu nốt mới
        attack: quiet.slice(Math.max(0, a - Math.ceil(part.length * 0.3)), a + Math.ceil(part.length * 0.3)).some(Boolean),
      });
    }
    while (slots.length && slots[0].midi === null) slots.shift();
    while (slots.length && slots[slots.length - 1].midi === null) slots.pop();
    const notes = [];
    for (const s of slots) {
      const last = notes[notes.length - 1];
      if (last && last.midi === s.midi && (s.midi === null || !s.attack)) last.beats += grid;
      else notes.push({ midi: s.midi, beats: grid });
    }
    return notes;
  }

  const api = { detectPitch, transcribe, freqToMidi };
  if (typeof module !== "undefined") module.exports = api;
  else root.Pitch = api;
})(this);
