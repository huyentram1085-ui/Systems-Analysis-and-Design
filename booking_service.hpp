#pragma once

#include "db/mysql_connection.hpp"
#include "models/booking.hpp"

#include <string>
#include <vector>

#include <nlohmann/json.hpp>

namespace restaurant {

class BookingService {
public:
    explicit BookingService(DbConfig config);

    nlohmann::json health();
    nlohmann::json find_available_tables(const AvailabilityRequest& request);
    nlohmann::json create_reservation(const ReservationRequest& request);
    nlohmann::json get_reservation(const std::string& code,
                                   const std::string& phone);
    nlohmann::json update_reservation(const std::string& code,
                                      const ReservationUpdateRequest& request);
    nlohmann::json cancel_reservation(const std::string& code,
                                      const std::string& phone);
    nlohmann::json check_in(const std::string& token);
    nlohmann::json update_reservation_status(const std::string& code,
                                             const std::string& status);

private:
    DbConfig config_;

    MySqlConnection connect() const;
    static std::int64_t parse_reservation_id(const std::string& code);
    static std::vector<std::int64_t> normalize_table_ids(
        const std::vector<std::int64_t>& table_ids);
    static std::string normalize_datetime(const std::string& value);
    static std::string add_booking_duration(const std::string& starts_at);
    static void validate_future_time(const std::string& starts_at);
    static std::string make_qr_token();
    static std::string make_reservation_code(std::int64_t id);

    static std::vector<DbParam> table_id_parameters(
        const std::vector<std::int64_t>& table_ids);
    static std::string placeholders(std::size_t count);
    static std::string placeholders_for_rows(std::size_t row_count,
                                             std::size_t column_count);
    static std::vector<DbRow> lock_tables(
        MySqlConnection& connection,
        const std::vector<std::int64_t>& table_ids);
    static void ensure_no_conflicts(MySqlConnection& connection,
                                    const std::vector<std::int64_t>& table_ids,
                                    const std::string& starts_at,
                                    const std::string& ends_at,
                                    std::int64_t excluded_reservation_id = 0);
    static void recalculate_table_statuses(
        MySqlConnection& connection,
        const std::vector<std::int64_t>& table_ids);
};

} // namespace restaurant
