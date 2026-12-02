# 🍽️ RESTAURANT TABLE BOOKING SYSTEM
### Hệ thống đặt bàn nhà hàng

## 1. Giới thiệu dự án

**Restaurant Table Booking System** là dự án được thực hiện trong khuôn khổ học phần **Phân tích và Thiết kế Hệ thống** tại Trường Đại học Giao thông Vận tải TP. Hồ Chí Minh.

Dự án hướng đến xây dựng một website hỗ trợ khách hàng tra cứu bàn trống, đặt bàn trực tuyến và nhận mã QR xác nhận. Đồng thời, hệ thống cung cấp các chức năng hỗ trợ nhân viên quản lý phiếu đặt, xác thực QR Check-in và quản lý trạng thái bàn.

Nhóm lựa chọn phạm vi triển khai đơn giản, tập trung vào các nghiệp vụ cốt lõi và phù hợp với năng lực của sinh viên năm 2.

## 2. Mục tiêu dự án

- Số hóa quy trình đặt bàn tại nhà hàng.
- Hỗ trợ khách hàng tra cứu bàn khả dụng theo thời gian, số lượng người và khu vực.
- Xây dựng sơ đồ bàn 2D trực quan, hỗ trợ lựa chọn bàn.
- Quản lý phiếu đặt bàn, đổi hoặc hủy đặt bàn.
- Tích hợp mã QR phục vụ xác thực Check-in.
- Hỗ trợ nhân viên và quản lý theo dõi trạng thái bàn, phiếu đặt.


## 5. Cấu trúc thư mục dự án

```text
website_dat_ban/
├── backend/                  # Source code C++ Backend (RESTful API)
│   ├── CMakeLists.txt        # Cấu hình biên dịch CMake
│   ├── include/              # File Header (.hpp) định nghĩa Controller, Model, Service, DB
│   └── src/                  # File hiện thực (.cpp) xử lý nghiệp vụ & kết nối CSDL MySQL
├── css/                      # Định dạng giao diện Web (style.css, internal-v3.css,...)
├── js/                       # Script xử lý Frontend (api-client.js, app.js, sora-qr.js)
├── pages/                    # Các trang giao diện HTML (booking, table-map, checkin,...)
├── database/                 # Script SQL (init_schema.sql, seed_data.sql, api_queries.sql)
├── docs/                     # Tài liệu thiết kế API Contract & Backend Architecture
├── qa/                       # Script kiểm thử tự động (Smoke & Cleanup test)
├── index.html                # Trang điều hướng chính
└── README_SORA_SUSHI.md      # Hướng dẫn vận hành hệ thống
### Mô tả các thư mục

## 7. Phân công nhiệm vụ thành viên

| Thành viên | Vai trò | Trách nhiệm chính |
|---|---|---|
| Nguyễn Đặng Huyền Trâm | Project Leader & Report Coordinator | Chương 1, 2, 5; quản lý GitHub; tổng hợp và chỉnh sửa tiểu luận; điều phối và duyệt bàn giao |
| Trần Tuấn Hưng | System Analyst & Test Coordinator | Các sơ đồ phân tích, thiết kế theo phân công; đặc tả Use Case; kiểm thử và ma trận Test Case |
| Lương Gia Bảo | Database Engineer | ERD; Data Dictionary; `init_schema.sql`; `seed_data.sql`; thiết kế và quản lý dữ liệu mẫu |
| Nguyễn Thị Yến Nhi | UI/UX Designer & Frontend Developer | Thiết kế Figma 7 màn hình; lập trình HTML, CSS, JavaScript; xây dựng giao diện website |
| Hồ Đăng Khoa | Backend Developer | Class Diagram; thiết kế API C++; xây dựng C++ Core; kết nối Backend với MySQL |

### Quy trình phối hợp

- **TV1 – Huyền Trâm:** Điều phối tiến độ, quản lý Repository, kiểm tra và tích hợp sản phẩm.
- **TV2 – Tuấn Hưng:** Đối chiếu nghiệp vụ, đảm bảo các sơ đồ và kịch bản kiểm thử thống nhất với yêu cầu hệ thống.
- **TV3 – Gia Bảo:** Phối hợp với TV5 để thống nhất cấu trúc cơ sở dữ liệu và cách truy vấn dữ liệu.
- **TV4 – Yến Nhi:** Phối hợp với TV5 để thống nhất API, dữ liệu hiển thị và trạng thái bàn.
- **TV5 – Đăng Khoa:** Phối hợp với TV3 về MySQL và TV4 về kết nối Frontend – Backend.

