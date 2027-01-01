// Phổ lời theo chủ đề: ghép các cụm từ sao cho đủ số âm tiết và dấu thanh thuận theo giai điệu.
(function (root) {
  const THEMES = {
    "Quê hương": "quê; làng; đồng; sông; quê hương; dòng sông; con đò; lũy tre; cánh cò; mái đình; hương lúa; đường làng; khói chiều; bến nước; trăng lên; cánh diều; thương nhớ; đồng lúa chín; tiếng sáo diều; bờ tre xanh; chiều quê yên; ta về đây; cánh cò bay lả; con đò bến cũ; nhớ về nguồn cội",
    "Mùa xuân": "xuân; hoa; nắng; mai; mùa xuân; hoa đào; chồi non; én bay; nắng mới; mưa bụi; lộc biếc; ngàn hoa; tiếng chim; rộn ràng; gió đưa; đất trời; xuân đã về; hoa nở rộ; khắp nẻo đường; én gọi bầy; nắng xuân hồng; ta đón xuân; muôn chồi non hé; đất trời đổi mới; tiếng cười rộn rã",
    "Tình yêu": "yêu; em; anh; thương; yêu thương; bên nhau; ánh mắt; nụ cười; nhớ mong; con tim; hẹn hò; dịu dàng; đợi chờ; trao nhau; lời ru; ngày mai; em có hay; tay nắm tay; anh vẫn chờ; phút ban đầu; lời hẹn xưa; mình có nhau; trọn một đời thương; ánh mắt ai đó; nắng vương tóc em",
    "Mẹ": "mẹ; con; ơn; thương; mẹ hiền; lời ru; bàn tay; tóc bạc; tảo tần; yêu dấu; sớm hôm; vòng tay; giấc mơ; ngày thơ; nhớ thương; bếp lửa; mẹ yêu ơi; con khôn lớn; dáng mẹ gầy; đêm thức trắng; ơn sinh thành; lòng biển rộng; suốt đời con nhớ; bóng mẹ bên thềm; tiếng ru ngọt ngào",
    "Mái trường": "trường; thầy; bạn; lớp; mái trường; thầy cô; bạn bè; trang vở; phấn trắng; bảng đen; sân trường; phượng đỏ; tiếng ve; tuổi thơ; ước mơ; bài giảng; tiếng trống trường; hoa phượng rơi; dưới hàng cây; ngày khai giảng; ta lớn khôn; chở đò sang; bao mùa thi đã qua; nét chữ còn thơ ngây",
    "Biển đảo": "biển; sóng; đảo; khơi; biển xanh; con sóng; cánh buồm; bờ cát; hải âu; đảo xa; chân trời; ngọn gió; con thuyền; bình minh; ra khơi; mặn mà; sóng vỗ bờ; thuyền ra khơi; giữa trùng dương; đèn biển sáng; người giữ đảo; trời nước một màu; tiếng sóng ru ta; cánh hải âu chao nghiêng",
  };

  // Độ cao tương đối của 6 thanh
  function toneLevel(syllable) {
    const s = syllable.normalize("NFD");
    if (/[\u0301\u0303]/.test(s)) return 2; // sắc, ngã
    if (/[\u0300\u0323]/.test(s)) return 0; // huyền, nặng
    return 1; // ngang, hỏi
  }

  function fit(words, pitches, start) {
    let score = 0;
    for (let i = 0; i < words.length; i++) {
      const p = start + i;
      if (p === 0) continue;
      const prev = i ? words[i - 1] : null;
      if (prev === null) continue;
      const dt = Math.sign(toneLevel(words[i]) - toneLevel(prev));
      const dp = Math.sign(pitches[p] - pitches[p - 1]);
      score += dt === dp ? 2 : dt * dp < 0 ? -2 : 0;
    }
    return score;
  }

  // lines: [[midi,...], ...] -> lời, mỗi dòng nhạc một dòng chữ
  function generate(theme, lines, random = Math.random) {
    const bank = (THEMES[theme] || THEMES["Quê hương"]).split("; ").map((p) => p.split(" "));
    const used = new Map();
    return lines.map((pitches) => {
      const best = [{ score: 0, phrases: [] }];
      for (let n = 1; n <= pitches.length; n++) {
        for (const words of bank) {
          const from = n - words.length;
          if (from < 0 || !best[from]) continue;
          const key = words.join(" ");
          const repeat = (used.get(key) || 0) + best[from].phrases.filter((p) => p === key).length;
          // ưu tiên cụm dài (câu liền ý), hạn chế lặp
          const score = best[from].score + fit(words, pitches, from) + words.length * words.length - repeat * 12 + random() * 4;
          if (!best[n] || score > best[n].score) best[n] = { score, phrases: [...best[from].phrases, key] };
        }
      }
      const chosen = best[pitches.length].phrases;
      chosen.forEach((p) => used.set(p, (used.get(p) || 0) + 1));
      return chosen.join(" ");
    }).join("\n");
  }

  const api = { THEMES, toneLevel, generate };
  if (typeof module !== "undefined") module.exports = api;
  else root.Lyrics = api;
})(this);
