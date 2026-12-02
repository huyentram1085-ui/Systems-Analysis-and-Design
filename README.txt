HỆ THỐNG ĐẶT BÀN - SORA SUSHI V5 - FRONTEND DEMO

CÁCH MỞ
1. Giải nén thư mục website_dat_ban.
2. Mở thư mục này bằng Visual Studio Code.
3. Mở index.html bằng Live Server.
4. Có thể mở từng trang trong thư mục pages để kiểm tra riêng.

CÁC TRANG
- home.html: Trang chủ
- login.html: Đăng nhập
- booking.html: Tìm bàn
- table-map.html: Sơ đồ bàn
- reservation.html: Thông tin đặt bàn
- success.html: Đặt bàn thành công
- lookup.html: Tra cứu đặt bàn (không yêu cầu đăng nhập)
- management.html: Danh sách đặt bàn (yêu cầu đăng nhập nhân viên hoặc quản lý)
- layout.html: Bố trí / ghép bàn (yêu cầu đăng nhập nhân viên hoặc quản lý)
- checkin.html: QR Check-in demo (chỉ Nhân viên)
- catalog.html: Quản lý bàn và khu vực (chỉ tài khoản Quản lý)

TÀI KHOẢN DEMO
Nhân viên: nhanvien / 123456
Quản lý: quanly / 123456

LƯU Ý
- Đây là giao diện chạy phía trình duyệt, chưa kết nối máy chủ hay cơ sở dữ liệu.
- Dữ liệu đặt bàn được lưu trong localStorage của trình duyệt.
- Mỗi lượt đặt bàn chiếm dụng 120 phút theo tiểu luận; không cộng thêm 15 phút dọn bàn.
- Khu vực: Tầng 1, Tầng 2, Sân thượng. Mã đặt bàn mới: DB + 5 ký tự. Quản lý vào danh sách đặt bàn, có mục Quản lý bàn & khu vực và Bố trí/ghép bàn; không có Tổng quan quản lý hoặc QR Check-in. Nhân viên vẫn có QR Check-in demo.
- Việc phân quyền chỉ là mô phỏng trong trình duyệt; không đảm bảo bảo mật nếu chưa có Backend.
- Để thử quét mã, hãy tạo một phiếu đặt bàn trước; mã đặt bàn được hiển thị ở màn hình thành công.
- Nếu trình duyệt đang lưu dữ liệu thử cũ, có thể xóa dữ liệu trang trong mục Application > Local Storage.

XEM HUONG DAN CHI TIET TAI README_SORA_SUSHI_V3.md.
