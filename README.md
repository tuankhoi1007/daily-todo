# Glass Daily

Ứng dụng việc trong ngày, nằm sát mép màn hình. Kéo widget sang mép trái, phải, trên hoặc dưới. Trái và phải là thanh dọc. Trên và dưới là viên thuốc ngang, mở vào trong. Việc có hạn thì hiện đồng hồ thời gian còn lại.

Chạy trên Windows 10, Windows 11 và macOS 11 trở lên. Máy Windows chưa có WebView2 sẽ được trình cài đặt tải thêm lúc cài.

## Tải về

Bản cài đặt nằm ở [Releases](https://github.com/tuankhoi1007/daily-todo/releases).

- Windows: `Glass.Daily_0.1.0_x64-setup.exe`
- macOS: file `.dmg` cùng phiên bản. Kéo Glass Daily vào Applications. Lần đầu macOS có thể chặn app chưa ký; bấm phải vào app, chọn Mở, rồi Mở lần nữa.

Không cần cài Node hay Rust.

Sau khi cài, app nằm ở khay hệ thống (menu bar trên macOS). Đưa chuột vào mép mà widget đang neo để mở thanh. Mặc định là mép trái, phía trên. Trên macOS 26, bảng mở rộng dùng Liquid Glass; tab và thẻ nhanh dùng kính mờ của hệ thống để luôn đọc rõ trên nền trắng. Các bản macOS cũ hơn dùng hiệu ứng mờ của hệ thống.

## Tính năng đã thêm

### Neo bốn mép

- Kéo rồi thả: widget bám mép gần nhất trong bốn mép màn hình.
- Thả gần một góc thì mép trái hoặc phải được giữ, trừ khi mép trên hoặc dưới gần hơn rõ (72px). Thanh dọc vì vậy không nhảy ngang khi tay vừa chạm góc.
- Trái và phải giữ tab dọc như trước. Bản lề đầu neo cạnh trên của tab để chế độ lớn hơn nở xuống. Bản lề cuối neo cạnh dưới.
- Trên và dưới thành viên thuốc ngang. Rê hoặc bấm thì thẻ mở vào phía trong màn hình. Danh sách việc vẫn xếp dọc để đọc được tiêu đề.
- Cài đặt có bốn mép sẵn: Trên, Trái, Phải, Dưới. Cài đặt cũ theo góc màn hình được chuyển sang mép tương ứng.

### Hạn chót

- Mỗi việc có thể có hạn, gồm cả ngày và giờ. Việc không hạn trông như cũ.
- Chọn hạn ngay lúc thêm việc, hoặc thêm sau. Mốc nhanh: 1 giờ nữa, cuối hôm nay (23:59, sang ngày hôm sau nếu giờ đó đã qua), sáng mai 09:00, hoặc tự chọn.
- Đồng hồ hiện thời gian còn lại. Đầy khi còn từ 24 giờ trở lên, cạn dần trong 24 giờ cuối, trống và nhấp nhẹ khi quá hạn.
- Rê hoặc bấm đồng hồ để đọc chữ, ví dụ "còn 2 giờ" hoặc "quá hạn 15 phút".
- Đồng hồ nằm trên việc chưa xong, về phía mép mà widget thu vào. Tab mép cũng hiện các việc chưa xong có hạn, việc gần hạn đứng trước, tối đa 4 rồi đến +N. Tính cả việc hôm nay và việc sắp tới.
- Việc đã xong thì ẩn đồng hồ.
- Kiểu đồng hồ chọn một lần trong Cài đặt và áp cho mọi việc: pin, cốc nước, đồng hồ cát. Mặc định là cốc nước.

## User flow

### Đặt widget

1. Kéo tab, hoặc kéo phần đầu của bảng đầy đủ.
2. Thả gần mép muốn neo.
3. Đưa chuột vào tab để mở thẻ nhanh. Bấm một việc, hoặc nút mở rộng, để vào bảng đầy đủ.

### Thêm một việc có hạn

1. Gõ tên việc ở ô trên cùng của thẻ nhanh hoặc của bảng đầy đủ.
2. Đổi ngày nếu việc không thuộc hôm nay.
3. Bấm **Hạn**.
4. Chọn **1 giờ nữa**, **Cuối hôm nay**, **Sáng mai**, hoặc **Tự chọn**.
5. Nhấn Enter.
6. Trước khi lưu, nút Hạn hiện giờ đã chọn. Sau khi lưu, việc có đồng hồ trên dòng việc và trên tab mép.

### Đổi hoặc bỏ hạn

- Việc hôm nay: bấm việc để mở chi tiết. **Thêm hạn**, **Đổi hạn** và **Bỏ hạn** nằm phía trên ghi chú.
- Việc của ngày khác: trong mục sắp tới, bấm **Hạn** trên dòng việc đó.

### Đọc đồng hồ

Đồng hồ đầy là còn nhiều thời gian. Nó cạn dần trong ngày cuối. Trống và đổi màu là đã quá hạn. Rê hoặc bấm đồng hồ để đọc số giờ còn lại.

### Đổi kiểu đồng hồ

1. Mở bảng đầy đủ, vào Cài đặt.
2. Ở mục Hạn chót, chọn Pin, Cốc nước hoặc Đồng hồ cát.
3. Ba mẫu xem trước hiện cùng lúc. Kiểu đã chọn áp cho mọi việc.

## Cập nhật

Mỗi lần mở, bản đã cài hỏi GitHub xem có số phiên bản cao hơn không. Nếu có, app tải bộ cài đã ký, cài đè, rồi tự mở lại. Trong Cài đặt có mục Cập nhật để kiểm tra tay.

Bản `0.1.0` đang cài trên máy chưa có mã này, nên không tự cập nhật được. Phải cài tay một lần bản `0.1.1`. Từ bản đó trở đi, release có số cao hơn sẽ tự cài.

## Làm bản tiếp theo

```bash
npm install
npm test
npm run tauri dev
```

`npm test` chạy Vitest. `npx tsc --noEmit` kiểm tra kiểu. App chỉ vẽ bên trong cửa sổ Tauri.

Chỗ sửa chính:

- `src/lib/layout.ts` — neo mép, bản lề, kích thước cửa sổ.
- `src/lib/deadline.ts` — mức đồng hồ, mốc nhanh, nhãn tiếng Việt.
- `src/components/QuickAdd.tsx` — nút Hạn lúc tạo việc.
- `src/components/DeadlinePicks.tsx` và `src/components/DeadlineMark.tsx` — chọn hạn và vẽ đồng hồ.
- `src/components/TaskDetail.tsx` — đổi hạn của việc đã có.
- `src/db/migrations.ts` — cột `deadline_at`. Cơ sở dữ liệu cũ được thêm cột khi mở app.
- `src/lib/settings.ts` — phiên bản cài đặt 8. Góc neo cũ thành `dock` và `hinge`.
- `src/lib/updates.ts` — kiểm tra và cài bản mới. Số phiên bản nằm trong `src-tauri/tauri.conf.json`.

Phát hành một bản để app tự cập nhật:

1. Tăng `version` trong `src-tauri/tauri.conf.json`.
2. Đưa code đó lên `main`.
3. Gắn tag đúng số đó, ví dụ `git tag v0.1.1` rồi `git push origin v0.1.1`.

GitHub sẽ build bộ cài Windows và macOS, ký bằng khóa trong secret `TAURI_SIGNING_PRIVATE_KEY`, và đăng `latest.json`. Khóa bí mật không nằm trong git. Bản sao ở máy này nằm trong thư mục `.tauri` của người dùng, ngoài repo. Mất cả secret lẫn file đó thì các bản đã cài không nhận được bản sau.
