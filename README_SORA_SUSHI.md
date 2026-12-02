# SORA SUSHI — UI Upgrade v1

**Mục tiêu:** nâng cấp giao diện của project `booking_restaurant.zip` theo concept nhà hàng sushi Nhật Bản, sang trọng và tối giản. Bản này phục vụ demo tiểu luận SAD và **không nhận đặt bàn thật**.

## Chạy thử
1. Giải nén thư mục `website_dat_ban`.
2. Mở thư mục bằng VS Code.
3. Mở `index.html` bằng Live Server.
4. Trang chủ: `pages/home.html`; trang tìm bàn: `pages/booking.html`.

## Những gì đã sửa
- Trang chủ mới: brand header, hero, giới thiệu, món nổi bật, khu vực chỗ ngồi, quy trình đặt bàn, CTA, footer.
- Mobile responsive, menu thu gọn, điều hướng đến các trang hiện có.
- Giao diện tìm bàn 2 cột trên desktop, 1 cột trên điện thoại.
- Đồng bộ bảng màu cơ bản cho các trang nghiệp vụ.
- Kiểm tra quy tắc BR01 (2 giờ–30 ngày) khi tìm bàn và trước lúc xác nhận; kiểm tra xung đột bàn lần cuối trong `localStorage`; tạo mã phiếu ít nguy cơ trùng hơn.

## Giới hạn kỹ thuật cần nhóm tiếp tục
- **Chưa có** Backend C++/MySQL và xử lý transaction tập trung; `localStorage` vẫn chỉ là demo trên một trình duyệt. Không bảo đảm chống overbooking giữa nhiều thiết bị.
- Phần xác nhận hiện hiển thị **mã xác nhận**, không phải QR thực; QR check-in cần xây dựng riêng.
- Các quy tắc BR03, BR04, BR05, phân quyền và quy trình đặt/ghép nhiều bàn chưa được hoàn thiện đồng bộ.
- Một số trang nhân viên, chọn bàn, tra cứu còn dùng bố cục cũ (đã đồng bộ màu cơ bản), sẽ nâng cấp trong phiên bản tiếp theo.
- Hình ảnh trên trang chủ lấy qua URL Unsplash (dùng để minh họa), cần mạng để tải. Không đại diện cho một địa điểm SORA SUSHI có thật. Cần rà soát nguồn/giấy phép ảnh khi xuất bản chính thức.

## Các file chỉnh sửa
- `js/app.js`
- `css/style.css`
- `pages/home.html` (title)
- `pages/booking.html` (title)
- `index.html` (title)

## Dữ liệu thử cũ
Nếu trình duyệt đã lưu phiếu từ bản cũ, có thể phát sinh dữ liệu không nhất quán. Hãy sao lưu/xóa localStorage của riêng website demo trước khi test sạch. Mã đặt bàn được tạo theo quy tắc mới.

## Demo account (chỉ dùng trên máy cá nhân)
- Nhân viên `nhanvien / 123456`
- Quản lý `quanly / 123456`

Không công khai bản demo với tài khoản mặc định cho mục đích vận hành thật.
