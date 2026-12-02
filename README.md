# 🍽️ HỆ THỐNG ĐẶT BÀN NHÀ HÀNG (RESTAURANT TABLE BOOKING SYSTEM)

> **Học phần:** Phân tích và Thiết kế Hệ thống  
> **Trường:** Đại học Giao thông Vận tải TP. Hồ Chí Minh (UTH)  
> **Giảng viên hướng dẫn:** Vũ Đình Long  
> **Đề tài:** Topic 7 – Hệ thống Đặt bàn Nhà hàng  

---

## 1. Giới thiệu dự án

**Restaurant Table Booking System** là hệ thống phần mềm hỗ trợ số hóa quy trình đặt bàn ăn tại nhà hàng. Dự án cung cấp phân hệ Website dành cho khách hàng tra cứu bàn trống thời gian thực, xem sơ đồ vị trí 2D trực quan, đặt bàn trực tuyến và nhận mã QR xác nhận. Đồng thời, hệ thống cung cấp giao diện quản trị nội bộ hỗ trợ nhân viên/quản lý vận hành các nghiệp vụ: phân bố ghép bàn, xác thực check-in qua mã QR, theo dõi trạng thái bàn và xử lý khách trễ hẹn (No-show).

---

## 2. Thành viên & Phân công nhiệm vụ

| Họ và tên | MSSV | Vai trò | Trách nhiệm chính trong dự án |
|---|---|---|---|
| **Nguyễn Đặng Huyền Trâm** | 077307001119 | Project Leader & Report Coordinator | Chương 1, 2, 5; quản lý GitHub Repository; tổng hợp và biên tập báo cáo tiểu luận; duyệt bàn giao sản phẩm. |
| **Trần Tuấn Hưng** | 001207009091 | System Analyst & Test Coordinator | Thiết kế các sơ đồ UML (Use Case, Activity, Sequence); xây dựng ma trận và kịch bản kiểm thử (TC01 - TC13). |
| **Lương Gia Bảo** | 079206037662 | Database Engineer | Thiết kế ERD, Relational Schema (3NF), Data Dictionary; viết tập lệnh SQL (`init_schema.sql`, `seed_data.sql`). |
| **Nguyễn Thị Yến Nhi** | 036307006828 | UI/UX Designer & Frontend Dev | Thiết kế Figma 7 màn hình Prototype; lập trình giao diện Web (HTML/CSS/JS); tích hợp sơ đồ bàn 2D & thư viện QR. |
| **Hồ Đăng Khoa** | 2251270146 | Backend Developer | Thiết kế Class Diagram; lập trình C++ Core (Booking Service, Transaction, QR Token Engine); thiết kế API Specification. |

---
---

## 4. Cấu trúc thư mục dự án

```text
website_dat_ban/
├── index.html                   # Trang điều hướng chính
├── README_SORA_SUSHI_V5.md      # Tài liệu tổng quan chi tiết hệ thống
├── API_INTEGRATION.md           # Hướng dẫn tích hợp API Frontend - Backend
├── FRONTEND_STATUS.md           # Trạng thái hiện thực giao diện
├── QA_CHECKLIST_V5.md           # Danh sách kịch bản kiểm thử tự động
│
├── css/                         # Thư mục định dạng giao diện
│   ├── style.css                # Style tổng thể giao diện
│   ├── internal-v3.css          # Style phân hệ quản lý nội bộ
│   ├── typography-v2.css        # Định dạng font và kiểu chữ
│   └── finish-v4.css -> v9.css  # Các module CSS mở rộng
│
├── js/                          # Thư mục xử lý logic JavaScript
│   ├── app.js                   # State Management, Router & UI Render logic
│   ├── api-client.js            # Module HTTP Rest API client
│   └── vendor/
│       └── sora-qr.js           # Thư viện sinh và quét mã QR Code
│
├── pages/                       # Màn hình giao diện chức năng
│   ├── home.html                # Trang chủ giới thiệu
│   ├── booking.html             # Màn hình tìm kiếm bàn trống
│   ├── table-map.html           # Sơ đồ bàn tương tác 2D
│   ├── reservation.html         # Form thông tin đặt bàn
│   ├── success.html             # Màn hình xác nhận & Mã QR
│   ├── lookup.html              # Tra cứu, thay đổi hoặc hủy phiếu
│   ├── management.html          # Dashboard quản lý đặt bàn
│   ├── layout.html              # Giao diện bố trí & ghép bàn
│   ├── checkin.html             # Giao diện QR Check-in tại quầy
│   ├── login.html               # Đăng nhập hệ thống nội bộ
│   ├── catalog.html             # Thực đơn / Danh mục nhà hàng
│   └── admin.html               # Trang quản trị danh mục
│
├── database/                    # Tập lệnh Cơ sở dữ liệu MySQL
│   ├── init_schema.sql          # SQL khởi tạo CSDL & 6 bảng chuẩn 3NF
│   ├── seed_data.sql            # SQL nạp dữ liệu mẫu 36 bàn & phiếu đặt
│   ├── api_queries.sql          # Các câu lệnh truy vấn dùng cho API
│   └── test_queries.sql         # SQL kiểm tra ràng buộc & transaction
│
├── backend/                     # Mã nguồn Backend C++ Core
│   ├── CMakeLists.txt           # File cấu hình biên dịch CMake
│   ├── include/                 # Header files (.hpp)
│   │   ├── controllers/         # REST Controllers
│   │   ├── db/                  # MySQL Database Connector
│   │   ├── models/              # Data Models (Booking, Table, Customer)
│   │   └── services/            # Business Logic Services
│   └── src/                     # Source files (.cpp)
│       ├── controllers/
│       ├── db/
│       ├── services/
│       └── main.cpp             # Server entry point
│
├── docs/                        # Tài liệu đặc tả kỹ thuật
│   ├── api-contract.md          # Hợp đồng chi tiết REST API
│   └── backend-architecture.md  # Thuyết minh kiến trúc 3 lớp C++
│
└── qa/                          # Module kiểm thử tự động (Automated QA)
    ├── smoke_v5.cjs             # Suite kiểm thử tự động 13 Test Cases
    ├── seed_v5.js               # Khởi tạo dữ liệu giả lập cho QA
    └── cleanup_v5.js            # Dọn dẹp môi trường test
