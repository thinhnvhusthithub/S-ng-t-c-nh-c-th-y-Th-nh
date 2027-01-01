// Đọc ảnh bản nhạc in (một bè, khóa Sol) thành danh sách nốt. Chạy hoàn toàn trên trình duyệt.
(function (root) {
  const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
  const SEMI = [0, 2, 4, 5, 7, 9, 11];

  function binarize(gray) {
    const hist = new Array(256).fill(0);
    for (const v of gray) hist[v]++;
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wb = 0, sb = 0, best = 0, t = 128;
    for (let i = 0; i < 256; i++) {
      wb += hist[i];
      const wf = gray.length - wb;
      if (!wb || !wf) continue;
      sb += i * hist[i];
      const v = wb * wf * (sb / wb - (sum - sb) / wf) ** 2;
      if (v > best) { best = v; t = i; }
    }
    // nới ngưỡng để giữ được dòng kẻ mảnh, màu nhạt
    t = Math.min(225, t + (255 - t) * 0.25);
    const out = new Uint8Array(gray.length);
    for (let i = 0; i < gray.length; i++) out[i] = gray[i] <= t ? 1 : 0;
    return out;
  }

  function findStaves(bin, w, h) {
    // lượt 1: dòng nhạc dài; lượt 2: dòng cuối ngắn (ngoài vùng đã tìm được)
    const staves = groupLines(bin, w, h, w * 0.25, []);
    return staves.concat(groupLines(bin, w, h, w * 0.08, staves)).sort((a, b) => a.lines[0].y - b.lines[0].y);
  }

  function groupLines(bin, w, h, minRun, done) {
    // dòng kẻ: hàng có đoạn đen dài (cho phép đứt vài điểm)
    const rows = [];
    for (let y = 0; y < h; y++) {
      let run = 0, gapLen = 0, best = 0, start = 0, x0 = 0, x1 = 0;
      for (let x = 0; x < w; x++) {
        if (bin[y * w + x]) {
          if (!run) start = x;
          run = x - start + 1; gapLen = 0;
          if (run > best) { best = run; x0 = start; x1 = x; }
        } else if (run && ++gapLen > 2) run = 0;
      }
      const taken = done.some((s) => y > s.lines[0].y - 3 * s.gap && y < s.lines[4].y + 3 * s.gap);
      if (best > minRun && !taken) rows.push({ y, x0, x1 });
    }
    const lines = [];
    for (const r of rows) {
      const last = lines[lines.length - 1];
      if (last && r.y - last.bottom <= 1) {
        last.bottom = r.y; last.x0 = Math.min(last.x0, r.x0); last.x1 = Math.max(last.x1, r.x1);
      } else lines.push({ top: r.y, bottom: r.y, x0: r.x0, x1: r.x1 });
    }
    for (const l of lines) l.y = (l.top + l.bottom) / 2;
    const staves = [];
    for (let i = 0; i + 4 < lines.length; i++) {
      const five = lines.slice(i, i + 5);
      const gaps = [1, 2, 3, 4].map((k) => five[k].y - five[k - 1].y);
      const gap = (five[4].y - five[0].y) / 4;
      if (gap < 4 || gaps.some((g) => Math.abs(g - gap) > Math.max(1.5, gap * 0.15))) continue;
      staves.push({
        lines: five, gap,
        thick: Math.max(...five.map((l) => l.bottom - l.top + 1)),
        x0: Math.min(...five.map((l) => l.x0)), x1: Math.max(...five.map((l) => l.x1)),
      });
      i += 4;
    }
    return staves;
  }

  function removeLines(bin, w, h, staves) {
    const out = bin.slice();
    for (const s of staves) {
      const g = Math.round(s.gap);
      const ys = s.lines.map((l) => l.y);
      for (let k = 1; k <= 4; k++) ys.push(ys[0] - k * s.gap, s.lines[4].y + k * s.gap); // dòng kẻ phụ
      ys.forEach((ly, idx) => {
        const main = idx < 5;
        for (let x = 0; x < w; x++) {
          let y = Math.round(ly);
          if (!bin[y * w + x]) y = bin[(y - 1) * w + x] ? y - 1 : y + 1;
          if (y < 0 || y >= h || !bin[y * w + x]) continue;
          let a = y, b = y;
          while (a > 0 && bin[(a - 1) * w + x] && y - a < g) a--;
          while (b < h - 1 && bin[(b + 1) * w + x] && b - y < g) b++;
          if (b - a + 1 <= s.thick + (main ? 1 : 2)) for (let j = a; j <= b; j++) out[j * w + x] = 0;
        }
      });
    }
    return out;
  }

  // thành phần liên thông trong khung [x0,x1) x [y0,y1) của các điểm có giá trị val
  function components(img, w, x0, y0, x1, y1, val = 1) {
    const bw = x1 - x0, bh = y1 - y0, seen = new Uint8Array(bw * bh), list = [];
    for (let i = 0; i < bw * bh; i++) {
      if (seen[i] || img[(y0 + ((i / bw) | 0)) * w + x0 + (i % bw)] !== val) continue;
      seen[i] = 1;
      const stack = [i];
      const c = { x0: 1e9, y0: 1e9, x1: -1, y1: -1, n: 0, sx: 0, sy: 0, edge: false };
      while (stack.length) {
        const p = stack.pop(), px = p % bw, py = (p / bw) | 0, x = x0 + px, y = y0 + py;
        c.n++; c.sx += x; c.sy += y;
        c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
        if (!px || !py || px === bw - 1 || py === bh - 1) c.edge = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = px + dx, ny = py + dy, q = ny * bw + nx;
          if (nx < 0 || ny < 0 || nx >= bw || ny >= bh || seen[q] || img[(y0 + ny) * w + x0 + nx] !== val) continue;
          seen[q] = 1; stack.push(q);
        }
      }
      c.w = c.x1 - c.x0 + 1; c.h = c.y1 - c.y0 + 1; c.cx = c.sx / c.n; c.cy = c.sy / c.n;
      list.push(c);
    }
    return list;
  }

  function readStaff(img, raw, w, h, s) {
    const g = s.gap;
    const y0 = Math.max(0, Math.round(s.lines[0].y - 4 * g)), y1 = Math.min(h, Math.round(s.lines[4].y + 4 * g));
    const x0 = s.x0, x1 = Math.min(w, s.x1 + 1);
    const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && img[y * w + x] === 1;

    // đoạn dọc liền mạch đi qua quanh y tại cột x
    function vrun(x, y) {
      let yy = null;
      for (let d = 0; d <= g * 0.6 && yy === null; d++) { if (at(x, y - d)) yy = y - d; else if (at(x, y + d)) yy = y + d; }
      if (yy === null) return { top: y, bottom: y, len: 0 };
      let a = yy, b = yy, miss = 0;
      for (let j = yy - 1; j >= y0 && miss <= 2; j--) if (at(x, j)) { a = j; miss = 0; } else miss++;
      miss = 0;
      for (let j = yy + 1; j < y1 && miss <= 2; j++) if (at(x, j)) { b = j; miss = 0; } else miss++;
      return { top: a, bottom: b, len: b - a + 1 };
    }
    // tìm đuôi nốt cạnh đầu nốt
    function findStem(cx, cy) {
      let best = null;
      for (const side of [1, -1]) {
        for (let d = Math.round(g * 0.4); d <= Math.round(g * 0.85); d++) {
          const x = Math.round(cx + side * d), r = vrun(x, Math.round(cy));
          const reach = side > 0 ? cy - r.top : r.bottom - cy; // phải: đuôi đi lên; trái: đuôi đi xuống
          if (reach > 2.3 * g && (!best || reach > best.reach)) best = { x, side, reach, tip: side > 0 ? r.top : r.bottom };
        }
        if (best) break;
      }
      return best;
    }
    // số móc / thanh nối ở đầu đuôi nốt
    function countBeams(stem) {
      let most = 0;
      const dir = stem.side > 0 ? 1 : -1;
      for (const dx of [-0.45, 0.45]) {
        const x = Math.round(stem.x + dx * g);
        let runs = 0, len = 0;
        for (let k = -Math.round(g * 0.3); k <= Math.round(g * 2.1); k++) {
          if (at(x, Math.round(stem.tip + dir * k))) len++;
          else { if (len >= g * 0.28) runs++; len = 0; }
        }
        if (len >= g * 0.28) runs++;
        most = Math.max(most, runs);
      }
      return Math.min(most, 2);
    }

    const symbols = [];
    const blobs = components(img, w, x0, y0, x1, y1);
    let timeEnd = s.x0 + g * 2.8;
    const tall = blobs.filter((b) => b.x0 > s.x0 + g * 2.5 && b.x0 < s.x0 + g * 11 && b.w >= g * 0.9 && b.w <= g * 2.3 &&
      b.h >= g * 1.6 && b.y0 >= s.lines[0].y - g * 0.4 && b.y1 <= s.lines[4].y + g * 0.4);
    for (const a of tall) {
      const full = a.h > g * 3.4;
      const pair = tall.some((b) => b !== a && Math.abs(a.cx - b.cx) < g * 0.6 && Math.abs(a.cy - b.cy) > g * 1.4);
      if (full || pair) timeEnd = Math.max(timeEnd, a.x1 + 1);
    }
    // 1. đầu nốt đặc: giữ lại vùng đặc đủ lớn (loại đuôi, vạch nhịp, thanh nối mảnh)
    const kw = Math.max(1, Math.round(g * 0.32)), kh = Math.max(1, Math.round(g * 0.29));
    const solid = new Uint8Array(w * h);
    for (let y = y0 + kh; y < y1 - kh; y++)
      for (let x = x0 + kw; x < x1 - kw; x++) {
        let n = 0, t = 0;
        for (let j = -kh; j <= kh; j++) for (let i = -kw; i <= kw; i++) { t++; n += img[(y + j) * w + x + i]; }
        if (n >= t * 0.96) solid[y * w + x] = 1;
      }
    for (const c of components(solid, w, x0, y0, x1, y1)) {
      if (c.w > g * 1.1 || c.h > g * 0.9 || c.cx < timeEnd) continue;
      const stem = findStem(c.cx, c.cy);
      if (stem) symbols.push({ type: "note", x: c.cx, y: c.cy, beats: 1 / 2 ** countBeams(stem) });
    }
    // 2. đầu nốt rỗng (trắng, tròn)
    // tìm lỗ trên cả ảnh đã xoá dòng kẻ (nốt nằm trên dòng) và ảnh gốc (nốt nằm trong khe)
    const holes = [...components(img, w, x0, y0, x1, y1, 0), ...components(raw, w, x0, y0, x1, y1, 0)];
    for (const hole of holes) {
      if (hole.x0 < timeEnd) continue;
      if (hole.edge || hole.w < g * 0.25 || hole.w > g * 1.2 || hole.h < g * 0.2 || hole.h > g * 0.95) continue;
      const cx = (hole.x0 + hole.x1) / 2, cy = (hole.y0 + hole.y1) / 2;
      if (symbols.some((n) => Math.abs(n.x - cx) < g * 0.8 && Math.abs(n.y - cy) < g * 0.8)) continue;
      // dấu thăng / bình có nét dọc dài ở cả hai bên lỗ
      const side = (dir) => {
        let best = 0;
        for (let d = 0; d <= g * 0.35; d++) {
          const r = vrun(Math.round((dir > 0 ? hole.x1 + 1 : hole.x0 - 1) + dir * d), Math.round(cy));
          best = Math.max(best, r.len);
        }
        return best;
      };
      if (side(1) > g * 1.6 && side(-1) > g * 1.6) continue;
      const stem = findStem(cx, cy);
      if (stem) symbols.push({ type: "note", x: cx, y: cy, beats: 2 });
      else {
        // bề rộng đầu nốt: đếm phần mực liền hai bên lỗ
        let left = 0, right = 0;
        const my = Math.round(cy);
        while (left < g * 1.5 && at(hole.x0 - 1 - left, my)) left++;
        while (right < g * 1.5 && at(hole.x1 + 1 + right, my)) right++;
        const width = hole.w + left + right;
        const onGrid = Math.abs((s.lines[4].y - cy) / (g / 2) - Math.round((s.lines[4].y - cy) / (g / 2))) < 0.45;
        if (onGrid && left >= g * 0.25 && right >= g * 0.25 && width >= g * 1.15 && width <= g * 2.3 && hole.w >= g * 0.4 && hole.h >= g * 0.4)
          symbols.push({ type: "note", x: cx, y: cy, beats: 4 });
      }
    }
    symbols.sort((a, b) => a.x - b.x);
    const firstNote = symbols.length ? symbols[0].x : x1;
    const nearNote = (b) => symbols.some((n) => n.x > b.x0 - g * 0.5 && n.x < b.x1 + g * 0.5 && n.y > b.y0 - g * 0.5 && n.y < b.y1 + g * 0.5);

    // 3. dấu hoá và dấu lặng
    const accidentals = [], rests = [];
    for (const b of blobs) {
      if (b.x0 < s.x0 + g * 2.8 || nearNote(b) || b.w > g * 1.6 || b.w < g * 0.4) continue;
      const cols = [];
      for (let x = b.x0; x <= b.x1; x++) {
        let run = 0, best = 0, end = 0;
        for (let y = b.y0; y <= b.y1; y++) {
          run = at(x, y) ? run + 1 : 0;
          if (run > best) { best = run; end = y; }
        }
        if (best > Math.max(g * 1.4, b.h * 0.6)) {
          const last = cols[cols.length - 1];
          if (last && x - last.x1 <= 1) { last.x1 = x; last.top = Math.min(last.top, end - best + 1); last.bottom = Math.max(last.bottom, end); }
          else cols.push({ x0: x, x1: x, top: end - best + 1, bottom: end });
        }
      }
      const fill = b.n / (b.w * b.h);
      if (b.h >= g * 1.8 && b.h <= g * 3.6 && cols.length === 2) {
        const natural = cols[1].top - cols[0].top > g * 0.4 && cols[1].bottom - cols[0].bottom > g * 0.4;
        accidentals.push({ alter: natural ? 0 : 1, x: b.cx, y: (b.y0 + b.y1) / 2 });
      } else if (b.h >= g * 1.8 && b.h <= g * 3.4 && cols.length === 1 && cols[0].x0 - b.x0 < b.w * 0.3 && b.w <= g * 1.2) {
        accidentals.push({ alter: -1, x: b.cx, y: b.y1 - g * 0.5 });
      }
      if (b.x0 > timeEnd && !(accidentals.length && Math.abs(accidentals[accidentals.length - 1].x - b.cx) < 1)) {
        const mid = (b.cy - s.lines[0].y) / g;
        const tallest = cols.length ? Math.max(...cols.map((c) => c.bottom - c.top + 1)) : 0;
        if (b.h >= g * 2.3 && b.h <= g * 3.6 && b.w >= g * 0.6 && cols.length <= 1 && tallest < b.h * 0.75 && mid > 1 && mid < 3)
          rests.push({ type: "rest", x: b.cx, beats: 1 });
        else if (b.h >= g * 1.3 && b.h < g * 2.2 && b.w >= g * 0.6 && cols.length === 0 && fill < 0.6 && mid > 1 && mid < 3)
          rests.push({ type: "rest", x: b.cx, beats: 0.5 });
        else if (b.w >= g * 0.8 && b.h >= g * 0.3 && b.h <= g * 0.9 && fill > 0.85 && mid > 0.9 && mid < 2.1)
          rests.push({ type: "rest", x: b.cx, beats: mid < 1.5 ? 4 : 2 });
      }
    }

    // 4. chấm dôi
    for (const n of symbols) {
      const dot = blobs.find((b) => b.x0 > n.x + g * 0.7 && b.x0 < n.x + g * 1.9 && Math.abs(b.cy - n.y) < g * 0.8 &&
        b.w >= g * 0.2 && b.w <= g * 0.6 && b.h >= g * 0.2 && b.h <= g * 0.6 && b.n > b.w * b.h * 0.6);
      if (dot) n.beats *= 1.5;
    }

    // cao độ: đếm bậc từ dòng dưới cùng (Mi4) của khóa Sol
    const stepOf = (y) => 30 + Math.round((s.lines[4].y - y) / (g / 2)); // 30 = E4
    const keySig = {};
    const local = [];
    for (const a of accidentals) {
      const step = stepOf(a.y);
      if (a.x < firstNote - g * 2.2) keySig[step % 7] = a.alter;
      else local.push({ ...a, step });
    }
    // vạch nhịp: nét dọc mảnh cao đúng bằng khuông
    const bars = [];
    for (const b of blobs)
      if (b.w <= g * 0.8 && Math.abs(b.y0 - s.lines[0].y) < g * 0.5 && Math.abs(b.y1 - s.lines[4].y) < g * 0.5) bars.push(b.cx);

    const inBar = {};
    const events = [...symbols, ...rests, ...bars.map((x) => ({ type: "bar", x }))].sort((a, b) => a.x - b.x);
    const out = [];
    for (const e of events) {
      if (e.type === "bar") { for (const k in inBar) delete inBar[k]; continue; }
      if (e.type === "rest") { out.push({ midi: null, beats: e.beats }); continue; }
      const step = stepOf(e.y);
      const a = local.find((a) => a.step === step && e.x - a.x > 0 && e.x - a.x < g * 2.6);
      if (a) inBar[step] = a.alter;
      const alter = step in inBar ? inBar[step] : keySig[step % 7] || 0;
      out.push({ midi: 12 * (Math.floor(step / 7) + 1) + SEMI[step % 7] + alter, beats: e.beats });
    }
    return out;
  }

  // gray: Uint8Array độ sáng, kích thước w x h
  function recognize(gray, w, h) {
    let bin = binarize(gray);
    let staves = findStaves(bin, w, h);
    if (staves.length && staves[0].gap < 13) {
      // ảnh nhỏ: phóng to (nội suy) để thấy rõ ký hiệu
      const k = Math.min(4, Math.ceil(15 / staves[0].gap));
      const W = w * k, H = h * k, big = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) {
        const fy = Math.min(h - 1.001, Math.max(0, (y + 0.5) / k - 0.5)), iy = fy | 0, dy = fy - iy;
        for (let x = 0; x < W; x++) {
          const fx = Math.min(w - 1.001, Math.max(0, (x + 0.5) / k - 0.5)), ix = fx | 0, dx = fx - ix, p = iy * w + ix;
          big[y * W + x] = (gray[p] * (1 - dx) + gray[p + 1] * dx) * (1 - dy) + (gray[p + w] * (1 - dx) + gray[p + w + 1] * dx) * dy;
        }
      }
      w = W; h = H; bin = binarize(big); staves = findStaves(bin, w, h);
    }
    const clean = removeLines(bin, w, h, staves);
    return { staves: staves.length, notes: staves.flatMap((s) => readStaff(clean, bin, w, h, s)) };
  }

  const api = { recognize };
  if (typeof module !== "undefined") module.exports = api;
  else root.OMR = api;
})(this);
