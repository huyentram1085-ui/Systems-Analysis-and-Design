#pragma once

#include "services/booking_service.hpp"

#include <httplib.h>

namespace restaurant {

class BookingController {
public:
    explicit BookingController(BookingService& service);
    void register_routes(httplib::Server& server);

private:
    BookingService& service_;
};

} // namespace restaurant
