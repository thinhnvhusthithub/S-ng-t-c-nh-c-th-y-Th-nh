# Nhạc Studio

Web app chạy hoàn toàn trên trình duyệt: ngân nga giai điệu → nốt nhạc → nghe bằng nhạc cụ → phổ lời theo chủ đề → tải PDF / MIDI.

## Đưa lên GitHub Pages
1. Đưa toàn bộ file trong thư mục này vào gốc repo (nhánh `main`).
2. Vào **Settings → Pages → Deploy from a branch**, chọn `main` và `/ (root)`.
3. Mở `https://<tên-tài-khoản>.github.io/<tên-repo>/`.

Micro chỉ hoạt động qua HTTPS (GitHub Pages) hoặc `localhost` (`python3 -m http.server`).

## Cách dùng
- Đặt tốc độ (BPM), bấm **Thu âm**, nghe 4 tiếng đếm rồi hát "la la la", tách từng tiếng.
- Sửa nốt trong ô nếu cần: `C4 D4:0.5 R F#4:2` (`R` là dấu lặng, số sau `:` là số phách).
- Chọn chủ đề → **Gợi ý lời**, sau đó tự sửa cho hay hơn.

## Giới hạn
- Chỉ nhận một giai điệu đơn (một giọng, không hợp âm, không nhạc đệm).
- Lời gợi ý ghép từ kho cụm từ có sẵn, xét số tiếng và thanh điệu; đây là bản nháp, chưa phải thơ.
- Khi phát, tiếng nhạc cụ được tải từ mạng (kho SoundFont mặc định của abcjs).

## Kiểm thử
`node tests/test.js`

Thư viện kèm theo trong `vendor/`: abcjs, jsPDF (giấy phép MIT).
