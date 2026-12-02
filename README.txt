# 🍱 SORA SUSHI - HỆ THỐNG ĐẶT BÀN NHÀ HÀNG (Restaurant Table Booking System)

![Project Status](https://img.shields.io/badge/Status-Completed-success)
![Course](https://img.shields.io/badge/Subject-Ph%C3%A2n%20t%C3%ADch%20%26%20Thi%E1%BA%BFt%20k%E1%BA%BF%20H%E1%BB%87%20th%E1%BB%91ng-blue)
![University](https://img.shields.io/badge/University-UTH-red)

## 📌 Giới thiệu dự án
**SORA SUSHI** là dự án Tiểu luận môn **Phân tích và Thiết kế Hệ thống** (Trường Đại học Giao thông vận tải TP.HCM - UTH). 

Hệ thống được xây dựng nhằm số hóa quy trình đặt bàn nhà hàng truyền thống, giúp khắc phục các hạn chế như trùng bàn (*overbooking*), tra cứu thủ công chậm trễ, đồng thời tối ưu hóa trải nghiệm khách hàng với **sơ đồ bàn 2D tương tác** và **Check-in bằng mã QR**.

---

## 👥 Thành viên nhóm thực hiện
| STT | Họ và tên | Mã số sinh viên |
| :---: | :--- | :---: |
| 1 | **Nguyễn Đặng Huyền Trâm** | 077307001119 |
| 2 | **Nguyễn Thị Yến Nhi** | 036307006828 |
| 3 | **Trần Tuấn Hưng** | 001207009091 |
| 4 | **Hồ Đăng Khoa** | 2251270146 |
| 5 | **Lương Gia Bảo** | 079206037662 |

* **Giảng viên hướng dẫn**: ThS. Vũ Đình Long

---

## 🛠 Công nghệ & Công cụ sử dụng
* **Frontend**: HTML5, CSS3, JavaScript (ES6+), Tailwind CSS (UI Prototype).
* **Backend**: C++ (Core Module xử lý nghiệp vụ, thuật toán lọc bàn & kiểm tra xung đột).
* **Database**: MySQL 8.0 (Hỗ trợ InnoDB Transactions, Locking, Constraints).
* **Thiết kế & Mô hình hóa**: Figma (UI/UX Prototype), draw.io (UML Diagrams, ERD).
* **Quản lý mã nguồn**: Git, GitHub.

---


## 📂 Cấu trúc thư mục dự án
```text
Systems-Analysis-and-Design/
├── backend/            # Mã nguồn C++ xử lý logic core
├── css/                # Style giao diện CSS/Tailwind
├── database/           # Lệnh SQL khởi tạo CSDL & dữ liệu mẫu
│   ├── init_schema.sql
│   └── seed_data.sql
├── docs/               # Tài liệu tiểu luận, biểu đồ UML & Figma
├── js/                 # JavaScript xử lý tương tác UI & QR Code
├── pages/              # Các trang HTML giao diện (Home, Booking, Admin,...)
├── index.html          # Trang chủ điều hướng dự án
└── README.md           # Tài liệu giới thiệu dự án
```

---

