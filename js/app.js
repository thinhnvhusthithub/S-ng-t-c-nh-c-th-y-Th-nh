(function () {
  const $ = (id) => document.getElementById(id);
  const say = (msg, bad) => { $("status").textContent = msg; $("status").className = bad ? "bad" : ""; };
  let recorder = null, audioCtx = null, synth = null;

  const ctx = () => (audioCtx ||= new (window.AudioContext || window.webkitAudioContext)());
  const settings = () => ({
    title: $("title").value || "Bài hát mới",
    composer: $("composer").value,
    beatsPerBar: Number($("meter").value),
    bpm: Math.min(999, Math.max(40, Number($("bpm").value) || 90)),
    program: Number($("instrument").value),
    lyrics: $("lyrics").value,
  });
  const notes = () => {
    const list = Music.parseNotes($("notes").value);
    if (!list.some((n) => n.midi !== null)) throw new Error("Chưa có nốt nào. Hãy thu âm hoặc gõ nốt.");
    return list;
  };

  function render() {
    if (document.body.dataset.mode === "nghich" && !$("notes").value.trim()) {
      $("paper").innerHTML = "";
      say("Hãy chọn ảnh bản nhạc.");
      return null;
    }
    try {
      const visual = ABCJS.renderAbc("paper", Music.toAbc(notes(), settings()), { responsive: "resize", staffwidth: 700 })[0];
      say("");
      return visual;
    } catch (e) {
      $("paper").innerHTML = "";
      say(e.message, true);
      return null;
    }
  }

  async function analyse(blob) {
    say("Đang phân tích…");
    try {
      const audio = await ctx().decodeAudioData(await blob.arrayBuffer());
      if (audio.duration > 420) return say("Đoạn ghi dài quá 7 phút, hãy cắt ngắn hơn.", true);
      await new Promise((r) => setTimeout(r, 30));
      const found = Pitch.transcribe(audio.getChannelData(0), audio.sampleRate, settings().bpm, Number($("grid").value));
      if (!found.length) return say("Không nghe rõ giai điệu. Hãy hát to hơn, ở nơi yên tĩnh.", true);
      setMode("thuan");
      $("notes").value = Music.formatNotes(found);
      $("lyrics").value = "";
      render();
    } catch (e) {
      say("Không đọc được âm thanh: " + e.message, true);
    }
  }

  // Đọc ảnh bản nhạc -> nốt
  function toCanvas(img, angle) {
    const k = Math.min(1, 2400 / img.naturalWidth);
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2);
    g.rotate((angle * Math.PI) / 180);
    g.drawImage(img, -c.width / 2, -c.height / 2, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height).data;
    const gray = new Uint8Array(c.width * c.height);
    for (let i = 0; i < gray.length; i++) gray[i] = (px[i * 4] * 3 + px[i * 4 + 1] * 6 + px[i * 4 + 2]) / 10;
    return { gray, w: c.width, h: c.height };
  }
  // Góc nghiêng: góc làm các dòng kẻ dồn gọn vào ít hàng nhất
  function skew({ gray, w, h }) {
    let best = 0, bestScore = -1;
    for (let a = -4; a <= 4; a += 0.25) {
      const t = Math.tan((a * Math.PI) / 180);
      const rows = new Float64Array(h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x += 3) {
          if (gray[y * w + x] > 150) continue;
          const yy = Math.round(y + (x - w / 2) * t);
          if (yy >= 0 && yy < h) rows[yy]++;
        }
      let score = 0;
      for (const v of rows) score += v * v;
      if (score > bestScore * 1.02 || bestScore < 0) { best = a; bestScore = score; }
      else if (score > bestScore && Math.abs(a) < Math.abs(best)) { best = a; bestScore = score; }
    }
    return best;
  }

  $("image").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    say("Đang đọc ảnh…");
    try {
      const url = URL.createObjectURL(file);
      const img = $("preview");
      img.src = url;
      await img.decode();
      img.hidden = false;
      await new Promise((r) => setTimeout(r, 30));
      let data = toCanvas(img, 0);
      const angle = skew(data);
      if (Math.abs(angle) >= 0.25) data = toCanvas(img, angle);
      const found = OMR.recognize(data.gray, data.w, data.h);
      if (!found.notes.some((n) => n.midi !== null))
        return say("Không tìm thấy nốt. Hãy dùng ảnh rõ hơn, chụp thẳng, chỉ gồm phần bản nhạc.", true);
      setMode("nghich");
      $("notes").value = Music.formatNotes(found.notes);
      $("lyrics").value = "";
      render();
      say(`Đọc được ${found.staves} dòng nhạc. Hãy đối chiếu với ảnh, chọn BPM rồi bấm Phát.`);
    } catch (err) {
      say("Không đọc được ảnh: " + err.message, true);
    }
    e.target.value = "";
  };

  // 4 tiếng gõ đếm nhịp trước khi thu
  function countIn(bpm) {
    const c = ctx(), beat = 60 / bpm;
    for (let i = 0; i < 4; i++) {
      const osc = c.createOscillator(), gain = c.createGain(), t = c.currentTime + i * beat;
      osc.frequency.value = i ? 880 : 1320;
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    }
    return new Promise((r) => setTimeout(r, beat * 4000));
  }

  $("record").onclick = async () => {
    if (recorder) return recorder.stop();
    $("record").disabled = true;
    try {
      stop();
      await ctx().resume();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
      say("Nghe 4 nhịp đếm rồi bắt đầu hát…");
      await countIn(settings().bpm);
      const chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recorder = null;
        $("record").textContent = "🎤 Thu âm";
        analyse(new Blob(chunks));
      };
      recorder.start();
      $("record").textContent = "⏹ Dừng thu";
      say("Đang thu… hát tách từng tiếng (la, la, la) để nhận nốt chính xác hơn.");
    } catch (e) {
      say("Không mở được micro: " + e.message, true);
    } finally {
      $("record").disabled = false;
    }
  };

  $("file").onchange = (e) => e.target.files[0] && analyse(e.target.files[0]);

  function stop() {
    if (synth) { synth.stop(); synth = null; }
  }
  $("stop").onclick = stop;

  $("play").onclick = async () => {
    const visual = render();
    if (!visual) return;
    stop();
    try {
      await ctx().resume();
      say("Đang tải tiếng nhạc cụ…");
      const s = new ABCJS.synth.CreateSynth();
      await s.init({ visualObj: visual, audioContext: ctx(), options: {} });
      await s.prime();
      synth = s;
      s.start();
      say("Đang phát.");
    } catch (e) {
      say("Không phát được (cần mạng để tải tiếng nhạc cụ): " + (e.message || e.status || e), true);
    }
  };

  $("suggest").onclick = () => {
    try {
      $("lyrics").value = Lyrics.generate($("theme").value, Music.syllableSlots(notes(), settings().beatsPerBar));
      render();
    } catch (e) {
      say(e.message, true);
    }
  };

  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const fileName = (ext) => (settings().title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "ban-nhac") + ext;

  $("midi").onclick = () => {
    try { download(new Blob([Music.toMidi(notes(), settings())], { type: "audio/midi" }), fileName(".mid")); }
    catch (e) { say(e.message, true); }
  };

  // PDF: vẽ mỗi dòng nhạc thành ảnh (giữ đúng dấu tiếng Việt) rồi xếp vào trang A4
  $("pdf").onclick = async () => {
    const box = document.createElement("div");
    box.style.cssText = "position:absolute;left:-9999px;top:0;width:800px;color:#000";
    document.body.appendChild(box);
    try {
      ABCJS.renderAbc(box, Music.toAbc(notes(), settings()), { staffwidth: 700, oneSvgPerLine: true });
      const pdf = new jspdf.jsPDF({ unit: "mm", format: "a4" });
      let y = 12;
      for (const svg of box.querySelectorAll("svg")) {
        const w = Number(svg.getAttribute("width")) || svg.getBoundingClientRect().width;
        // chừa thêm lề dưới để không cụt đuôi chữ (g, y, dấu nặng)
        const h = (Number(svg.getAttribute("height")) || svg.getBoundingClientRect().height) + 8;
        const copy = svg.cloneNode(true);
        copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        copy.setAttribute("color", "#000");
        copy.setAttribute("width", w);
        copy.setAttribute("height", h);
        copy.removeAttribute("style");
        const img = new Image();
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = w * 3;
        canvas.height = h * 3;
        const g = canvas.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.drawImage(img, 0, 0, canvas.width, canvas.height);
        const mmW = 190, mmH = (h / w) * mmW;
        if (y + mmH > 285) { pdf.addPage(); y = 12; }
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", 10, y, mmW, mmH, undefined, "FAST");
        y += mmH;
      }
      pdf.save(fileName(".pdf"));
      say("Đã tạo file PDF.");
    } catch (e) {
      say("Không tạo được PDF: " + e.message, true);
    } finally {
      box.remove();
    }
  };

  // Hai chiều dùng riêng ô nốt và lời
  const saved = { thuan: { notes: $("notes").value, lyrics: "" }, nghich: { notes: "", lyrics: "" } };
  function setMode(mode) {
    const old = document.body.dataset.mode;
    if (mode === old) return;
    if (recorder) recorder.stop();
    stop();
    saved[old] = { notes: $("notes").value, lyrics: $("lyrics").value };
    document.body.dataset.mode = mode;
    $("notes").value = saved[mode].notes;
    $("lyrics").value = saved[mode].lyrics;
    for (const b of document.querySelectorAll("[data-go]")) b.setAttribute("aria-pressed", b.dataset.go === mode);
    history.replaceState(null, "", "#" + mode);
    say("");
    render();
  }
  for (const b of document.querySelectorAll("[data-go]")) b.onclick = () => setMode(b.dataset.go);

  for (const name of Object.keys(Lyrics.THEMES)) $("theme").add(new Option(name, name));
  for (const id of ["title", "composer", "meter", "bpm", "instrument", "notes", "lyrics"]) $(id).addEventListener("change", render);
  render();
  if (location.hash === "#nghich") setMode("nghich");
})();
