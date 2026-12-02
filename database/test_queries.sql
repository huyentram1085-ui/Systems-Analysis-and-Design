USE QuanLyDatBanNhaHang;

-- 1. Truy vấn xem danh sách phiếu đặt kèm thông tin khách, bàn và khu vực
SELECT
    p.MaPhieuDat,
    kh.HoTen,
    kh.SoDienThoai,
    p.ThoiGianBatDau,
    p.ThoiGianKetThuc,
    p.SoLuongKhach,
    p.TrangThai,
    p.TokenQR,
    b.SoBan,
    kv.TenKhuVuc
FROM PhieuDatBan p
JOIN KhachHang kh ON p.MaKhachHang = kh.MaKhachHang
JOIN ChiTietDatBan ct ON p.MaPhieuDat = ct.MaPhieuDat
JOIN Ban b ON ct.MaBan = b.MaBan
JOIN KhuVuc kv ON b.MaKhuVuc = kv.MaKhuVuc;

-- 2. Truy vấn tìm bàn theo khu vực, sức chứa và khung giờ
SET @MaKhuVuc = 1;
SET @SucChuaToiThieu = 2;
SET @ThoiGianBatDau = '2026-12-03 18:00:00';
SET @ThoiGianKetThuc = '2026-12-03 20:00:00';

SELECT b.MaBan, b.SoBan, kv.TenKhuVuc, b.SucChua, b.TrangThai
FROM Ban b
JOIN KhuVuc kv ON b.MaKhuVuc = kv.MaKhuVuc
WHERE b.MaKhuVuc = @MaKhuVuc
  AND b.SucChua >= @SucChuaToiThieu
  AND b.TrangThai <> 'MAINTENANCE'
  AND NOT EXISTS (
      SELECT 1
      FROM ChiTietDatBan ct
      JOIN PhieuDatBan p ON ct.MaPhieuDat = p.MaPhieuDat
      WHERE ct.MaBan = b.MaBan
        AND p.TrangThai IN ('CONFIRMED', 'CHECKED_IN')
        AND p.ThoiGianBatDau < @ThoiGianKetThuc
        AND p.ThoiGianKetThuc > @ThoiGianBatDau
  );

-- 3. Tra cứu phiếu theo mã phiếu và số điện thoại
SET @MaPhieuDat = 1;
SET @SoDienThoai = '0901111222';

SELECT p.MaPhieuDat, kh.HoTen, kh.SoDienThoai,
       p.ThoiGianBatDau, p.ThoiGianKetThuc, p.SoLuongKhach,
       p.TrangThai, p.TokenQR, b.SoBan, kv.TenKhuVuc
FROM PhieuDatBan p
JOIN KhachHang kh ON p.MaKhachHang = kh.MaKhachHang
JOIN ChiTietDatBan ct ON p.MaPhieuDat = ct.MaPhieuDat
JOIN Ban b ON ct.MaBan = b.MaBan
JOIN KhuVuc kv ON b.MaKhuVuc = kv.MaKhuVuc
WHERE p.MaPhieuDat = @MaPhieuDat
  AND kh.SoDienThoai = @SoDienThoai;

-- 4. Kiểm tra cập nhật mà không giữ thay đổi trong dữ liệu mẫu
START TRANSACTION;
UPDATE PhieuDatBan SET TrangThai = 'CHECKED_IN' WHERE MaPhieuDat = 2;
SELECT MaPhieuDat, TrangThai FROM PhieuDatBan WHERE MaPhieuDat = 2;
ROLLBACK;

-- 5. Kiểm tra xóa phiếu và ON DELETE CASCADE mà không giữ thay đổi
START TRANSACTION;
DELETE FROM PhieuDatBan WHERE MaPhieuDat = 5;
SELECT * FROM ChiTietDatBan WHERE MaPhieuDat = 5;
ROLLBACK;

-- 6. Kiểm tra ràng buộc lỗi (bỏ comment từng dòng để test MySQL báo lỗi đúng)
-- INSERT INTO Ban (MaKhuVuc, SoBan, SucChua, TrangThai) VALUES (1, 'ERR-01', 0, 'AVAILABLE');
-- INSERT INTO Ban (MaKhuVuc, SoBan, SucChua, TrangThai) VALUES (1, 'ERR-03', 4, 'UNKNOWN');
-- INSERT INTO KhachHang (HoTen, SoDienThoai, Email) VALUES ('Khách Trùng', '0901111222', 'trung@gmail.com');
-- INSERT INTO Ban (MaKhuVuc, SoBan, SucChua, TrangThai) VALUES (999, 'ERR-02', 4, 'AVAILABLE');
-- INSERT INTO ChiTietDatBan (MaPhieuDat, MaBan) VALUES (1, 3);
-- INSERT INTO PhieuDatBan (MaKhachHang, ThoiGianBatDau, ThoiGianKetThuc, SoLuongKhach, TrangThai, TokenQR)
-- VALUES (1, '2026-12-03 20:00:00', '2026-12-03 18:00:00', 2, 'CONFIRMED', 'INVALID_TIME');