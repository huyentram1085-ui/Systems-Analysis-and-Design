#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace restaurant {

struct AvailabilityRequest {
    std::int64_t area_id;
    int guest_count;
    std::string starts_at;
};

struct ReservationRequest {
    std::int64_t area_id;
    std::vector<std::int64_t> table_ids;
    std::string customer_name;
    std::string customer_phone;
    std::string customer_email;
    std::string starts_at;
    int guest_count;
    std::string note;
};

struct ReservationUpdateRequest {
    std::int64_t area_id;
    std::vector<std::int64_t> table_ids;
    std::string starts_at;
    int guest_count;
    std::string note;
    std::string customer_phone_for_verification;
};

} // namespace restaurant
