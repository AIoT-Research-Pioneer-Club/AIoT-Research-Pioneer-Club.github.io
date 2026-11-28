# AIoT-Research-Pioneer-Club.github.io

Trang cuộc thi **Jetson AI Racer Challenge – Fall 2026** (FPT University), có bảng xếp hạng trực tiếp Vòng loại Speed Track.

## Cấu trúc

| File | Nội dung |
| --- | --- |
| `index.html` | Trang chính: hero, bảng xếp hạng, cách tính điểm, lịch thi |
| `assets/css/style.css` | Màu, font và bố cục theo poster của cuộc thi |
| `assets/js/leaderboard.js` | Đọc Google Sheet và vẽ bảng xếp hạng, tự tải lại mỗi 15 giây |
| `assets/img/` | Backdrop sân khấu (`backdrop-*.webp`, nền hero trên màn hình rộng) và 2 ảnh cắt từ backdrop cho điện thoại (`hero-title.webp`, `hero-car.webp`) |

## Bảng xếp hạng trực tiếp

Dữ liệu lấy từ sheet **SpeedTrack_FA2026 – Bảng tính điểm theo phiếu chấm**: các cột tự tính ở sheet `Nhập điểm` (vùng `B7:AH20`) và tham số ở sheet `Tham số` (`B5:B9`).

- Sheet phải được chia sẻ ở chế độ **Bất kỳ ai có đường liên kết – Người xem**. Nếu chưa, trang báo "sheet chưa được chia sẻ công khai".
- Đổi sheet hoặc thêm đội: sửa `CONFIG` ở đầu `assets/js/leaderboard.js` (`sheetId`, `scoreRange`).
- Xem thử với dữ liệu mẫu: thêm `?demo=1` vào cuối đường dẫn.

## Đưa lên GitHub Pages

1. Đẩy toàn bộ thư mục này lên repo `AIoT-Research-Pioneer-Club.github.io`.
2. Trong repo: Settings › Pages › Source: `Deploy from a branch`, nhánh `main`, thư mục `/ (root)`.
3. Trang chạy tại `https://aiot-research-pioneer-club.github.io/`.
