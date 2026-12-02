USE QuanLyDatBanNhaHang;

-- Prepared-statement examples for the C++ backend. Bind every ? parameter;
-- build IN (...) placeholder lists from the number of selected table IDs.
-- All application and database timestamps must use the same restaurant timezone.
-- These are templates, not a standalone script: execute one operation at a
-- time and let the API control COMMIT/ROLLBACK and check affected-row counts.

-- 1. Find available tables by area, capacity, and time range.
SELECT b.MaBan, b.SoBan, b.SucChua, b.TrangThai, kv.TenKhuVuc
FROM Ban b
JOIN KhuVuc kv ON kv.MaKhuVuc = b.MaKhuVuc
WHERE b.MaKhuVuc = ?
  AND b.SucChua >= ?
  AND b.TrangThai <> 'MAINTENANCE'
  AND NOT EXISTS (
      SELECT 1
      FROM ChiTietDatBan ct
      JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat
      WHERE ct.MaBan = b.MaBan
        AND p.TrangThai IN ('CONFIRMED', 'CHECKED_IN')
        AND p.ThoiGianBatDau < ?
        AND p.ThoiGianKetThuc > ?
  );

-- 2. Create reservation transaction.
START TRANSACTION;

-- Lock the requested tables in a stable order. The API must verify that every
-- requested ID was returned and that none has status MAINTENANCE.
SELECT MaBan, TrangThai
FROM Ban
WHERE MaBan IN (?, ?)
ORDER BY MaBan
FOR UPDATE;

-- If this returns any row, roll back and report a booking conflict (HTTP 409).
SELECT ct.MaBan
FROM ChiTietDatBan ct
JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat
WHERE ct.MaBan IN (?, ?)
  AND p.TrangThai IN ('CONFIRMED', 'CHECKED_IN')
  AND p.ThoiGianBatDau < ?
  AND p.ThoiGianKetThuc > ?
LIMIT 1;

-- Upsert the customer, then select MaKhachHang by the unique phone number.
INSERT INTO KhachHang (HoTen, SoDienThoai, Email)
VALUES (?, ?, ?)
ON DUPLICATE KEY UPDATE HoTen = ?, Email = ?;

SELECT MaKhachHang
FROM KhachHang
WHERE SoDienThoai = ?;

-- Insert the reservation, read its generated ID on the same connection, then
-- insert one ChiTietDatBan row for each selected table before committing.
INSERT INTO PhieuDatBan
    (MaKhachHang, ThoiGianBatDau, ThoiGianKetThuc, SoLuongKhach, TrangThai, TokenQR)
VALUES (?, ?, ?, ?, 'CONFIRMED', ?);

-- Example for two selected tables; generate bound placeholders for the actual
-- number of tables and use the generated MaPhieuDat.
INSERT INTO ChiTietDatBan (MaPhieuDat, MaBan, GhiChu)
VALUES (?, ?, ?), (?, ?, ?);

-- Recalculate selected table statuses using section 8 before COMMIT so an
-- already OCCUPIED table is not incorrectly changed to RESERVED.

COMMIT;

-- Roll back instead of committing if validation, conflict checking, or any
-- insert fails. Generate TokenQR with a cryptographically secure random token.

-- 3. Look up a reservation by reservation ID and phone number.
SELECT p.MaPhieuDat, kh.HoTen, kh.SoDienThoai,
       p.ThoiGianBatDau, p.ThoiGianKetThuc, p.SoLuongKhach,
       p.TrangThai, p.TokenQR, b.SoBan, kv.TenKhuVuc
FROM PhieuDatBan p
JOIN KhachHang kh ON kh.MaKhachHang = p.MaKhachHang
JOIN ChiTietDatBan ct ON ct.MaPhieuDat = p.MaPhieuDat
JOIN Ban b ON b.MaBan = ct.MaBan
JOIN KhuVuc kv ON kv.MaKhuVuc = b.MaKhuVuc
WHERE p.MaPhieuDat = ?
  AND kh.SoDienThoai = ?;

-- 4. Change a reservation (CONFIRMED only): lock the reservation, lock the
-- union of its old and requested tables ordered by MaBan, recheck conflicts
-- excluding this MaPhieuDat, update the time/guest fields, replace its detail
-- rows, then commit. Roll back on any conflict or failed validation.
START TRANSACTION;
SELECT TrangThai
FROM PhieuDatBan
WHERE MaPhieuDat = ?
FOR UPDATE;

SELECT MaBan
FROM ChiTietDatBan
WHERE MaPhieuDat = ?
ORDER BY MaBan
FOR UPDATE;

-- Bind the union of old and new IDs in this locking read, ordered to reduce
-- deadlocks. Verify all IDs exist and none is MAINTENANCE.
SELECT MaBan, TrangThai
FROM Ban
WHERE MaBan IN (?, ?, ?)
ORDER BY MaBan
FOR UPDATE;

-- Check new tables for conflicts after all table rows are locked.
SELECT ct.MaBan
FROM ChiTietDatBan ct
JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat
WHERE ct.MaBan IN (?, ?)
  AND p.MaPhieuDat <> ?
  AND p.TrangThai IN ('CONFIRMED', 'CHECKED_IN')
  AND p.ThoiGianBatDau < ?
  AND p.ThoiGianKetThuc > ?
LIMIT 1;

UPDATE PhieuDatBan
SET ThoiGianBatDau = ?, ThoiGianKetThuc = ?, SoLuongKhach = ?
WHERE MaPhieuDat = ? AND TrangThai = 'CONFIRMED';

DELETE FROM ChiTietDatBan
WHERE MaPhieuDat = ?;

-- Insert replacement detail rows, mark new tables RESERVED, recalculate the
-- released old tables (section 8), then COMMIT.

-- 5. Cancel a reservation without deleting its audit history.
START TRANSACTION;
SELECT TrangThai
FROM PhieuDatBan
WHERE MaPhieuDat = ?
FOR UPDATE;

SELECT MaBan
FROM ChiTietDatBan
WHERE MaPhieuDat = ?
ORDER BY MaBan
FOR UPDATE;

UPDATE PhieuDatBan
SET TrangThai = 'CANCELLED'
WHERE MaPhieuDat = ? AND TrangThai = 'CONFIRMED';
-- Check affected-row count; if zero, reject the state transition and ROLLBACK.
-- Recalculate affected Ban statuses before COMMIT (see section 8).

-- 6. Check in by QR token. Bind the backend's current time in the restaurant
-- timezone as the second parameter; reject if this SELECT returns no row.
START TRANSACTION;
SELECT MaPhieuDat
FROM PhieuDatBan
WHERE TokenQR = ?
  AND TrangThai = 'CONFIRMED'
  AND ? BETWEEN DATE_SUB(ThoiGianBatDau, INTERVAL 15 MINUTE)
            AND DATE_ADD(ThoiGianBatDau, INTERVAL 15 MINUTE)
FOR UPDATE;

SELECT b.MaBan, b.TrangThai
FROM Ban b
JOIN ChiTietDatBan ct ON ct.MaBan = b.MaBan
WHERE ct.MaPhieuDat = ?
ORDER BY b.MaBan
FOR UPDATE;
-- Roll back if any assigned table is MAINTENANCE.

UPDATE PhieuDatBan
SET TrangThai = 'CHECKED_IN'
WHERE MaPhieuDat = ? AND TrangThai = 'CONFIRMED';

UPDATE Ban b
JOIN ChiTietDatBan ct ON ct.MaBan = b.MaBan
SET b.TrangThai = 'OCCUPIED'
WHERE ct.MaPhieuDat = ?;
-- Check affected-row counts and COMMIT; otherwise ROLLBACK.

-- 7. Complete a checked-in reservation. Collect and lock its tables before
-- changing the reservation status, then recalculate those table statuses.
START TRANSACTION;
SELECT TrangThai
FROM PhieuDatBan
WHERE MaPhieuDat = ?
FOR UPDATE;

SELECT MaBan
FROM ChiTietDatBan
WHERE MaPhieuDat = ?
ORDER BY MaBan
FOR UPDATE;

UPDATE PhieuDatBan
SET TrangThai = 'COMPLETED'
WHERE MaPhieuDat = ? AND TrangThai = 'CHECKED_IN';
-- Check affected-row count, recalculate affected Ban statuses, then COMMIT.

-- Mark a confirmed reservation NO_SHOW only after the 15-minute grace period.
START TRANSACTION;
SELECT MaPhieuDat
FROM PhieuDatBan
WHERE MaPhieuDat = ? AND TrangThai = 'CONFIRMED'
FOR UPDATE;

SELECT MaBan
FROM ChiTietDatBan
WHERE MaPhieuDat = ?
ORDER BY MaBan
FOR UPDATE;

UPDATE PhieuDatBan
SET TrangThai = 'NO_SHOW'
WHERE MaPhieuDat = ?
  AND TrangThai = 'CONFIRMED'
  AND ? > DATE_ADD(ThoiGianBatDau, INTERVAL 15 MINUTE);
-- Check affected-row count, recalculate affected Ban statuses, then COMMIT.

-- 8. Recalculate table status after cancellation, completion, or NO_SHOW.
-- Run in the same transaction, restricted to the affected MaBan IDs.
UPDATE Ban b
SET b.TrangThai = CASE
    WHEN EXISTS (
        SELECT 1
        FROM ChiTietDatBan ct
        JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat
        WHERE ct.MaBan = b.MaBan AND p.TrangThai = 'CHECKED_IN'
    ) THEN 'OCCUPIED'
    WHEN EXISTS (
        SELECT 1
        FROM ChiTietDatBan ct
        JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat
        WHERE ct.MaBan = b.MaBan AND p.TrangThai = 'CONFIRMED'
    ) THEN 'RESERVED'
    ELSE 'AVAILABLE'
END
WHERE b.MaBan IN (?, ?)
  AND b.TrangThai <> 'MAINTENANCE';
