CREATE DATABASE IF NOT EXISTS QuanLyDatBanNhaHang
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE QuanLyDatBanNhaHang;

-- 1. Bảng NguoiDung (Nhân viên & Quản lý nội bộ)
CREATE TABLE NguoiDung (
    MaNguoiDung INT AUTO_INCREMENT PRIMARY KEY,
    TenDangNhap VARCHAR(50) NOT NULL UNIQUE,
    MatKhauHash VARCHAR(255) NOT NULL,
    HoTen VARCHAR(100) NOT NULL,
    VaiTro VARCHAR(20) NOT NULL,
    CONSTRAINT CK_NguoiDung_VaiTro CHECK (VaiTro IN ('STAFF', 'ADMIN'))
) ENGINE=InnoDB;

-- 2. Bảng KhuVuc
CREATE TABLE KhuVuc (
    MaKhuVuc INT AUTO_INCREMENT PRIMARY KEY,
    TenKhuVuc VARCHAR(50) NOT NULL,
    MoTa TEXT
) ENGINE=InnoDB;

-- 3. Bảng Ban
CREATE TABLE Ban (
    MaBan INT AUTO_INCREMENT PRIMARY KEY,
    MaKhuVuc INT NOT NULL,
    SoBan VARCHAR(10) NOT NULL UNIQUE,
    SucChua INT NOT NULL CHECK (SucChua > 0),
    TrangThai VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
    CONSTRAINT CK_Ban_TrangThai
        CHECK (TrangThai IN ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'MAINTENANCE')),
    CONSTRAINT FK_Ban_KhuVuc FOREIGN KEY (MaKhuVuc)
        REFERENCES KhuVuc(MaKhuVuc)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX IX_Ban_KhuVuc_SucChua (MaKhuVuc, SucChua)
) ENGINE=InnoDB;

-- 4. Bảng KhachHang
CREATE TABLE KhachHang (
    MaKhachHang INT AUTO_INCREMENT PRIMARY KEY,
    HoTen VARCHAR(100) NOT NULL,
    SoDienThoai VARCHAR(15) NOT NULL UNIQUE,
    Email VARCHAR(100)
) ENGINE=InnoDB;

-- 5. Bảng PhieuDatBan
CREATE TABLE PhieuDatBan (
    MaPhieuDat INT AUTO_INCREMENT PRIMARY KEY,
    MaKhachHang INT NOT NULL,
    ThoiGianBatDau DATETIME NOT NULL,
    ThoiGianKetThuc DATETIME NOT NULL,
    SoLuongKhach INT NOT NULL CHECK (SoLuongKhach > 0),
    TrangThai VARCHAR(30) NOT NULL DEFAULT 'CONFIRMED',
    TokenQR VARCHAR(255) NOT NULL UNIQUE,
    CONSTRAINT CK_Phieu_ThoiGian
        CHECK (ThoiGianKetThuc > ThoiGianBatDau),
    CONSTRAINT CK_Phieu_TrangThai
        CHECK (TrangThai IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
    CONSTRAINT CK_Phieu_TokenQR
        CHECK (CHAR_LENGTH(TokenQR) > 0),
    CONSTRAINT FK_Phieu_KhachHang FOREIGN KEY (MaKhachHang)
        REFERENCES KhachHang(MaKhachHang)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX IX_Phieu_TrangThai_ThoiGian
        (TrangThai, ThoiGianBatDau, ThoiGianKetThuc)
) ENGINE=InnoDB;

-- 6. Bảng ChiTietDatBan (Bảng trung gian quan hệ N-N giữa PhieuDatBan và Ban)
CREATE TABLE ChiTietDatBan (
    MaChiTiet INT AUTO_INCREMENT PRIMARY KEY,
    MaPhieuDat INT NOT NULL,
    MaBan INT NOT NULL,
    GhiChu TEXT,
    CONSTRAINT FK_ChiTiet_Phieu FOREIGN KEY (MaPhieuDat)
        REFERENCES PhieuDatBan(MaPhieuDat)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT FK_ChiTiet_Ban FOREIGN KEY (MaBan)
        REFERENCES Ban(MaBan)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT UQ_ChiTiet_Phieu_Ban UNIQUE (MaPhieuDat, MaBan),
    INDEX IX_ChiTiet_Ban_Phieu (MaBan, MaPhieuDat)
) ENGINE=InnoDB;