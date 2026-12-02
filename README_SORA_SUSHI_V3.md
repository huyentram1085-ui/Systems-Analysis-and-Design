# SORA SUSHI V3 – Đăng nhập chung, phân vai trò và quản lý danh mục (Frontend demo)

## Mở dự án
1. Giải nén tệp ZIP và mở thư mục `website_dat_ban` bằng VS Code.
2. Mở `index.html` bằng **Open with Live Server**. Trang chủ dẫn đến `pages/home.html`.
3. Nhấn **Đăng nhập nội bộ** ở thanh điều hướng.

## Tài khoản để trình diễn
| Vai trò | Tên đăng nhập | Mật khẩu | Trang mở sau đăng nhập |
|---|---|---|---|
| Nhân viên | `nhanvien` | `123456` | Danh sách đặt bàn (`management.html`) |
| Quản lý | `quanly` | `123456` | Tổng quan quản lý (`admin.html`) |

Hai tài khoản sử dụng cùng `pages/login.html`. Không có màn hình đăng nhập riêng cho Quản lý.

## Phân quyền giao diện V3
- **Nhân viên:** danh sách đặt bàn, bố trí/ghép bàn, QR check-in mô phỏng.
- **Quản lý:** toàn bộ chức năng nhân viên, thêm dashboard và **Quản lý bàn & khu vực** (`catalog.html`).
- Truy cập trực tiếp `admin.html` / `catalog.html` bằng tài khoản Nhân viên sẽ chuyển về màn hình danh sách đặt bàn; người chưa đăng nhập được chuyển về đăng nhập.
- **Chú ý:** đây chỉ là *điều hướng giao diện demo*. Quyền lưu ở `localStorage` có thể bị thay đổi từ DevTools, nên KHÔNG phải xác thực/phân quyền bảo mật. Backend C++/MySQL phải xác thực và từ chối truy cập trái phép tại API.

## Quản lý bàn/khu vực trong demo
- Thêm, chỉnh sửa tên/mô tả/trạng thái khu vực. Trạng thái khu vực có `ACTIVE`/`INACTIVE`.
- Thêm, chỉnh sửa mã bàn, khu vực, sức chứa và trạng thái vận hành `ACTIVE` / `MAINTENANCE` / `INACTIVE`.
- Bàn/khu vực ngưng sử dụng không được chọn trong luồng đặt bàn mới.
- Để tránh làm hỏng phiếu, demo từ chối thay đổi mã bàn đã được tham chiếu; từ chối ngưng khu vực/bàn có phiếu còn hiệu lực trong tương lai.
- Không xóa cứng dữ liệu. Thay đổi có hiệu lực trên **cùng trình duyệt**, được lưu ở `soraTablesV3` và `soraAreasV3`.
- Thời lượng mỗi lượt đặt dùng để kiểm tra xung đột được chuẩn hóa thành **120 phút**, không cộng thêm 15 phút, theo bản tiểu luận đã chốt.

## Các giới hạn chưa giải quyết trong V3
- **Chưa có** Backend C++, MySQL, đăng nhập/phiên làm việc an toàn và dữ liệu dùng chung giữa các thiết bị.
- **Chưa có** QR check-in bằng token thực. Màn hình QR hiện chỉ mô phỏng tra cứu bằng mã đặt bàn.
- **Chưa hoàn thiện** điều kiện đổi/hủy trước 60 phút (BR04), các điều kiện NO_SHOW và một số trường hợp ngoại lệ. Không sử dụng V3 để đánh dấu toàn bộ TC01–TC13 đã đạt.
- Để xóa dữ liệu demo và quay về 36 bàn mẫu, vào Developer Tools → Application → Local Storage → xóa các khóa `soraTablesV3`, `soraAreasV3` rồi tải lại. Xóa `demoBookings` nếu muốn xóa phiếu thử; **không xóa toàn bộ storage khi còn dữ liệu muốn giữ**.
- Không dùng mật khẩu demo trong hệ thống triển khai công khai.

## Các file thay đổi chính
- `js/app.js`: phân quyền điều hướng, dashboard manager, chức năng danh mục bàn/khu vực.
- `pages/admin.html`, `pages/catalog.html`: 2 trang mới dành cho Quản lý.
- `css/internal-v3.css`: phong cách nội bộ thống nhất SORA, responsive cho trang login và dashboard.
- Các file `pages/*.html`: nạp CSS nội bộ V3 (chỉ áp dụng cho phần nội bộ và ít quy tắc cho bàn tạm ngưng).

**Phiên bản gốc V2 không bị chỉnh sửa.** Nên giải nén V3 vào thư mục mới và kiểm tra trên Live Server trước khi gửi nhóm trưởng.
