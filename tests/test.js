const assert = require("assert");
const Pitch = require("../js/pitch.js");
const Music = require("../js/music.js");
const Lyrics = require("../js/lyrics.js");

// Thu âm giả lập: C4 E4 G4 (1 phách mỗi nốt), lặp C4 hai lần, ở 90 BPM
const sr = 44100, beat = 60 / 90;
const midis = [60, 64, 67, 60, 60];
const audio = new Float32Array(Math.round(sr * beat * midis.length));
midis.forEach((m, i) => {
  const f = 440 * 2 ** ((m - 69) / 12), start = Math.round(i * beat * sr), len = Math.round(beat * sr * 0.9);
  for (let j = 0; j < len; j++) {
    const env = Math.min(1, j / 400, (len - j) / 400);
    audio[start + j] = 0.4 * env * (Math.sin((2 * Math.PI * f * j) / sr) + 0.3 * Math.sin((4 * Math.PI * f * j) / sr));
  }
});
const found = Pitch.transcribe(audio, sr, 90, 0.5).filter((n) => n.midi !== null);
assert.deepStrictEqual(found.map((n) => n.midi), midis);

const notes = Music.parseNotes("C4 F#4:0.5 Bb3:2 R A4:3");
assert.deepStrictEqual(Music.parseNotes(Music.formatNotes(notes)), notes);
assert.throws(() => Music.parseNotes("H9"));

// Mỗi ô nhịp phải đủ trường độ
for (const bar of Music.toBars(notes, 3)) assert.strictEqual(bar.reduce((s, e) => s + e.len, 0), 12);

// Dấu hoá trong cùng ô nhịp: F# rồi F thường phải có dấu bình
assert.match(Music.toAbc(Music.parseNotes("F#4 F4 C4 C4")), /\^F4 =F4/);

const slots = Music.syllableSlots(Music.parseNotes("C4 D4 E4 G4 A4 G4 E4:2 D4 E4 G4:8"), 4);
for (const theme of Object.keys(Lyrics.THEMES)) {
  const lines = Lyrics.generate(theme, slots).split("\n");
  lines.forEach((l, i) => assert.strictEqual(l.split(" ").filter(Boolean).length, slots[i].length));
}
assert.strictEqual(Music.toMidi(notes)[0], 77);
console.log("Tất cả kiểm thử đạt.");
