# Cờ Vua Chibi 3D — Đại Chiến 5 Đế Chế

Bộ source TypeScript + Three.js + Vite được xây dựng lại theo kiến trúc module sạch từ bản mẫu `co_vua_3d_dai_chien_de_che.html`, nâng cấp toàn bộ quân cờ sang phong cách **Chibi 3D** và hệ thống **animation 60 FPS mượt mà**.

## Cấu trúc thư mục

- `src/data/empires.ts` — Dữ liệu 5 đế chế lịch sử (Nhật Bản, Anh Quốc, La Mã, Đại Minh, Ai Cập Saladin) và tên từng binh chủng.
- `src/engine/chessEngine.ts` — Luật cờ vua chuẩn FIDE (Nhập thành, Bắt tốt qua đường, Phong cấp, Chiếu/Chiếu hết/Hòa) + AI Minimax Alpha-Beta (3 cấp độ).
- `src/audio/soundEngine.ts` — Hiệu ứng âm thanh Web Audio API (chọn quân, bước đi, ngựa nhảy, chém kiếm ăn quân, chiếu tướng, chiếu hết).
- `src/scene/boardBuilder.ts` — Bàn cờ cẩm thạch 3D, khung gỗ óc chó viền vàng, vòng sáng nước đi hợp lệ & hào quang báo chiếu.
- `src/scene/chibiBuilder.ts` — Bộ dựng quân cờ Chibi 3D (đầu to biểu cảm Anime, má hồng, giáp trụ đặc trưng 5 đế chế, chiến mã Chibi 4 chân khớp động, thành quách mini có cờ bay).
- `src/scene/sceneController.ts` — Điều khiển scene 3D, camera lerp mượt, idle breathing, hoạt ảnh di chuyển/nhảy ngựa, đòn chém lưỡi liềm 3D + tia lửa + rung camera, và phòng tập trận 3D.
- `src/main.ts` & `src/styles.css` — Giao diện HUD tiếng Việt, tooltip binh chủng, chọn đế chế, lịch sử nước đi SAN, modal phong cấp và phòng soi giáp trụ.

## Chạy local

```bash
npm install
npm run dev
```

Mở trình duyệt tại: `http://localhost:5175/`

## Build bản phát hành

```bash
npm run build
```
