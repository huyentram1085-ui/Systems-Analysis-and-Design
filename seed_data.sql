USE QuanLyDatBanNhaHang;

-- Tài khoản nội bộ (Nhân viên & Quản lý)
-- Thay các giá trị hash minh họa bằng hash do backend tạo trước khi kiểm thử đăng nhập.
INSERT INTO NguoiDung (TenDangNhap, MatKhauHash, HoTen, VaiTro) VALUES
('admin01', 'hashed_admin_pass', 'Trần Quản Lý', 'ADMIN'),
('staff01', 'hashed_staff_pass', 'Lê Nhân Viên', 'STAFF');

-- Khu vực
INSERT INTO KhuVuc (TenKhuVuc, MoTa) VALUES
('Tầng 1', 'Khu vực sảnh chính'),
('Tầng 2', 'Khu vực yên tĩnh cho gia đình và nhóm'),
('Phòng VIP', 'Phòng riêng tư, tiếp khách hoặc tiệc nhỏ');

-- Bàn
INSERT INTO Ban (MaKhuVuc, SoBan, SucChua, TrangThai) VALUES
(1, 'T1-01', 2, 'RESERVED'),
(1, 'T1-02', 2, 'AVAILABLE'),
(1, 'T1-03', 4, 'RESERVED'),
(1, 'T1-04', 4, 'AVAILABLE'),
(2, 'T2-01', 4, 'AVAILABLE'),
(2, 'T2-02', 6, 'RESERVED'),
(2, 'T2-03', 6, 'AVAILABLE'),
(2, 'T2-04', 8, 'RESERVED'),
(3, 'VIP-01', 6, 'AVAILABLE'),
(3, 'VIP-02', 10, 'RESERVED');

-- Khách hàng
INSERT INTO KhachHang (HoTen, SoDienThoai, Email) VALUES
('Nguyễn Minh Anh', '0901111222', 'minhanh@gmail.com'),
('Phạm Quốc Bảo', '0902222333', 'quocbao@gmail.com'),
('Đỗ Thu Hà', '0903333444', 'thuha@gmail.com'),
('Vũ Đức Long', '0904444555', 'duclong@gmail.com'),
('Bùi Khánh Linh', '0905555666', 'khanhlinh@gmail.com');

-- Phiếu đặt bàn
INSERT INTO PhieuDatBan (MaKhachHang, ThoiGianBatDau, ThoiGianKetThuc, SoLuongKhach, TrangThai, TokenQR) VALUES
(1, '2026-12-01 18:00:00', '2026-12-01 20:00:00', 4, 'CONFIRMED', 'QR_TOKEN_001'),
(2, '2026-12-01 18:30:00', '2026-12-01 20:30:00', 2, 'CONFIRMED', 'QR_TOKEN_002'),
(3, '2026-12-01 19:00:00', '2026-12-01 21:00:00', 6, 'CONFIRMED', 'QR_TOKEN_003'),
(4, '2026-12-02 12:00:00', '2026-12-02 14:00:00', 8, 'CONFIRMED', 'QR_TOKEN_004'),
(5, '2026-12-02 18:00:00', '2026-12-02 20:00:00', 10, 'CONFIRMED', 'QR_TOKEN_005');

-- Chi tiết đặt bàn
INSERT INTO ChiTietDatBan (MaPhieuDat, MaBan, GhiChu) VALUES
(1, 3, 'Bàn 4 khách tầng 1'),
(2, 1, 'Bàn 2 khách tầng 1'),
(3, 6, 'Bàn 6 khách tầng 2'),
(4, 8, 'Bàn 8 khách tầng 2'),
(5, 10, 'Phòng VIP lớn');