cmake_minimum_required(VERSION 3.20)
project(RestaurantBookingBackend LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

include(FetchContent)

FetchContent_Declare(
    cpp_httplib
    GIT_REPOSITORY https://github.com/yhirose/cpp-httplib.git
    GIT_TAG v0.18.3
    GIT_SHALLOW TRUE
)
FetchContent_Declare(
    nlohmann_json
    GIT_REPOSITORY https://github.com/nlohmann/json.git
    GIT_TAG v3.11.3
    GIT_SHALLOW TRUE
)
FetchContent_MakeAvailable(cpp_httplib nlohmann_json)

set(MYSQL_ROOT "" CACHE PATH "MySQL Server or Connector/C installation root")
find_path(MYSQL_INCLUDE_DIR
    NAMES mysql.h
    HINTS
        "${MYSQL_ROOT}/include"
        "$ENV{MYSQL_HOME}/include"
        "C:/Program Files/MySQL/MySQL Server 8.0/include"
)
find_library(MYSQL_CLIENT_LIBRARY
    NAMES libmysql mysqlclient
    HINTS
        "${MYSQL_ROOT}/lib"
        "$ENV{MYSQL_HOME}/lib"
        "C:/Program Files/MySQL/MySQL Server 8.0/lib"
)

if(NOT MYSQL_INCLUDE_DIR OR NOT MYSQL_CLIENT_LIBRARY)
    message(FATAL_ERROR
        "MySQL Connector/C was not found. Set MYSQL_ROOT to the MySQL installation directory.")
endif()

add_executable(restaurant_booking_api
    src/main.cpp
    src/db/mysql_connection.cpp
    src/services/booking_service.cpp
    src/controllers/booking_controller.cpp
)

target_include_directories(restaurant_booking_api PRIVATE
    include
    "${MYSQL_INCLUDE_DIR}"
)

target_link_libraries(restaurant_booking_api PRIVATE
    httplib::httplib
    nlohmann_json::nlohmann_json
    "${MYSQL_CLIENT_LIBRARY}"
)

if(WIN32)
    target_link_libraries(restaurant_booking_api PRIVATE ws2_32 bcrypt)
endif()

if(MSVC)
    target_compile_options(restaurant_booking_api PRIVATE /W4 /permissive-)
else()
    target_compile_options(restaurant_booking_api PRIVATE -Wall -Wextra -Wpedantic)
endif()
