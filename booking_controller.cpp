#include "controllers/booking_controller.hpp"

#include "models/api_error.hpp"

#include <charconv>
#include <iostream>
#include <limits>
#include <string>
#include <utility>

#include <nlohmann/json.hpp>

namespace restaurant {
namespace {

using Json = nlohmann::json;

[[noreturn]] void bad_request(const std::string& message) {
    throw ApiError(400, "INVALID_REQUEST", message);
}

std::string required_query_string(const httplib::Request& request,
                                  const std::string& name) {
    if (!request.has_param(name)) {
        bad_request("Thiếu tham số " + name + ".");
    }
    const std::string value = request.get_param_value(name);
    if (value.empty()) {
        bad_request("Tham số " + name + " không được để trống.");
    }
    return value;
}

std::int64_t parse_integer(const std::string& value, const std::string& name) {
    std::int64_t result = 0;
    const char* begin = value.data();
    const char* end = begin + value.size();
    const auto parsed = std::from_chars(begin, end, result);
    if (parsed.ec != std::errc{} || parsed.ptr != end) {
        bad_request(name + " phải là số nguyên.");
    }
    return result;
}

std::int64_t required_query_integer(const httplib::Request& request,
                                    const std::string& name) {
    return parse_integer(required_query_string(request, name), name);
}

int required_query_int(const httplib::Request& request,
                       const std::string& name) {
    const std::int64_t value = required_query_integer(request, name);
    if (value < std::numeric_limits<int>::min() ||
        value > std::numeric_limits<int>::max()) {
        bad_request(name + " vượt quá giới hạn cho phép.");
    }
    return static_cast<int>(value);
}

Json parse_json_body(const httplib::Request& request) {
    try {
        const Json body = Json::parse(request.body);
        if (!body.is_object()) {
            bad_request("JSON body phải là một object.");
        }
        return body;
    } catch (const Json::parse_error&) {
        bad_request("Request body không phải JSON hợp lệ.");
    }
}

std::string json_string_field(const Json& object,
                              const std::string& key,
                              bool required = true) {
    const auto found = object.find(key);
    if (found == object.end() || found->is_null()) {
        if (required) {
            bad_request("Thiếu trường " + key + ".");
        }
        return {};
    }
    if (!found->is_string()) {
        bad_request(key + " phải là chuỗi.");
    }
    return found->get<std::string>();
}

std::int64_t json_integer_field(const Json& object, const std::string& key) {
    const auto found = object.find(key);
    if (found == object.end() || !found->is_number_integer()) {
        bad_request(key + " phải là số nguyên.");
    }
    if (found->is_number_unsigned() &&
        found->get<std::uint64_t>() >
            static_cast<std::uint64_t>(std::numeric_limits<std::int64_t>::max())) {
        bad_request(key + " vượt quá giới hạn số nguyên.");
    }
    return found->get<std::int64_t>();
}

int json_int_field(const Json& object, const std::string& key) {
    const std::int64_t value = json_integer_field(object, key);
    if (value < std::numeric_limits<int>::min() ||
        value > std::numeric_limits<int>::max()) {
        bad_request(key + " vượt quá giới hạn cho phép.");
    }
    return static_cast<int>(value);
}

std::vector<std::int64_t> json_id_array(const Json& object,
                                        const std::string& key) {
    const auto found = object.find(key);
    if (found == object.end() || !found->is_array()) {
        bad_request(key + " phải là một mảng mã bàn.");
    }
    std::vector<std::int64_t> values;
    values.reserve(found->size());
    for (const Json& value : *found) {
        if (!value.is_number_integer()) {
            bad_request("Mỗi phần tử trong " + key + " phải là số nguyên.");
        }
        if (value.is_number_unsigned() &&
            value.get<std::uint64_t>() >
                static_cast<std::uint64_t>(
                    std::numeric_limits<std::int64_t>::max())) {
            bad_request("Mã bàn trong " + key + " vượt quá giới hạn.");
        }
        values.push_back(value.get<std::int64_t>());
    }
    return values;
}

ReservationRequest create_request_from_json(const Json& body) {
    const auto customer = body.find("customer");
    if (customer == body.end() || !customer->is_object()) {
        bad_request("customer phải là một object.");
    }
    return {
        json_integer_field(body, "areaId"),
        json_id_array(body, "tableIds"),
        json_string_field(*customer, "name"),
        json_string_field(*customer, "phone"),
        json_string_field(*customer, "email", false),
        json_string_field(body, "startsAt"),
        json_int_field(body, "guestCount"),
        json_string_field(body, "note", false)
    };
}

ReservationUpdateRequest update_request_from_json(
    const Json& body, const std::string& phone) {
    return {
        json_integer_field(body, "areaId"),
        json_id_array(body, "tableIds"),
        json_string_field(body, "startsAt"),
        json_int_field(body, "guestCount"),
        json_string_field(body, "note", false),
        phone
    };
}

void send_json(httplib::Response& response, int status, const Json& body) {
    response.status = status;
    response.set_content(body.dump(), "application/json; charset=utf-8");
}

template <typename Handler>
void handle_request(httplib::Response& response, int success_status,
                    Handler&& handler) {
    try {
        send_json(response, success_status, handler());
    } catch (const ApiError& error) {
        send_json(response, error.status(), {
            {"error", {
                {"code", error.code()},
                {"message", error.what()}
            }}
        });
    } catch (const std::exception& error) {
        std::cerr << "Unhandled API error: " << error.what() << '\n';
        send_json(response, 500, {
            {"error", {
                {"code", "INTERNAL_ERROR"},
                {"message", "Lỗi nội bộ. Vui lòng thử lại sau."}
            }}
        });
    }
}

} // namespace

BookingController::BookingController(BookingService& service)
    : service_(service) {}

void BookingController::register_routes(httplib::Server& server) {
    server.Get("/health", [this](const httplib::Request&,
                                  httplib::Response& response) {
        handle_request(response, 200, [this] { return service_.health(); });
    });

    server.Get("/api/v1/tables/availability",
               [this](const httplib::Request& request,
                      httplib::Response& response) {
        handle_request(response, 200, [this, &request] {
            const auto duration = request.has_param("durationMinutes")
                ? parse_integer(request.get_param_value("durationMinutes"),
                                "durationMinutes")
                : 120;
            if (duration != 120) {
                bad_request("Khung giờ đặt bàn hiện được cố định ở 120 phút.");
            }
            AvailabilityRequest input{
                required_query_integer(request, "areaId"),
                required_query_int(request, "guestCount"),
                required_query_string(request, "startsAt")
            };
            return service_.find_available_tables(input);
        });
    });

    server.Post("/api/v1/reservations",
                [this](const httplib::Request& request,
                       httplib::Response& response) {
        handle_request(response, 201, [this, &request] {
            return service_.create_reservation(
                create_request_from_json(parse_json_body(request)));
        });
    });

    const std::string reservation_path =
        R"(/api/v1/reservations/([A-Za-z0-9-]+))";
    server.Get(reservation_path,
               [this](const httplib::Request& request,
                      httplib::Response& response) {
        handle_request(response, 200, [this, &request] {
            return service_.get_reservation(
                request.matches[1].str(),
                required_query_string(request, "phone"));
        });
    });

    server.Put(reservation_path,
               [this](const httplib::Request& request,
                      httplib::Response& response) {
        handle_request(response, 200, [this, &request] {
            const std::string phone = required_query_string(request, "phone");
            return service_.update_reservation(
                request.matches[1].str(),
                update_request_from_json(parse_json_body(request), phone));
        });
    });

    server.Delete(reservation_path,
                  [this](const httplib::Request& request,
                         httplib::Response& response) {
        handle_request(response, 200, [this, &request] {
            return service_.cancel_reservation(
                request.matches[1].str(),
                required_query_string(request, "phone"));
        });
    });

    server.Post("/api/v1/check-ins",
                [this](const httplib::Request& request,
                       httplib::Response& response) {
        handle_request(response, 200, [this, &request] {
            const Json body = parse_json_body(request);
            return service_.check_in(json_string_field(body, "tokenQR"));
        });
    });

    server.Patch(
        R"(/api/v1/reservations/([A-Za-z0-9-]+)/status)",
        [this](const httplib::Request& request,
               httplib::Response& response) {
            handle_request(response, 200, [this, &request] {
                const Json body = parse_json_body(request);
                return service_.update_reservation_status(
                    request.matches[1].str(),
                    json_string_field(body, "status"));
            });
        });
}

} // namespace restaurant
