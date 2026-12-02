#pragma once

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <winsock2.h>
#endif

#include <mysql.h>

#include <cstdint>
#include <string>
#include <unordered_map>
#include <variant>
#include <vector>

#include <nlohmann/json.hpp>

namespace restaurant {

using DbParam = std::variant<std::int64_t, std::string>;
using DbRow = std::unordered_map<std::string, nlohmann::json>;

struct DbConfig {
    std::string host;
    unsigned int port;
    std::string user;
    std::string password;
    std::string database;
};

struct ExecuteResult {
    std::uint64_t affected_rows;
    std::uint64_t insert_id;
};

class MySqlConnection {
public:
    explicit MySqlConnection(const DbConfig& config);
    ~MySqlConnection();

    MySqlConnection(const MySqlConnection&) = delete;
    MySqlConnection& operator=(const MySqlConnection&) = delete;

    std::vector<DbRow> query(const std::string& sql,
                             const std::vector<DbParam>& parameters = {});
    ExecuteResult execute(const std::string& sql,
                          const std::vector<DbParam>& parameters = {});
    void begin();
    void commit();
    void rollback() noexcept;

private:
    MYSQL* connection_;

    static nlohmann::json convert_result_value(enum_field_types type,
                                                const char* data,
                                                unsigned long length,
                                                bool is_null);
};

class Transaction {
public:
    explicit Transaction(MySqlConnection& connection);
    ~Transaction();

    Transaction(const Transaction&) = delete;
    Transaction& operator=(const Transaction&) = delete;

    void commit();

private:
    MySqlConnection& connection_;
    bool committed_;
};

} // namespace restaurant
