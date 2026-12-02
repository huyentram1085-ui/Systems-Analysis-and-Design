# SORA SUSHI — Typography Upgrade V2

**Phạm vi:** nâng cấp font chữ, cỡ chữ nội dung, nhãn biểu mẫu và độ tương phản; **giữ nguyên** bố cục, ảnh, mã JavaScript và luồng chức năng của V1.

## Mở website
1. Giải nén file ZIP vào thư mục mới (không chép đè lên dự án gốc của nhóm).
2. Mở thư mục `website_dat_ban` bằng Visual Studio Code.
3. Trong VS Code mở `index.html` và chạy **Open with Live Server**.
4. Truy cập trang chủ, trang tìm bàn, các trang nghiệp vụ và thử trên cửa sổ thu nhỏ.

## Các thay đổi V2
- Font nội dung: **Be Vietnam Pro** (qua Google Fonts). Font tiêu đề **Playfair Display** được giữ lại; ký tự Nhật dùng **Noto Serif JP** như V1.
- Chữ nội dung chính 16–17px trên desktop, cỡ phù hợp trên điện thoại.
- Tăng chữ menu, nút, chú thích món ăn, giới thiệu, footer và các dòng mô tả.
- Đổi màu chữ phụ cho rõ hơn trên nền kem và nền tối.
- Tăng chữ ở form tìm bàn, trang tra cứu, bàn, quản lý và check-in.
- Menu gọn được kích hoạt ở màn hình có chiều rộng từ 1240px trở xuống để tránh chữ điều hướng bị ép hoặc tràn.
- Thêm viền focus bàn phím giúp người dùng biết đang chọn phần tử nào.

## Tổ chức file / dễ hoàn tác
- **Mới:** `css/typography-v2.css` — các quy tắc nâng cấp typography.
- **Sửa:** 10 file HTML trong `pages/` để nạp Be Vietnam Pro và `typography-v2.css` **sau** `style.css`.
- **Giữ nguyên:** `js/app.js`, `css/style.css`, các đường dẫn và logic đặt bàn so với V1.
- Nếu cần quay về phong cách chữ V1, xóa thẻ liên kết `typography-v2.css` và thẻ Google Font Be Vietnam Pro trong mỗi file HTML.

## Giới hạn và ghi chú
- Đây là bản demo đồ án, chưa tích hợp Backend C++ / MySQL, chưa có QR check-in thực, dữ liệu vẫn ở `localStorage` theo V1.
- Be Vietnam Pro, Playfair Display và ảnh minh họa phụ thuộc kết nối mạng; khi mất mạng trình duyệt dùng font dự phòng.
- Đã kiểm tra cú pháp CSS, JavaScript và các đường dẫn file; **chưa kiểm tra hiển thị bằng trình duyệt đồ họa trong môi trường tạo bản này**. Nên mở V2 trên Live Server và chụp lại desktop/mobile để xác nhận bố cục trong thực tế.
