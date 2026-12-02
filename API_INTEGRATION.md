# Đề xuất giao kèo API – SORA SUSHI → Backend C++ / MySQL

**TRẠNG THÁI: ĐỀ XUẤT CHƯA ĐƯỢC KHOA DUYỆT.** Đây **không phải** tài liệu API của một máy chủ đã có. Các endpoint, field, mã lỗi cần xác nhận và sửa theo Backend thực tế **trước khi** thay `localStorage`.

## 1. Quy tắc tích hợp

- Frontend hiện ở `js/app.js` dùng `localStorage` đồng bộ. Việc thay bằng `fetch()` bất đồng bộ phải sửa tất cả thao tác đọc/ghi và trạng thái đang tải/lỗi, không đơn thuần đổi tên hàm.
- `js/api-client.js` chỉ là mẫu khởi đầu **không được nạp vào trang**; không có kết nối mạng nào được kích hoạt trong V5.
- Server là nguồn quyết định cuối cùng: BR01–BR05, chống đặt trùng bằng transaction và khóa bản ghi, xác thực, quyền, QR token dùng một lần, không xóa lịch sử phiếu.
- Ưu tiên cookie phiên `HttpOnly; Secure; SameSite`, giới hạn CORS và chống CSRF cho thay đổi dữ liệu; hoặc thống nhất phương án token an toàn. Không tin dữ liệu `currentUser` do JavaScript lưu.
- Dữ liệu thời gian gửi đi cần thống nhất timezone **Asia/Ho_Chi_Minh** và định dạng `YYYY-MM-DDTHH:mm:ss` local; Backend tuyệt đối không dùng giờ của client làm nguồn kiểm soát BR03–BR05.
- **Ánh xạ trạng thái phiếu:** `CONFIRMED`, `CHECKED_IN`, `CANCELLED`, `NO_SHOW`, `COMPLETED`. Vai trò Backend `STAFF`/`ADMIN` → UI `staff`/`manager`.
- **Bàn:** Backend có khóa chính `maBan` số nguyên; hiện UI dùng mã hiển thị như `104` (`tenBan`). Chốt mapper trả `id` (maBan) và `label` (tenBan). Trạng thái vận hành `ACTIVE/MAINTENANCE/INACTIVE` khác khả dụng theo lịch (`AVAILABLE/RESERVED/OCCUPIED`).
- **Khách đông:** UI khách đang chọn 1 bàn. Nếu tìm kiếm không có bàn đơn đủ sức chứa, phải hiển thị thông báo; quy trình ghép nhiều bàn là của Nhân viên theo FR06. Không tạo trạng thái PENDING hoặc phiếu chưa gán bàn khi chưa thống nhất SRS.

## 2. Bảng endpoint ĐỀ XUẤT (prefix `/api`)

| FR | Method và route đề xuất | Input chính | Output cần có |
|---|---|---|---|
| FR01 | `GET /tables/availability?date=...&time=...&guests=4&areaId=...` | date, time, guests, areaId? | `{ tables: [{id, label, areaId, areaName, capacity, operationalStatus, availability}] }` |
| FR02 | `POST /reservations` | `{customer:{name,phone,email?},arrivalAt,guests,tableIds:[id],note?}` | `{code,status,qrToken,tableIds,arrivalAt}` |
| FR03 | `POST /reservations/lookup` | `{code,phone}` | `{reservation:{code,status,arrivalAt,guests,tableIds,...},qrToken?}` nếu đúng cặp mã/SĐT |
| FR04 | `PATCH /reservations/{code}` | `{phone,arrivalAt,guests,tableIds}` | Phiếu mới nhất; server kiểm BR01/BR02/BR04 |
| FR04 | `POST /reservations/{code}/cancel` | `{phone}` | `{code,status:"CANCELLED"}` |
| FR08 | `POST /auth/login` | `{username,password}` | Vai trò, phiên đăng nhập (không trả hash) |
| FR08 | `POST /auth/logout` | — | Kết thúc phiên |
| FR06 | `GET /staff/reservations?...` | lọc ngày/trạng thái/khu vực | Danh sách đặt bàn |
| FR05 | `POST /staff/checkins` | `{token}` | Phiếu mới với `status:"CHECKED_IN"` |
| FR06 | `PATCH /staff/reservations/{code}/status` | `{status:"NO_SHOW"}` hoặc `{status:"COMPLETED"}` | Trạng thái phiếu, server kiểm điều kiện |
| FR06 | `PATCH /staff/reservations/{code}/tables` | `{tableIds:[id]}` | Danh sách bàn được gán sau BR02 |
| FR07 | `GET /areas` | — | Danh sách khu vực |
| FR07 | `POST/PATCH /admin/areas/{id?}` | tên, mô tả, trạng thái | Danh mục khu vực |
| FR07 | `POST/PATCH /admin/tables/{id?}` | areaId, tenBan, sucChua, trạng thái | Danh mục bàn |

Các đường dẫn và tên field chỉ là **đề xuất giao tiếp**, không phải bản đặc tả server đã triển khai. `js/api-client.js` chưa cung cấp hàm cho mọi route phía trên (ví dụ `/tables` của staff); sẽ cập nhật sau khi API được chốt.

## 3. Ví dụ request/response THAM KHẢO

**Tạo phiếu (FR02):**
```json
POST /api/reservations
{
  "customer":{"name":"Khách thử","phone":"0900000001"},
  "arrivalAt":"2026-11-28T18:00:00",
  "guests":4,
  "tableIds":[4],
  "note":""
}
```

**Phản hồi 201 (ví dụ minh họa, KHÔNG phải dữ liệu server):**
```json
{
  "code":"RES-DEMO-001",
  "status":"CONFIRMED",
  "arrivalAt":"2026-11-28T18:00:00",
  "tableIds":[4],
  "qrToken":"<random-unique-token-from-backend>"
}
```

**Lỗi có cấu trúc đề xuất:**
```json
{
  "code":"TABLE_CONFLICT",
  "message":"Bàn vừa được khách khác đặt. Vui lòng chọn bàn khác."
}
```

Mã lỗi đề xuất gồm `INVALID_INPUT`, `INVALID_BOOKING_TIME`, `TABLE_CONFLICT`, `CAPACITY_INSUFFICIENT`, `BOOKING_NOT_FOUND`, `SELF_SERVICE_EXPIRED`, `QR_INVALID`, `QR_OUT_OF_WINDOW`, `QR_ALREADY_USED`, `UNAUTHORIZED`, `FORBIDDEN`. HTTP 400/401/403/404/409/422 cần Khoa thống nhất. Không tự động chuyển về demo khi API trả lỗi.

## 4. Mapping cơ sở dữ liệu theo tiểu luận (Chương 3.2)

- `NguoiDung(maTaiKhoan, tenDangNhap, matKhauHash, vaiTro, trangThai)`: xác thực nội bộ.
- `KhuVuc(maKhuVuc, tenKhuVuc, moTa)`: quản lý khu vực.
- `Ban(maBan, maKhuVuc, tenBan, sucChua, trangThaiHoatDong)`: trạng thái vận hành.
- `KhachHang(maKhachHang, hoTen, soDienThoai, email)`: dữ liệu khách hàng.
- `PhieuDatBan(maPhieu, maKhachHang, thoiGianDen, soLuongKhach, tokenQR, trangThai, ghiChu, maDatBan)`: phiếu.
- `ChiTietDatBan(maPhieu, maBan)`: quan hệ N–N cho ghép bàn.
- Thời lượng 120 phút được tính bằng Backend, **không có cột kết thúc riêng**.

## 5. Chốt với Khoa trước khi nối

1. Tên route và schema JSON thực tế, timezone, mã lỗi, quyền từng route.
2. Cách khóa bàn trong transaction để tránh hai thiết bị xác nhận cùng lúc.
3. Session/cookie hoặc token, phân quyền STAFF/ADMIN, cách lưu mật khẩu hash.
4. Check-in QR token một lần, dữ liệu cá nhân không xuất hiện trong QR.
5. Quy định hỗ trợ bàn nhiều người và cách làm khi không có bàn đơn (không thêm trạng thái chưa có trong SRS).
6. URL máy chủ phát triển, CORS và hướng dẫn chạy; bàn giao một số dữ liệu seed để TV2 chạy TC01–TC13.

**Chỉ khi có các thông tin trên mới chuyển `app.js` sang API và ghi nghiệm thu toàn hệ thống.**
