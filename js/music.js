// Chuỗi nốt <-> ABC notation <-> MIDI
(function (root) {
  const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  // "C4 D4:0.5 R F#4:2" (số sau dấu : là số phách, mặc định 1)
  function parseNotes(text) {
    const out = [];
    for (const tok of text.trim().split(/[\s|,]+/).filter(Boolean)) {
      const m = tok.match(/^(?:([A-Ga-g])([#b]?)(\d)|[Rr])(?::(\d+(?:\.\d+)?))?$/);
      if (!m) throw new Error(`Không hiểu nốt "${tok}". Ví dụ đúng: C4, F#4:0.5, Bb3:2, R:1`);
      const beats = m[4] ? Number(m[4]) : 1;
            if (beats <= 0 || beats > 1000 || !Number.isInteger(beats * 4))
        throw new Error(`Trường độ của "${tok}" phải là bội số của 0.25, từ 0.25 đến 16`);
      const midi = m[1]
        ? 12 * (Number(m[3]) + 1) + PC[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0)
        : null;
      out.push({ midi, beats });
    }
    return out;
  }

  const formatNotes = (notes) =>
    notes
      .map((n) => (n.midi === null ? "R" : NAMES[n.midi % 12] + (Math.floor(n.midi / 12) - 1)) + (n.beats === 1 ? "" : ":" + n.beats))
      .join(" ");

  // Giọng: [tên, chủ âm, số dấu hoá (dương = thăng, âm = giáng)]
  const KEYS = [["C", 0, 0], ["G", 7, 1], ["D", 2, 2], ["A", 9, 3], ["E", 4, 4], ["F", 5, -1], ["Bb", 10, -2], ["Eb", 3, -3], ["Ab", 8, -4]];

  function guessKey(notes) {
    const major = [0, 2, 4, 5, 7, 9, 11];
    let best = KEYS[0], bestScore = -1;
    for (const key of KEYS) {
      let score = 0;
      for (const n of notes) {
        if (n.midi === null) continue;
        const deg = (n.midi - key[1] + 120) % 12;
        if (major.includes(deg)) score += n.beats;
      }
      // bài thường kết ở chủ âm
      const last = [...notes].reverse().find((n) => n.midi !== null);
      if (last && last.midi % 12 === key[1]) score += 0.5;
      if (score > bestScore) { best = key; bestScore = score; }
    }
    return best;
  }

  function keySignature(fifths) {
    const sig = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
    const order = fifths > 0 ? "FCGDAEB" : "BEADGCF";
    for (let i = 0; i < Math.abs(fifths); i++) sig[order[i]] = Math.sign(fifths);
    return sig;
  }

  // Ghi một cao độ theo hoá biểu và các dấu hoá đã xuất hiện trong ô nhịp
  function spell(midi, sig, bar, flats) {
    const pc = midi % 12;
    let letter = Object.keys(PC).find((l) => (PC[l] + sig[l] + 12) % 12 === pc);
    let alter = letter ? sig[letter] : 0;
    if (!letter) {
      letter = Object.keys(PC).find((l) => PC[l] === pc);
      if (!letter) {
        alter = flats ? -1 : 1;
        letter = Object.keys(PC).find((l) => PC[l] === (pc - alter + 12) % 12);
      }
    }
    const octave = Math.floor((midi - alter) / 12) - 1;
    const id = letter + octave;
    const current = id in bar ? bar[id] : sig[letter];
    let acc = "";
    if (current !== alter) { acc = alter === 1 ? "^" : alter === -1 ? "_" : "="; bar[id] = alter; }
    const name = octave >= 5 ? letter.toLowerCase() + "'".repeat(octave - 5) : letter + ",".repeat(4 - octave);
    return acc + name;
  }

  // Tách nốt theo ô nhịp (đơn vị: móc kép = 1/4 phách), nốt vắt ô được nối bằng dấu nối
  function toBars(notes, beatsPerBar) {
    const size = beatsPerBar * 4;
    const bars = [[]];
    let used = 0;
    for (const n of notes) {
      let left = Math.round(n.beats * 4), first = true;
      while (left > 0) {
        if (used === size) { bars.push([]); used = 0; }
        let len = Math.min(left, size - used);
        // chỉ dùng các trường độ viết được bằng một hình nốt
        len = [16, 12, 8, 6, 4, 3, 2, 1].find((v) => v <= len);
        left -= len; used += len;
        bars[bars.length - 1].push({ midi: n.midi, len, tie: n.midi !== null && left > 0, cont: !first });
        first = false;
      }
    }
    if (used < size) {
      for (let rest = size - used; rest > 0; ) {
        const len = [16, 12, 8, 6, 4, 3, 2, 1].find((v) => v <= rest);
        bars[bars.length - 1].push({ midi: null, len, tie: false, cont: false });
        rest -= len;
      }
    }
    return bars;
  }

  // Số âm tiết cần cho mỗi dòng nhạc (2 ô nhịp / dòng)
  function syllableSlots(notes, beatsPerBar) {
    const bars = toBars(notes, beatsPerBar);
    const lines = [];
    for (let i = 0; i < bars.length; i += 2)
      lines.push(bars.slice(i, i + 2).flat().filter((e) => e.midi !== null && !e.cont).map((e) => e.midi));
    return lines;
  }

  function toAbc(notes, { title = "Bài hát mới", composer = "", beatsPerBar = 4, bpm = 90, program = 0, lyrics = "" } = {}) {
    const [keyName, , fifths] = guessKey(notes);
    const sig = keySignature(fifths);
    const words = lyrics.trim().split(/\s+/).filter(Boolean);
    const clean = (s) => s.replace(/[\r\n%]/g, " ").trim();
    let w = 0;
    const out = ["X:1", `T:${clean(title)}`];
    if (composer) out.push(`C:${clean(composer)}`);
    out.push(`M:${beatsPerBar}/4`, "L:1/16", `Q:1/4=${bpm}`, `%%MIDI program ${program}`, `K:${keyName}`);
    const bars = toBars(notes, beatsPerBar);
    for (let i = 0; i < bars.length; i += 2) {
      const syl = [];
      const music = bars.slice(i, i + 2).map((bar) => {
        const state = {};
        let pos = 0;
        return bar.map((e) => {
          const space = pos % 4 === 0 && pos ? " " : "";
          pos += e.len;
          if (e.midi === null) return space + "z" + e.len;
          if (words.length) syl.push(e.cont ? "*" : (words[w++] || "*").replace(/[-_*|~\\%]/g, "") || "*");
          return space + spell(e.midi, sig, state, fifths < 0) + e.len + (e.tie ? "-" : "");
        }).join("");
      });
      out.push(music.join(" | ") + (i + 2 >= bars.length ? " |]" : " |"));
      if (syl.length) out.push("w: " + syl.join(" "));
    }
    return out.join("\n");
  }

  function toMidi(notes, { bpm = 90, program = 0 } = {}) {
    const TPB = 480;
    const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
    const us = Math.round(60000000 / bpm);
    const t = [0, 255, 81, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 192, program];
    let delta = 0;
    for (const n of notes) {
      const ticks = Math.round(n.beats * TPB);
      if (n.midi === null) { delta += ticks; continue; }
      t.push(...vlq(delta), 144, n.midi, 90, ...vlq(ticks), 128, n.midi, 0);
      delta = 0;
    }
    t.push(...vlq(delta), 255, 47, 0);
    const len = [t.length >>> 24, (t.length >> 16) & 255, (t.length >> 8) & 255, t.length & 255];
    return new Uint8Array([77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, TPB >> 8, TPB & 255, 77, 84, 114, 107, ...len, ...t]);
  }

  const api = { parseNotes, formatNotes, guessKey, toBars, syllableSlots, toAbc, toMidi };
  if (typeof module !== "undefined") module.exports = api;
  else root.Music = api;
})(this);
