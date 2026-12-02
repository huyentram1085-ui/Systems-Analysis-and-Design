#include "services/booking_service.hpp"

#include "models/api_error.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <ctime>
#include <iomanip>
#include <map>
#include <sstream>
#include <stdexcept>
#include <utility>

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <bcrypt.h>
#else
#include <random>
#endif

namespace restaurant {
namespace {

constexpr int kBookingDurationMinutes = 120;
constexpr int kChangeCutoffMinutes = 60;

std::string trim(std::string value) {
    const auto first = std::find_if_not(value.begin(), value.end(), [](unsigned char ch) {
        return std::isspace(ch) != 0;
    });
    const auto last = std::find_if_not(value.rbegin(), value.rend(), [](unsigned char ch) {
        return std::isspace(ch) != 0;
    }).base();
    if (first >= last) {
        return {};
    }
    return std::string(first, last);
}

std::int64_t json_integer(const DbRow& row, const std::string& field) {
    const auto found = row.find(field);
    if (found == row.end() || found->second.is_null()) {
        throw std::runtime_error("Missing database field: " + field);
    }
    if (found->second.is_number_integer()) {
        return found->second.get<std::int64_t>();
    }
    return std::stoll(found->second.get<std::string>());
}

std::string json_string(const DbRow& row, const std::string& field) {
    const auto found = row.find(field);
    if (found == row.end() || found->second.is_null()) {
        return {};
    }
    if (found->second.is_string()) {
        return found->second.get<std::string>();
    }
    return found->second.dump();
}

std::tm local_time(std::time_t value) {
    std::tm result{};
#ifdef _WIN32
    if (localtime_s(&result, &value) != 0) {
        throw ApiError(400, "INVALID_DATETIME", "Ngày giờ không hợp lệ.");
    }
#else
    if (localtime_r(&value, &result) == nullptr) {
        throw ApiError(400, "INVALID_DATETIME", "Ngày giờ không hợp lệ.");
    }
#endif
    return result;
}

std::time_t to_epoch(const std::string& normalized) {
    std::tm parsed{};
    std::istringstream input(normalized);
    input >> std::get_time(&parsed, "%Y-%m-%d %H:%M:%S");
    if (input.fail()) {
        throw ApiError(400, "INVALID_DATETIME",
                       "startAt phải có định dạng YYYY-MM-DDTHH:MM[:SS].");
    }

    const int year = parsed.tm_year;
    const int month = parsed.tm_mon;
    const int day = parsed.tm_mday;
    const int hour = parsed.tm_hour;
    const int minute = parsed.tm_min;
    const int second = parsed.tm_sec;
    parsed.tm_isdst = -1;
    const std::time_t result = std::mktime(&parsed);
    if (result == static_cast<std::time_t>(-1)) {
        throw ApiError(400, "INVALID_DATETIME", "Ngày giờ không hợp lệ.");
    }

    const std::tm verified = local_time(result);
    if (verified.tm_year != year || verified.tm_mon != month ||
        verified.tm_mday != day || verified.tm_hour != hour ||
        verified.tm_min != minute || verified.tm_sec != second) {
        throw ApiError(400, "INVALID_DATETIME", "Ngày giờ không tồn tại.");
    }
    return result;
}

std::string format_datetime(std::time_t value) {
    const std::tm local = local_time(value);
    std::ostringstream output;
    output << std::put_time(&local, "%Y-%m-%d %H:%M:%S");
    return output.str();
}

void require_text(const std::string& value, const std::string& field) {
    if (trim(value).empty()) {
        throw ApiError(400, "MISSING_FIELD", field + " không được để trống.");
    }
}

void validate_request(const ReservationRequest& request) {
    if (request.area_id <= 0) {
        throw ApiError(400, "INVALID_AREA", "areaId phải là số nguyên dương.");
    }
    if (request.guest_count <= 0) {
        throw ApiError(400, "INVALID_GUEST_COUNT",
                       "guestCount phải là số nguyên dương.");
    }
    require_text(request.customer_name, "customer.name");
    require_text(request.customer_phone, "customer.phone");
}

void validate_selected_tables(const std::vector<std::int64_t>& table_ids,
                              const std::vector<DbRow>& locked_tables,
                              std::int64_t area_id,
                              int guest_count) {
    std::map<std::int64_t, const DbRow*> rows_by_id;
    for (const DbRow& row : locked_tables) {
        rows_by_id.emplace(json_integer(row, "tableId"), &row);
    }

    int total_capacity = 0;
    for (const std::int64_t table_id : table_ids) {
        const auto found = rows_by_id.find(table_id);
        if (found == rows_by_id.end()) {
            throw ApiError(422, "TABLE_NOT_FOUND",
                           "Một hoặc nhiều bàn được chọn không tồn tại.");
        }
        const DbRow& row = *found->second;
        if (json_integer(row, "areaId") != area_id) {
            throw ApiError(422, "TABLE_AREA_MISMATCH",
                           "Các bàn được chọn phải thuộc khu vực đã tìm.");
        }
        if (json_string(row, "status") == "MAINTENANCE") {
            throw ApiError(409, "TABLE_UNAVAILABLE",
                           "Một hoặc nhiều bàn đang bảo trì.");
        }
        total_capacity += static_cast<int>(json_integer(row, "capacity"));
    }

    if (total_capacity < guest_count) {
        throw ApiError(422, "INSUFFICIENT_CAPACITY",
                       "Tổng sức chứa của các bàn nhỏ hơn số khách.");
    }
}

void validate_change_window(const std::string& starts_at) {
    const std::time_t start = to_epoch(starts_at);
    const std::time_t now = std::time(nullptr);
    const double minutes_before = std::difftime(start, now) / 60.0;
    if (minutes_before < kChangeCutoffMinutes) {
        throw ApiError(409, "CHANGE_WINDOW_CLOSED",
                       "Chỉ được đổi hoặc hủy trước giờ hẹn ít nhất 60 phút.");
    }
}

} // namespace

BookingService::BookingService(DbConfig config) : config_(std::move(config)) {}

MySqlConnection BookingService::connect() const {
    return MySqlConnection(config_);
}

nlohmann::json BookingService::health() {
    MySqlConnection connection = connect();
    const auto rows = connection.query("SELECT 1 AS healthy");
    if (rows.size() != 1 || json_integer(rows.front(), "healthy") != 1) {
        throw std::runtime_error("MySQL health check returned an unexpected result");
    }
    return {{"status", "ok"}, {"database", "connected"}};
}

std::string BookingService::normalize_datetime(const std::string& value) {
    if (value.size() != 16 && value.size() != 19) {
        throw ApiError(400, "INVALID_DATETIME",
                       "startAt phải có định dạng YYYY-MM-DDTHH:MM[:SS].");
    }
    std::string normalized = value;
    if (normalized[10] == 'T') {
        normalized[10] = ' ';
    }
    if (normalized[10] != ' ') {
        throw ApiError(400, "INVALID_DATETIME",
                       "startAt phải có định dạng YYYY-MM-DDTHH:MM[:SS].");
    }
    if (normalized.size() == 16) {
        normalized += ":00";
    }
    (void)to_epoch(normalized);
    return normalized;
}

std::string BookingService::add_booking_duration(const std::string& starts_at) {
    const std::time_t start = to_epoch(starts_at);
    return format_datetime(start + kBookingDurationMinutes * 60);
}

void BookingService::validate_future_time(const std::string& starts_at) {
    if (to_epoch(starts_at) <= std::time(nullptr)) {
        throw ApiError(422, "START_TIME_IN_PAST",
                       "Thời gian đặt bàn phải ở trong tương lai.");
    }
}

std::string BookingService::make_qr_token() {
    std::array<unsigned char, 32> bytes{};
#ifdef _WIN32
    const NTSTATUS status = BCryptGenRandom(
        nullptr, bytes.data(), static_cast<ULONG>(bytes.size()),
        BCRYPT_USE_SYSTEM_PREFERRED_RNG);
    if (status < 0) {
        throw std::runtime_error("Unable to generate secure QR token");
    }
#else
    std::random_device random;
    for (unsigned char& byte : bytes) {
        byte = static_cast<unsigned char>(random());
    }
#endif

    static constexpr char hex[] = "0123456789abcdef";
    std::string token;
    token.reserve(bytes.size() * 2);
    for (const unsigned char byte : bytes) {
        token.push_back(hex[byte >> 4]);
        token.push_back(hex[byte & 0x0F]);
    }
    return token;
}

std::string BookingService::make_reservation_code(std::int64_t id) {
    std::ostringstream output;
    output << "RSV" << std::setw(6) << std::setfill('0') << id;
    return output.str();
}

std::int64_t BookingService::parse_reservation_id(const std::string& code) {
    std::string digits = code;
    if (digits.size() >= 3 &&
        std::toupper(static_cast<unsigned char>(digits[0])) == 'R' &&
        std::toupper(static_cast<unsigned char>(digits[1])) == 'S' &&
        std::toupper(static_cast<unsigned char>(digits[2])) == 'V') {
        digits.erase(0, 3);
    }
    if (digits.empty() ||
        !std::all_of(digits.begin(), digits.end(), [](unsigned char ch) {
            return std::isdigit(ch) != 0;
        })) {
        throw ApiError(400, "INVALID_RESERVATION_CODE",
                       "Mã đặt bàn không đúng định dạng.");
    }
    try {
        const std::int64_t id = std::stoll(digits);
        if (id <= 0) {
            throw ApiError(400, "INVALID_RESERVATION_CODE",
                           "Mã đặt bàn không đúng định dạng.");
        }
        return id;
    } catch (const std::out_of_range&) {
        throw ApiError(400, "INVALID_RESERVATION_CODE",
                       "Mã đặt bàn không đúng định dạng.");
    }
}

std::vector<std::int64_t> BookingService::normalize_table_ids(
    const std::vector<std::int64_t>& table_ids) {
    if (table_ids.empty()) {
        throw ApiError(400, "NO_TABLES_SELECTED",
                       "Cần chọn ít nhất một bàn.");
    }
    std::vector<std::int64_t> normalized = table_ids;
    if (std::any_of(normalized.begin(), normalized.end(),
                    [](std::int64_t id) { return id <= 0; })) {
        throw ApiError(400, "INVALID_TABLE_ID",
                       "Mã bàn phải là số nguyên dương.");
    }
    std::sort(normalized.begin(), normalized.end());
    if (std::adjacent_find(normalized.begin(), normalized.end()) != normalized.end()) {
        throw ApiError(400, "DUPLICATE_TABLE_ID",
                       "Danh sách bàn không được chứa mã trùng.");
    }
    return normalized;
}

std::vector<DbParam> BookingService::table_id_parameters(
    const std::vector<std::int64_t>& table_ids) {
    std::vector<DbParam> parameters;
    parameters.reserve(table_ids.size());
    for (const std::int64_t id : table_ids) {
        parameters.emplace_back(id);
    }
    return parameters;
}

std::string BookingService::placeholders(std::size_t count) {
    if (count == 0) {
        throw std::logic_error("Cannot build an empty SQL placeholder list");
    }
    std::string result;
    for (std::size_t index = 0; index < count; ++index) {
        if (index != 0) {
            result += ", ";
        }
        result += '?';
    }
    return result;
}

std::string BookingService::placeholders_for_rows(std::size_t row_count,
                                                   std::size_t column_count) {
    if (row_count == 0 || column_count == 0) {
        throw std::logic_error("Cannot build empty SQL value rows");
    }
    std::string result;
    for (std::size_t row = 0; row < row_count; ++row) {
        if (row != 0) {
            result += ", ";
        }
        result += '(';
        for (std::size_t column = 0; column < column_count; ++column) {
            if (column != 0) {
                result += ", ";
            }
            result += '?';
        }
        result += ')';
    }
    return result;
}

std::vector<DbRow> BookingService::lock_tables(
    MySqlConnection& connection,
    const std::vector<std::int64_t>& table_ids) {
    if (table_ids.empty()) {
        return {};
    }
    const std::string sql =
        "SELECT MaBan AS tableId, MaKhuVuc AS areaId, SucChua AS capacity, "
        "TrangThai AS status FROM Ban WHERE MaBan IN (" +
        placeholders(table_ids.size()) + ") ORDER BY MaBan FOR UPDATE";
    return connection.query(sql, table_id_parameters(table_ids));
}

void BookingService::ensure_no_conflicts(
    MySqlConnection& connection,
    const std::vector<std::int64_t>& table_ids,
    const std::string& starts_at,
    const std::string& ends_at,
    std::int64_t excluded_reservation_id) {
    std::string sql =
        "SELECT ct.MaBan AS tableId FROM ChiTietDatBan ct "
        "JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat "
        "WHERE ct.MaBan IN (" + placeholders(table_ids.size()) + ") "
        "AND p.TrangThai IN ('CONFIRMED', 'CHECKED_IN') "
        "AND p.ThoiGianBatDau < ? AND p.ThoiGianKetThuc > ?";
    std::vector<DbParam> parameters = table_id_parameters(table_ids);
    parameters.emplace_back(ends_at);
    parameters.emplace_back(starts_at);
    if (excluded_reservation_id > 0) {
        sql += " AND p.MaPhieuDat <> ?";
        parameters.emplace_back(excluded_reservation_id);
    }
    sql += " LIMIT 1";

    if (!connection.query(sql, parameters).empty()) {
        throw ApiError(409, "BOOKING_CONFLICT",
                       "Một hoặc nhiều bàn vừa được đặt trong khung giờ này.");
    }
}

void BookingService::recalculate_table_statuses(
    MySqlConnection& connection,
    const std::vector<std::int64_t>& table_ids) {
    if (table_ids.empty()) {
        return;
    }
    const std::string sql =
        "UPDATE Ban b SET TrangThai = CASE "
        "WHEN EXISTS (SELECT 1 FROM ChiTietDatBan ct "
        "JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat "
        "WHERE ct.MaBan = b.MaBan AND p.TrangThai = 'CHECKED_IN') "
        "THEN 'OCCUPIED' "
        "WHEN EXISTS (SELECT 1 FROM ChiTietDatBan ct "
        "JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat "
        "WHERE ct.MaBan = b.MaBan AND p.TrangThai = 'CONFIRMED') "
        "THEN 'RESERVED' ELSE 'AVAILABLE' END "
        "WHERE b.MaBan IN (" + placeholders(table_ids.size()) + ") "
        "AND b.TrangThai <> 'MAINTENANCE'";
    connection.execute(sql, table_id_parameters(table_ids));
}

nlohmann::json BookingService::find_available_tables(
    const AvailabilityRequest& request) {
    if (request.area_id <= 0 || request.guest_count <= 0) {
        throw ApiError(400, "INVALID_SEARCH",
                       "areaId và guestCount phải là số nguyên dương.");
    }
    const std::string starts_at = normalize_datetime(request.starts_at);
    validate_future_time(starts_at);
    const std::string ends_at = add_booking_duration(starts_at);

    MySqlConnection connection = connect();
    const auto rows = connection.query(
        "SELECT b.MaBan AS tableId, b.SoBan AS tableNumber, "
        "b.SucChua AS capacity, 'AVAILABLE' AS status, "
        "kv.MaKhuVuc AS areaId, kv.TenKhuVuc AS areaName "
        "FROM Ban b JOIN KhuVuc kv ON kv.MaKhuVuc = b.MaKhuVuc "
        "WHERE b.MaKhuVuc = ? AND b.SucChua >= ? "
        "AND b.TrangThai <> 'MAINTENANCE' "
        "AND NOT EXISTS (SELECT 1 FROM ChiTietDatBan ct "
        "JOIN PhieuDatBan p ON p.MaPhieuDat = ct.MaPhieuDat "
        "WHERE ct.MaBan = b.MaBan "
        "AND p.TrangThai IN ('CONFIRMED', 'CHECKED_IN') "
        "AND p.ThoiGianBatDau < ? AND p.ThoiGianKetThuc > ?) "
        "ORDER BY b.SucChua, b.SoBan",
        {request.area_id, static_cast<std::int64_t>(request.guest_count),
         ends_at, starts_at});

    nlohmann::json tables = nlohmann::json::array();
    for (const DbRow& row : rows) {
        tables.push_back({
            {"tableId", json_integer(row, "tableId")},
            {"tableNumber", json_string(row, "tableNumber")},
            {"capacity", json_integer(row, "capacity")},
            {"status", json_string(row, "status")},
            {"areaId", json_integer(row, "areaId")},
            {"areaName", json_string(row, "areaName")}
        });
    }
    return {
        {"startsAt", starts_at},
        {"endsAt", ends_at},
        {"tables", std::move(tables)}
    };
}

nlohmann::json BookingService::create_reservation(
    const ReservationRequest& request) {
    validate_request(request);
    const std::vector<std::int64_t> table_ids =
        normalize_table_ids(request.table_ids);
    const std::string starts_at = normalize_datetime(request.starts_at);
    validate_future_time(starts_at);
    const std::string ends_at = add_booking_duration(starts_at);
    const std::string customer_name = trim(request.customer_name);
    const std::string customer_phone = trim(request.customer_phone);
    const std::string customer_email = trim(request.customer_email);
    const std::string note = trim(request.note);

    MySqlConnection connection = connect();
    Transaction transaction(connection);

    const std::vector<DbRow> locked_tables = lock_tables(connection, table_ids);
    if (locked_tables.size() != table_ids.size()) {
        throw ApiError(422, "TABLE_NOT_FOUND",
                       "Một hoặc nhiều bàn được chọn không tồn tại.");
    }
    validate_selected_tables(table_ids, locked_tables,
                             request.area_id, request.guest_count);
    ensure_no_conflicts(connection, table_ids, starts_at, ends_at);

    connection.execute(
        "INSERT INTO KhachHang (HoTen, SoDienThoai, Email) "
        "VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE HoTen = ?, Email = ?",
        {customer_name, customer_phone, customer_email,
         customer_name, customer_email});
    const auto customer_rows = connection.query(
        "SELECT MaKhachHang AS customerId FROM KhachHang WHERE SoDienThoai = ?",
        {customer_phone});
    if (customer_rows.size() != 1) {
        throw std::runtime_error("Customer upsert did not resolve one customer");
    }
    const std::int64_t customer_id =
        json_integer(customer_rows.front(), "customerId");

    const std::string token = make_qr_token();
    const ExecuteResult inserted = connection.execute(
        "INSERT INTO PhieuDatBan "
        "(MaKhachHang, ThoiGianBatDau, ThoiGianKetThuc, SoLuongKhach, "
        "TrangThai, TokenQR) VALUES (?, ?, ?, ?, 'CONFIRMED', ?)",
        {customer_id, starts_at, ends_at,
         static_cast<std::int64_t>(request.guest_count), token});
    if (inserted.insert_id == 0) {
        throw std::runtime_error("Reservation insert did not return an ID");
    }

    for (const std::int64_t table_id : table_ids) {
        connection.execute(
            "INSERT INTO ChiTietDatBan (MaPhieuDat, MaBan, GhiChu) "
            "VALUES (?, ?, ?)",
            {static_cast<std::int64_t>(inserted.insert_id), table_id, note});
    }
    recalculate_table_statuses(connection, table_ids);
    transaction.commit();

    return {
        {"reservationId", inserted.insert_id},
        {"reservationCode", make_reservation_code(
             static_cast<std::int64_t>(inserted.insert_id))},
        {"customerId", customer_id},
        {"startsAt", starts_at},
        {"endsAt", ends_at},
        {"guestCount", request.guest_count},
        {"status", "CONFIRMED"},
        {"tokenQR", token},
        {"tableIds", table_ids}
    };
}

nlohmann::json BookingService::get_reservation(const std::string& code,
                                                const std::string& phone) {
    require_text(phone, "phone");
    const std::int64_t reservation_id = parse_reservation_id(code);
    MySqlConnection connection = connect();
    const auto rows = connection.query(
        "SELECT p.MaPhieuDat AS reservationId, p.ThoiGianBatDau AS startsAt, "
        "p.ThoiGianKetThuc AS endsAt, p.SoLuongKhach AS guestCount, "
        "p.TrangThai AS status, p.TokenQR AS tokenQR, "
        "kh.HoTen AS customerName, kh.SoDienThoai AS customerPhone, "
        "kh.Email AS customerEmail, b.MaBan AS tableId, b.SoBan AS tableNumber, "
        "b.SucChua AS capacity, kv.MaKhuVuc AS areaId, "
        "kv.TenKhuVuc AS areaName, ct.GhiChu AS note "
        "FROM PhieuDatBan p "
        "JOIN KhachHang kh ON kh.MaKhachHang = p.MaKhachHang "
        "JOIN ChiTietDatBan ct ON ct.MaPhieuDat = p.MaPhieuDat "
        "JOIN Ban b ON b.MaBan = ct.MaBan "
        "JOIN KhuVuc kv ON kv.MaKhuVuc = b.MaKhuVuc "
        "WHERE p.MaPhieuDat = ? AND kh.SoDienThoai = ? "
        "ORDER BY b.SoBan",
        {reservation_id, trim(phone)});
    if (rows.empty()) {
        throw ApiError(404, "RESERVATION_NOT_FOUND",
                       "Không tìm thấy phiếu với mã và số điện thoại này.");
    }

    const DbRow& first = rows.front();
    nlohmann::json tables = nlohmann::json::array();
    for (const DbRow& row : rows) {
        tables.push_back({
            {"tableId", json_integer(row, "tableId")},
            {"tableNumber", json_string(row, "tableNumber")},
            {"capacity", json_integer(row, "capacity")},
            {"areaId", json_integer(row, "areaId")},
            {"areaName", json_string(row, "areaName")},
            {"note", json_string(row, "note")}
        });
    }
    const std::int64_t id = json_integer(first, "reservationId");
    return {
        {"reservationId", id},
        {"reservationCode", make_reservation_code(id)},
        {"startsAt", json_string(first, "startsAt")},
        {"endsAt", json_string(first, "endsAt")},
        {"guestCount", json_integer(first, "guestCount")},
        {"status", json_string(first, "status")},
        {"tokenQR", json_string(first, "tokenQR")},
        {"customer", {
             {"name", json_string(first, "customerName")},
             {"phone", json_string(first, "customerPhone")},
             {"email", json_string(first, "customerEmail")}
         }},
        {"tables", std::move(tables)}
    };
}

nlohmann::json BookingService::update_reservation(
    const std::string& code,
    const ReservationUpdateRequest& request) {
    const std::int64_t reservation_id = parse_reservation_id(code);
    const std::vector<std::int64_t> table_ids =
        normalize_table_ids(request.table_ids);
    if (request.area_id <= 0 || request.guest_count <= 0) {
        throw ApiError(400, "INVALID_UPDATE",
                       "areaId và guestCount phải là số nguyên dương.");
    }
    require_text(request.customer_phone_for_verification, "phone");
    const std::string starts_at = normalize_datetime(request.starts_at);
    validate_future_time(starts_at);
    const std::string ends_at = add_booking_duration(starts_at);
    const std::string note = trim(request.note);

    MySqlConnection connection = connect();
    Transaction transaction(connection);
    const auto customer_rows = connection.query(
        "SELECT MaKhachHang AS customerId FROM KhachHang "
        "WHERE SoDienThoai = ?",
        {trim(request.customer_phone_for_verification)});
    if (customer_rows.empty()) {
        throw ApiError(404, "RESERVATION_NOT_FOUND",
                       "Không tìm thấy phiếu với mã và số điện thoại này.");
    }
    const std::int64_t customer_id =
        json_integer(customer_rows.front(), "customerId");
    const auto reservation_rows = connection.query(
        "SELECT TrangThai AS status, ThoiGianBatDau AS startsAt "
        "FROM PhieuDatBan WHERE MaPhieuDat = ? AND MaKhachHang = ? FOR UPDATE",
        {reservation_id, customer_id});
    if (reservation_rows.empty()) {
        throw ApiError(404, "RESERVATION_NOT_FOUND",
                       "Không tìm thấy phiếu với mã và số điện thoại này.");
    }
    if (json_string(reservation_rows.front(), "status") != "CONFIRMED") {
        throw ApiError(409, "INVALID_RESERVATION_STATUS",
                       "Chỉ được đổi phiếu đang ở trạng thái CONFIRMED.");
    }
    validate_change_window(json_string(reservation_rows.front(), "startsAt"));

    const auto old_table_rows = connection.query(
        "SELECT MaBan AS tableId FROM ChiTietDatBan "
        "WHERE MaPhieuDat = ? ORDER BY MaBan FOR UPDATE",
        {reservation_id});
    std::vector<std::int64_t> old_table_ids;
    old_table_ids.reserve(old_table_rows.size());
    for (const DbRow& row : old_table_rows) {
        old_table_ids.push_back(json_integer(row, "tableId"));
    }
    std::vector<std::int64_t> all_table_ids = old_table_ids;
    all_table_ids.insert(all_table_ids.end(), table_ids.begin(), table_ids.end());
    std::sort(all_table_ids.begin(), all_table_ids.end());
    all_table_ids.erase(std::unique(all_table_ids.begin(), all_table_ids.end()),
                        all_table_ids.end());

    const std::vector<DbRow> locked_tables =
        lock_tables(connection, all_table_ids);
    if (locked_tables.size() != all_table_ids.size()) {
        throw ApiError(422, "TABLE_NOT_FOUND",
                       "Một hoặc nhiều bàn được chọn không tồn tại.");
    }
    validate_selected_tables(table_ids, locked_tables,
                             request.area_id, request.guest_count);
    ensure_no_conflicts(connection, table_ids, starts_at, ends_at,
                        reservation_id);

    connection.execute(
        "UPDATE PhieuDatBan SET ThoiGianBatDau = ?, ThoiGianKetThuc = ?, "
        "SoLuongKhach = ? WHERE MaPhieuDat = ? AND TrangThai = 'CONFIRMED'",
        {starts_at, ends_at, static_cast<std::int64_t>(request.guest_count),
         reservation_id});
    connection.execute(
        "DELETE FROM ChiTietDatBan WHERE MaPhieuDat = ?",
        {reservation_id});
    for (const std::int64_t table_id : table_ids) {
        connection.execute(
            "INSERT INTO ChiTietDatBan (MaPhieuDat, MaBan, GhiChu) "
            "VALUES (?, ?, ?)",
            {reservation_id, table_id, note});
    }
    recalculate_table_statuses(connection, all_table_ids);
    transaction.commit();

    return {
        {"reservationId", reservation_id},
        {"reservationCode", make_reservation_code(reservation_id)},
        {"startsAt", starts_at},
        {"endsAt", ends_at},
        {"guestCount", request.guest_count},
        {"status", "CONFIRMED"},
        {"tableIds", table_ids}
    };
}

nlohmann::json BookingService::cancel_reservation(const std::string& code,
                                                   const std::string& phone) {
    require_text(phone, "phone");
    const std::int64_t reservation_id = parse_reservation_id(code);

    MySqlConnection connection = connect();
    Transaction transaction(connection);
    const auto customer_rows = connection.query(
        "SELECT MaKhachHang AS customerId FROM KhachHang "
        "WHERE SoDienThoai = ?",
        {trim(phone)});
    if (customer_rows.empty()) {
        throw ApiError(404, "RESERVATION_NOT_FOUND",
                       "Không tìm thấy phiếu với mã và số điện thoại này.");
    }
    const std::int64_t customer_id =
        json_integer(customer_rows.front(), "customerId");
    const auto reservation_rows = connection.query(
        "SELECT TrangThai AS status, ThoiGianBatDau AS startsAt "
        "FROM PhieuDatBan WHERE MaPhieuDat = ? AND MaKhachHang = ? FOR UPDATE",
        {reservation_id, customer_id});
    if (reservation_rows.empty()) {
        throw ApiError(404, "RESERVATION_NOT_FOUND",
                       "Không tìm thấy phiếu với mã và số điện thoại này.");
    }
    if (json_string(reservation_rows.front(), "status") != "CONFIRMED") {
        throw ApiError(409, "INVALID_RESERVATION_STATUS",
                       "Chỉ được hủy phiếu đang ở trạng thái CONFIRMED.");
    }
    validate_change_window(json_string(reservation_rows.front(), "startsAt"));

    const auto table_rows = connection.query(
        "SELECT MaBan AS tableId FROM ChiTietDatBan "
        "WHERE MaPhieuDat = ? ORDER BY MaBan FOR UPDATE",
        {reservation_id});
    std::vector<std::int64_t> table_ids;
    table_ids.reserve(table_rows.size());
    for (const DbRow& row : table_rows) {
        table_ids.push_back(json_integer(row, "tableId"));
    }
    (void)lock_tables(connection, table_ids);

    const ExecuteResult updated = connection.execute(
        "UPDATE PhieuDatBan SET TrangThai = 'CANCELLED' "
        "WHERE MaPhieuDat = ? AND TrangThai = 'CONFIRMED'",
        {reservation_id});
    if (updated.affected_rows != 1) {
        throw ApiError(409, "RESERVATION_STATE_CHANGED",
                       "Trạng thái phiếu đã thay đổi; hãy tải lại và thử lại.");
    }
    recalculate_table_statuses(connection, table_ids);
    transaction.commit();

    return {
        {"reservationId", reservation_id},
        {"reservationCode", make_reservation_code(reservation_id)},
        {"status", "CANCELLED"}
    };
}

nlohmann::json BookingService::check_in(const std::string& token) {
    require_text(token, "tokenQR");
    if (token.size() > 255) {
        throw ApiError(400, "INVALID_QR_TOKEN",
                       "tokenQR vượt quá độ dài cho phép.");
    }

    MySqlConnection connection = connect();
    Transaction transaction(connection);
    const auto reservation_rows = connection.query(
        "SELECT MaPhieuDat AS reservationId, TrangThai AS status, "
        "ThoiGianBatDau AS startsAt, ThoiGianKetThuc AS endsAt "
        "FROM PhieuDatBan WHERE TokenQR = ? FOR UPDATE",
        {token});
    if (reservation_rows.empty()) {
        throw ApiError(404, "QR_TOKEN_INVALID",
                       "Mã QR không hợp lệ hoặc không tồn tại.");
    }

    const DbRow& reservation = reservation_rows.front();
    const std::int64_t reservation_id =
        json_integer(reservation, "reservationId");
    if (json_string(reservation, "status") != "CONFIRMED") {
        throw ApiError(409, "QR_TOKEN_ALREADY_USED",
                       "Mã QR không hợp lệ hoặc phiếu đã được check-in.");
    }

    const std::string starts_at = json_string(reservation, "startsAt");
    const std::time_t start = to_epoch(starts_at);
    const std::time_t now = std::time(nullptr);
    constexpr std::time_t kCheckInWindowSeconds = 15 * 60;
    if (now < start - kCheckInWindowSeconds) {
        throw ApiError(409, "QR_NOT_YET_VALID",
                       "Mã QR chỉ hợp lệ từ 15 phút trước giờ hẹn.");
    }
    if (now > start + kCheckInWindowSeconds) {
        throw ApiError(409, "QR_EXPIRED",
                       "Mã QR đã hết thời gian check-in; vui lòng liên hệ nhân viên.");
    }

    const auto table_rows = connection.query(
        "SELECT MaBan AS tableId FROM ChiTietDatBan "
        "WHERE MaPhieuDat = ? ORDER BY MaBan FOR UPDATE",
        {reservation_id});
    std::vector<std::int64_t> table_ids;
    table_ids.reserve(table_rows.size());
    for (const DbRow& row : table_rows) {
        table_ids.push_back(json_integer(row, "tableId"));
    }
    if (table_ids.empty()) {
        throw ApiError(409, "TABLE_ASSIGNMENT_MISSING",
                       "Phiếu đặt chưa được gán bàn.");
    }

    const auto locked_tables = lock_tables(connection, table_ids);
    if (locked_tables.size() != table_ids.size()) {
        throw ApiError(409, "TABLE_ASSIGNMENT_INVALID",
                       "Không thể xác định đầy đủ các bàn của phiếu.");
    }
    if (std::any_of(locked_tables.begin(), locked_tables.end(),
                    [](const DbRow& row) {
                        return json_string(row, "status") == "MAINTENANCE";
                    })) {
        throw ApiError(409, "TABLE_UNAVAILABLE",
                       "Không thể check-in vì bàn đang bảo trì.");
    }

    const ExecuteResult updated = connection.execute(
        "UPDATE PhieuDatBan SET TrangThai = 'CHECKED_IN' "
        "WHERE MaPhieuDat = ? AND TrangThai = 'CONFIRMED' "
        "AND ? BETWEEN DATE_SUB(ThoiGianBatDau, INTERVAL 15 MINUTE) "
        "AND DATE_ADD(ThoiGianBatDau, INTERVAL 15 MINUTE)",
        {reservation_id, format_datetime(now)});
    if (updated.affected_rows != 1) {
        throw ApiError(409, "QR_WINDOW_CLOSED",
                       "Phiếu đã thay đổi hoặc đã hết thời gian check-in.");
    }

    recalculate_table_statuses(connection, table_ids);
    const auto assigned_tables = connection.query(
        "SELECT b.MaBan AS tableId, b.SoBan AS tableNumber, "
        "kv.MaKhuVuc AS areaId, kv.TenKhuVuc AS areaName "
        "FROM ChiTietDatBan ct "
        "JOIN Ban b ON b.MaBan = ct.MaBan "
        "JOIN KhuVuc kv ON kv.MaKhuVuc = b.MaKhuVuc "
        "WHERE ct.MaPhieuDat = ? ORDER BY b.SoBan",
        {reservation_id});
    nlohmann::json tables = nlohmann::json::array();
    for (const DbRow& row : assigned_tables) {
        tables.push_back({
            {"tableId", json_integer(row, "tableId")},
            {"tableNumber", json_string(row, "tableNumber")},
            {"areaId", json_integer(row, "areaId")},
            {"areaName", json_string(row, "areaName")}
        });
    }
    transaction.commit();

    return {
        {"reservationId", reservation_id},
        {"reservationCode",
         make_reservation_code(reservation_id)},
        {"startsAt", starts_at},
        {"endsAt", json_string(reservation, "endsAt")},
        {"status", "CHECKED_IN"},
        {"tables", std::move(tables)}
    };
}

nlohmann::json BookingService::update_reservation_status(
    const std::string& code, const std::string& status) {
    if (status != "COMPLETED" && status != "NO_SHOW") {
        throw ApiError(400, "INVALID_RESERVATION_STATUS",
                       "status chỉ được là COMPLETED hoặc NO_SHOW.");
    }
    const std::int64_t reservation_id = parse_reservation_id(code);

    MySqlConnection connection = connect();
    Transaction transaction(connection);
    const auto reservation_rows = connection.query(
        "SELECT TrangThai AS status, ThoiGianBatDau AS startsAt "
        "FROM PhieuDatBan WHERE MaPhieuDat = ? FOR UPDATE",
        {reservation_id});
    if (reservation_rows.empty()) {
        throw ApiError(404, "RESERVATION_NOT_FOUND",
                       "Không tìm thấy phiếu đặt bàn.");
    }

    const DbRow& reservation = reservation_rows.front();
    const std::string current_status = json_string(reservation, "status");
    const std::string required_status =
        status == "COMPLETED" ? "CHECKED_IN" : "CONFIRMED";
    if (current_status != required_status) {
        throw ApiError(409, "INVALID_RESERVATION_STATUS",
                       status == "COMPLETED"
                           ? "Chỉ được hoàn tất phiếu đã CHECKED_IN."
                           : "Chỉ được chuyển phiếu CONFIRMED sang NO_SHOW.");
    }

    const std::time_t now = std::time(nullptr);
    if (status == "NO_SHOW") {
        const std::time_t start = to_epoch(json_string(reservation, "startsAt"));
        constexpr std::time_t kNoShowGraceSeconds = 15 * 60;
        if (now <= start + kNoShowGraceSeconds) {
            throw ApiError(409, "NO_SHOW_NOT_ALLOWED",
                           "Chỉ được chuyển NO_SHOW sau giờ hẹn hơn 15 phút.");
        }
    }

    const auto table_rows = connection.query(
        "SELECT MaBan AS tableId FROM ChiTietDatBan "
        "WHERE MaPhieuDat = ? ORDER BY MaBan FOR UPDATE",
        {reservation_id});
    std::vector<std::int64_t> table_ids;
    table_ids.reserve(table_rows.size());
    for (const DbRow& row : table_rows) {
        table_ids.push_back(json_integer(row, "tableId"));
    }
    if (table_ids.empty()) {
        throw ApiError(409, "TABLE_ASSIGNMENT_MISSING",
                       "Phiếu đặt chưa được gán bàn.");
    }
    const auto locked_tables = lock_tables(connection, table_ids);
    if (locked_tables.size() != table_ids.size()) {
        throw ApiError(409, "TABLE_ASSIGNMENT_INVALID",
                       "Không thể xác định đầy đủ các bàn của phiếu.");
    }

    const std::string sql = status == "COMPLETED"
        ? "UPDATE PhieuDatBan SET TrangThai = 'COMPLETED' "
          "WHERE MaPhieuDat = ? AND TrangThai = 'CHECKED_IN'"
        : "UPDATE PhieuDatBan SET TrangThai = 'NO_SHOW' "
          "WHERE MaPhieuDat = ? AND TrangThai = 'CONFIRMED' "
          "AND ? > DATE_ADD(ThoiGianBatDau, INTERVAL 15 MINUTE)";
    const std::vector<DbParam> parameters = status == "COMPLETED"
        ? std::vector<DbParam>{reservation_id}
        : std::vector<DbParam>{reservation_id, format_datetime(now)};
    const ExecuteResult updated = connection.execute(sql, parameters);
    if (updated.affected_rows != 1) {
        throw ApiError(409, "RESERVATION_STATE_CHANGED",
                       "Trạng thái phiếu đã thay đổi; hãy tải lại và thử lại.");
    }

    recalculate_table_statuses(connection, table_ids);
    transaction.commit();

    return {
        {"reservationId", reservation_id},
        {"reservationCode", make_reservation_code(reservation_id)},
        {"status", status}
    };
}

} // namespace restaurant
