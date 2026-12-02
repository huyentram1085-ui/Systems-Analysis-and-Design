#include "controllers/booking_controller.hpp"
#include "services/booking_service.hpp"

#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string>

namespace {

std::string environment_value(const char* name, const std::string& fallback) {
    const char* value = std::getenv(name);
    return value == nullptr ? fallback : value;
}

unsigned int environment_port(const char* name, unsigned int fallback) {
    const std::string value = environment_value(name, "");
    if (value.empty()) {
        return fallback;
    }
    try {
        std::size_t parsed_length = 0;
        const unsigned long parsed = std::stoul(value, &parsed_length);
        if (parsed_length != value.size()) {
            throw std::invalid_argument("port");
        }
        if (parsed == 0 || parsed > 65535) {
            throw std::out_of_range("port");
        }
        return static_cast<unsigned int>(parsed);
    } catch (const std::exception&) {
        throw std::runtime_error(std::string(name) + " must be a port number");
    }
}

} // namespace

int main() {
    try {
        const restaurant::DbConfig database_config{
            environment_value("DB_HOST", "127.0.0.1"),
            environment_port("DB_PORT", 3306),
            environment_value("DB_USER", ""),
            environment_value("DB_PASSWORD", ""),
            environment_value("DB_NAME", "QuanLyDatBanNhaHang")
        };
        if (database_config.user.empty()) {
            throw std::runtime_error("Set DB_USER before starting the API");
        }

        restaurant::BookingService booking_service(database_config);
        restaurant::BookingController booking_controller(booking_service);
        httplib::Server server;

        const std::string allowed_origin =
            environment_value("CORS_ORIGIN", "http://127.0.0.1:5500");
        server.set_pre_routing_handler(
            [allowed_origin](const httplib::Request& request,
                             httplib::Response& response) {
                const std::string origin = request.get_header_value("Origin");
                if (!origin.empty() && origin == allowed_origin) {
                    response.set_header("Access-Control-Allow-Origin",
                                        allowed_origin);
                    response.set_header("Vary", "Origin");
                    response.set_header("Access-Control-Allow-Methods",
                                        "GET, POST, PUT, PATCH, DELETE, OPTIONS");
                    response.set_header("Access-Control-Allow-Headers",
                                        "Content-Type");
                }
                if (request.method == "OPTIONS") {
                    if (!origin.empty() && origin != allowed_origin) {
                        response.status = 403;
                    } else {
                        response.status = 204;
                    }
                    return httplib::Server::HandlerResponse::Handled;
                }
                return httplib::Server::HandlerResponse::Unhandled;
            });

        booking_controller.register_routes(server);

        const std::string host = environment_value("API_HOST", "127.0.0.1");
        const unsigned int port = environment_port("API_PORT", 8080);
        std::cout << "Restaurant booking API listening on "
                  << host << ':' << port << '\n';
        if (!server.listen(host.c_str(), static_cast<int>(port))) {
            std::cerr << "Unable to start HTTP server\n";
            return 1;
        }
        return 0;
    } catch (const std::exception& error) {
        std::cerr << "Backend startup failed: " << error.what() << '\n';
        return 1;
    }
}
