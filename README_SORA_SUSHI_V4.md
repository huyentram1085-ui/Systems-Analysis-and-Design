# SORA SUSHI V4 — Kiểm thử nghiệp vụ & QR demo

## Mở trên máy tính
Giải nén; mở thư mục `website_dat_ban` bằng VS Code; mở `index.html` bằng Live Server. Sử dụng các trang `pages/*.html` theo nút điều hướng.

## Tài khoản demo (KHÔNG dùng trên web công khai)
- Nhân viên: `nhanvien` / `123456`
- Quản lý: `quanly` / `123456`
- Chung một trang `pages/login.html`, vai trò khác nhau sau đăng nhập.

## Điểm nâng cấp từ V3
- BR01: giới hạn từ 2 giờ đến 30 ngày với ngày/giờ mới khi đổi lịch.
- BR02: tránh trùng đặt trong khoảng 120 phút, kiểm tra sức chứa/bàn hoạt động; hiển thị thông báo không có bàn.
- BR03: chỉ cho NO_SHOW khi quá giờ hẹn hơn 15 phút và phiếu CONFIRMED.
- BR04: tự đổi/hủy nếu phiếu CONFIRMED và còn ít nhất 60 phút; có lựa chọn đổi bàn, cấp lại QR khi đổi.
- BR05: QR được sinh trực tiếp từ token riêng cho từng phiếu (không chứa tên, điện thoại), hỗ trợ quét với BarcodeDetector ở trình duyệt tương thích hoặc nhập token; chỉ xác nhận trong ±15 phút, không cho dùng lại.
- 5 trạng thái phiếu của SRS: CONFIRMED, CHECKED_IN, CANCELLED, NO_SHOW, COMPLETED; phiếu V3 cũ được chuyển trạng thái/tạo token một lần.
- Giao diện dashboard: cải thiện màu chữ banner, cỡ chữ và sự rõ ràng của các thẻ.

## Giới hạn quan trọng
**V4 vẫn là bản demo Frontend dùng localStorage**. Mã QR có thể quét thực về mặt hình ảnh, nhưng bước xác thực token chỉ có ý nghĩa demo trên cùng một trình duyệt. Trên điện thoại và laptop khác nhau, dữ liệu không đồng bộ. Không được công bố dự án này như hệ thống sản xuất hay tuyên bố kiểm thử NFR03, NFR05 đạt. Việc xác thực QR/token, transaction/chống đặt trùng khi nhiều thiết bị, phân quyền và mật khẩu hash vẫn phải được thực hiện tại Backend C++/MySQL theo tiểu luận. Camera quét QR chỉ có trên trình duyệt hỗ trợ BarcodeDetector và cần quyền camera; nhập token là phương án dự phòng.

## Dữ liệu demo / Reset
Dữ liệu giữ trong `localStorage` của trình duyệt. Nếu cần tạo dữ liệu test mới, dùng cửa sổ riêng tư hoặc xóa Storage của website trước khi thao tác. Không nhập thông tin cá nhân thật.

## Tài liệu kỹ thuật
QR mã hóa được đóng gói từ thư viện QRCode for JavaScript MIT của Kazuhiko Arase. Xem `THIRD_PARTY_LICENSES.txt`.

## Khuyến nghị nộp
Cần tích hợp với Backend C++/MySQL của Khoa và chạy lại TC01–TC13 trước khi ghi mục 4.7. Cập nhật ảnh chụp UI-01...UI-07 sau khi website cuối đã ổn định.
