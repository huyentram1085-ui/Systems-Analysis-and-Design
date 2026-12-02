# SORA SUSHI V5 – Frontend Demo, bản chuẩn bị bàn giao Backend

## 1. Mở và chạy

1. Giải nén file ZIP, mở thư mục `website_dat_ban` trong Visual Studio Code.
2. Chạy `index.html` bằng **Live Server** (trang chủ là `pages/home.html`).
3. Nhấn `Ctrl + F5` sau khi chuyển từ V4 sang V5 để nhận CSS/JS mới.
4. Có thể thử ở màn hình điện thoại qua DevTools (390 × 844) và điện thoại thật.

**Bản demo không kết nối Backend hoặc MySQL.** Dữ liệu chỉ lưu trong `localStorage` của trình duyệt đang dùng. Không dùng số điện thoại thật hoặc đưa bản có mật khẩu demo lên Internet như một hệ thống thật.

## 2. Tài khoản DEMO

| Vai trò | Username | Password | Màn hình đầu tiên |
|---|---|---|---|
| Nhân viên | `nhanvien` | `123456` | Danh sách đặt bàn |
| Quản lý | `quanly` | `123456` | Danh sách đặt bàn |

Chỉ nhằm thử giao diện. **Không có xác thực hoặc phân quyền an toàn** ở máy chủ.

## 3. Chỉnh sửa từ V4 sang V5

- Giữ giao diện SORA SUSHI và logic BR01–BR05 đã kiểm thử tại V4.
- Dùng ngày giờ địa phương trên trình duyệt, kiểm tra cả ngày không tồn tại (ví dụ 30/02).
- Trường số người cho phép **1–50** để khách có thể tra cứu số lượng khách lớn; bản demo chỉ cho khách tự chọn **một bàn**, không tự ghép bàn, theo đặc tả FR06. Nếu không có bàn đơn phù hợp, giao diện hướng dẫn thay đổi lựa chọn/nhờ nhân viên hỗ trợ, **không tự tạo phiếu chờ**.
- Trang xác nhận thành công chỉ hiển thị phiếu vừa tạo trong **cùng tab** trong khoảng 20 phút, ngăn xem lại phiếu cũ bằng cách mở trực tiếp URL từ tab mới.
- Trang tra cứu yêu cầu nhập lại mã đặt bàn + SĐT, không tái sử dụng quyền đổi/hủy của lần tra cứu trước sau khi mở lại trang. **Đây chỉ là biện pháp UX; xác thực dữ liệu phải ở Backend.**
- Danh sách đặt bàn của Nhân viên có cột Ngày hẹn, chọn “Tất cả ngày / trạng thái / khu vực”, và xử lý bảng ở màn hình hẹp.
- Đặt các chỉnh sửa kiểu chữ/bố cục vào `css/finish-v5.css` để dễ hoàn tác.
- Bổ sung `js/api-client.js` là **mẫu fetch tùy chọn, chưa tích hợp vào ứng dụng**, và `API_INTEGRATION.md` là bản đề xuất để cùng Khoa chốt hợp đồng API.
- Bổ sung `qa/seed_v5.js` để kiểm thử QR hợp lệ và NO_SHOW hợp lệ trên máy local, `qa/cleanup_v5.js` để dọn dữ liệu QA.

## 4. Những gì vẫn CHƯA HOÀN THÀNH

- Chưa tích hợp API HTTP/REST của Khoa.
- Chưa lưu MySQL dùng chung giữa các thiết bị; chưa chống đặt trùng đồng thời bằng transaction tại server.
- Chưa có xác thực password hash/phiên đăng nhập và quyền vai trò ở server.
- Chưa kiểm tra QR token tại server, chưa đo NFR04 bằng Backend.
- Chưa thử được trên Edge/Chrome thật trong môi trường đóng gói. Người dùng cần thử UI thực tế và ghi minh chứng.

## 5. Tài liệu bàn giao

- `API_INTEGRATION.md`: bản hợp đồng API đề xuất (cần Khoa xác nhận).
- `FRONTEND_STATUS.md`: mapping FR01–FR08 / BR01–BR05, mức độ demo so với tích hợp.
- `QA_CHECKLIST_V5.md`: kịch bản QA V5 và hướng dẫn fixture kiểm thử đúng thời gian.
- `js/api-client.js`: client REST tham khảo, **không tự chạy**.

## 6. Quy tắc đã chốt theo nhóm

- BR01: từ 2 giờ đến 30 ngày tính từ thời điểm thao tác.
- BR02: giữ bàn 120 phút, không cộng 15 phút dọn bàn; nhiều bàn cùng khu vực do nhân viên bố trí.
- BR03: NO_SHOW khi phiếu CONFIRMED và quá giờ hẹn **hơn** 15 phút.
- BR04: phiếu CONFIRMED tự đổi thời gian/bàn hoặc hủy khi còn **ít nhất** 60 phút; đổi lịch phải kiểm tra BR01 và BR02.
- BR05: token QR riêng cho phiếu CONFIRMED, hợp lệ trong khoảng ±15 phút; check-in một lần.

Những quy tắc trên **phải được kiểm tra lại trong Backend** khi Khoa tích hợp; điều kiện trong JS không đủ bảo vệ dữ liệu khi nhiều thiết bị.

## 7. Cập nhật theo yêu cầu mới

- Khu vực cố định theo danh mục mặc định: **Tầng 1, Tầng 2, Sân thượng**. Dữ liệu localStorage cũ dùng tên Trong nhà / Ngoài trời / Phòng riêng sẽ được chuyển tên tương ứng khi mở phiên bản mới.
- Mã đặt bàn mới có dạng ngắn `DB` + 5 ký tự chữ/số (ví dụ `DB7K2P`). Các mã cũ vẫn có thể tra cứu.
- Quản lý đăng nhập vào Danh sách đặt bàn; không còn trang Tổng quan quản lý và không có mục QR Check-in. Quản lý vẫn có Danh sách đặt bàn, Bố trí / ghép bàn và Quản lý bàn & khu vực.
- Nhân viên vẫn có QR Check-in demo.


## Quy ước mã bàn
- Tầng 1: 101–112.
- Tầng 2: 201–212.
- Sân thượng: 301–312.
