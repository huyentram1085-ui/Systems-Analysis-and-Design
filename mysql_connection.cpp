#include "db/mysql_connection.hpp"

#include <algorithm>
#include <cstring>
#include <memory>
#include <sstream>
#include <stdexcept>
#include <utility>

namespace restaurant {
namespace {

class StatementHandle {
public:
    explicit StatementHandle(MYSQL* connection) : statement_(mysql_stmt_init(connection)) {
        if (statement_ == nullptr) {
            throw std::runtime_error("Unable to allocate MySQL statement");
        }
    }

    ~StatementHandle() {
        if (statement_ != nullptr) {
            mysql_stmt_close(statement_);
        }
    }

    MYSQL_STMT* get() const { return statement_; }

private:
    MYSQL_STMT* statement_;
};

std::string statement_error(MYSQL_STMT* statement) {
    return mysql_stmt_error(statement);
}

bool is_integer_type(enum_field_types type) {
    switch (type) {
    case MYSQL_TYPE_TINY:
    case MYSQL_TYPE_SHORT:
    case MYSQL_TYPE_LONG:
    case MYSQL_TYPE_LONGLONG:
    case MYSQL_TYPE_INT24:
    case MYSQL_TYPE_YEAR:
        return true;
    default:
        return false;
    }
}

bool is_floating_type(enum_field_types type) {
    return type == MYSQL_TYPE_FLOAT ||
           type == MYSQL_TYPE_DOUBLE ||
           type == MYSQL_TYPE_DECIMAL ||
           type == MYSQL_TYPE_NEWDECIMAL;
}

} // namespace

MySqlConnection::MySqlConnection(const DbConfig& config)
    : connection_(mysql_init(nullptr)) {
    if (connection_ == nullptr) {
        throw std::runtime_error("Unable to initialize MySQL client");
    }

    unsigned int timeout_seconds = 5;
    mysql_options(connection_, MYSQL_OPT_CONNECT_TIMEOUT, &timeout_seconds);

    if (mysql_real_connect(connection_,
                           config.host.c_str(),
                           config.user.c_str(),
                           config.password.c_str(),
                           config.database.c_str(),
                           config.port,
                           nullptr,
                           0) == nullptr) {
        const std::string error = mysql_error(connection_);
        mysql_close(connection_);
        connection_ = nullptr;
        throw std::runtime_error("MySQL connection failed: " + error);
    }

    if (mysql_set_character_set(connection_, "utf8mb4") != 0) {
        const std::string error = mysql_error(connection_);
        mysql_close(connection_);
        connection_ = nullptr;
        throw std::runtime_error("Unable to set MySQL character set: " + error);
    }
}

MySqlConnection::~MySqlConnection() {
    if (connection_ != nullptr) {
        mysql_close(connection_);
    }
}

nlohmann::json MySqlConnection::convert_result_value(
    enum_field_types type, const char* data, unsigned long length, bool is_null) {
    if (is_null) {
        return nullptr;
    }

    const std::string value(data, length);
    if (is_integer_type(type)) {
        try {
            return std::stoll(value);
        } catch (const std::exception&) {
            return value;
        }
    }
    if (is_floating_type(type)) {
        try {
            return std::stod(value);
        } catch (const std::exception&) {
            return value;
        }
    }
    return value;
}

std::vector<DbRow> MySqlConnection::query(
    const std::string& sql, const std::vector<DbParam>& parameters) {
    StatementHandle statement(connection_);
    if (mysql_stmt_prepare(statement.get(), sql.c_str(),
                           static_cast<unsigned long>(sql.size())) != 0) {
        throw std::runtime_error("MySQL prepare failed: " +
                                 statement_error(statement.get()));
    }

    const bool update_max_length = true;
    if (mysql_stmt_attr_set(statement.get(), STMT_ATTR_UPDATE_MAX_LENGTH,
                            &update_max_length) != 0) {
        throw std::runtime_error("Unable to configure MySQL result metadata: " +
                                 statement_error(statement.get()));
    }

    if (mysql_stmt_param_count(statement.get()) != parameters.size()) {
        throw std::runtime_error("Prepared statement parameter count mismatch");
    }

    std::vector<MYSQL_BIND> parameter_bindings(parameters.size());
    std::vector<unsigned long> parameter_lengths(parameters.size());
    for (std::size_t index = 0; index < parameters.size(); ++index) {
        MYSQL_BIND& binding = parameter_bindings[index];
        std::memset(&binding, 0, sizeof(binding));
        if (std::holds_alternative<std::int64_t>(parameters[index])) {
            binding.buffer_type = MYSQL_TYPE_LONGLONG;
            binding.buffer = const_cast<std::int64_t*>(
                &std::get<std::int64_t>(parameters[index]));
        } else {
            const std::string& value = std::get<std::string>(parameters[index]);
            parameter_lengths[index] = static_cast<unsigned long>(value.size());
            binding.buffer_type = MYSQL_TYPE_STRING;
            binding.buffer = const_cast<char*>(value.data());
            binding.buffer_length = parameter_lengths[index];
            binding.length = &parameter_lengths[index];
        }
    }

    if (!parameter_bindings.empty() &&
        mysql_stmt_bind_param(statement.get(), parameter_bindings.data()) != 0) {
        throw std::runtime_error("MySQL parameter binding failed: " +
                                 statement_error(statement.get()));
    }
    if (mysql_stmt_execute(statement.get()) != 0) {
        throw std::runtime_error("MySQL query failed: " +
                                 statement_error(statement.get()));
    }

    MYSQL_RES* metadata = mysql_stmt_result_metadata(statement.get());
    if (metadata == nullptr) {
        if (mysql_stmt_field_count(statement.get()) == 0) {
            return {};
        }
        throw std::runtime_error("Unable to read MySQL result metadata");
    }

    if (mysql_stmt_store_result(statement.get()) != 0) {
        mysql_free_result(metadata);
        throw std::runtime_error("Unable to buffer MySQL results: " +
                                 statement_error(statement.get()));
    }

    const unsigned int column_count = mysql_num_fields(metadata);
    MYSQL_FIELD* fields = mysql_fetch_fields(metadata);
    std::vector<std::vector<char>> buffers(column_count);
    std::vector<unsigned long> result_lengths(column_count);
    std::unique_ptr<bool[]> null_flags(new bool[column_count]{});
    std::vector<MYSQL_BIND> result_bindings(column_count);

    for (unsigned int index = 0; index < column_count; ++index) {
        const std::size_t capacity =
            static_cast<std::size_t>(std::max<unsigned long>(fields[index].max_length, 1)) + 1;
        buffers[index].resize(capacity);
        MYSQL_BIND& binding = result_bindings[index];
        std::memset(&binding, 0, sizeof(binding));
        binding.buffer_type = MYSQL_TYPE_STRING;
        binding.buffer = buffers[index].data();
        binding.buffer_length = static_cast<unsigned long>(capacity - 1);
        binding.length = &result_lengths[index];
        binding.is_null = &null_flags[index];
    }

    if (column_count != 0 &&
        mysql_stmt_bind_result(statement.get(), result_bindings.data()) != 0) {
        mysql_free_result(metadata);
        throw std::runtime_error("MySQL result binding failed: " +
                                 statement_error(statement.get()));
    }

    std::vector<DbRow> rows;
    int fetch_status = 0;
    while ((fetch_status = mysql_stmt_fetch(statement.get())) == 0) {
        DbRow row;
        for (unsigned int index = 0; index < column_count; ++index) {
            const std::string key(fields[index].name);
            row[key] = convert_result_value(fields[index].type,
                                             buffers[index].data(),
                                             result_lengths[index],
                                             null_flags[index]);
        }
        rows.push_back(std::move(row));
    }

    mysql_free_result(metadata);
    if (fetch_status != MYSQL_NO_DATA) {
        throw std::runtime_error("MySQL result fetch failed: " +
                                 statement_error(statement.get()));
    }
    return rows;
}

ExecuteResult MySqlConnection::execute(
    const std::string& sql, const std::vector<DbParam>& parameters) {
    StatementHandle statement(connection_);
    if (mysql_stmt_prepare(statement.get(), sql.c_str(),
                           static_cast<unsigned long>(sql.size())) != 0) {
        throw std::runtime_error("MySQL prepare failed: " +
                                 statement_error(statement.get()));
    }

    if (mysql_stmt_param_count(statement.get()) != parameters.size()) {
        throw std::runtime_error("Prepared statement parameter count mismatch");
    }

    std::vector<MYSQL_BIND> bindings(parameters.size());
    std::vector<unsigned long> string_lengths(parameters.size());
    for (std::size_t index = 0; index < parameters.size(); ++index) {
        MYSQL_BIND& binding = bindings[index];
        std::memset(&binding, 0, sizeof(binding));
        if (std::holds_alternative<std::int64_t>(parameters[index])) {
            binding.buffer_type = MYSQL_TYPE_LONGLONG;
            binding.buffer = const_cast<std::int64_t*>(
                &std::get<std::int64_t>(parameters[index]));
        } else {
            const std::string& value = std::get<std::string>(parameters[index]);
            string_lengths[index] = static_cast<unsigned long>(value.size());
            binding.buffer_type = MYSQL_TYPE_STRING;
            binding.buffer = const_cast<char*>(value.data());
            binding.buffer_length = string_lengths[index];
            binding.length = &string_lengths[index];
        }
    }

    if (!bindings.empty() &&
        mysql_stmt_bind_param(statement.get(), bindings.data()) != 0) {
        throw std::runtime_error("MySQL parameter binding failed: " +
                                 statement_error(statement.get()));
    }
    if (mysql_stmt_execute(statement.get()) != 0) {
        throw std::runtime_error("MySQL statement failed: " +
                                 statement_error(statement.get()));
    }

    return {mysql_stmt_affected_rows(statement.get()),
            mysql_stmt_insert_id(statement.get())};
}

void MySqlConnection::begin() {
    if (mysql_real_query(connection_, "START TRANSACTION", 17) != 0) {
        throw std::runtime_error("Unable to start transaction: " +
                                 std::string(mysql_error(connection_)));
    }
}

void MySqlConnection::commit() {
    if (mysql_commit(connection_) != 0) {
        throw std::runtime_error("Unable to commit transaction: " +
                                 std::string(mysql_error(connection_)));
    }
}

void MySqlConnection::rollback() noexcept {
    if (connection_ != nullptr) {
        mysql_rollback(connection_);
    }
}

Transaction::Transaction(MySqlConnection& connection)
    : connection_(connection), committed_(false) {
    connection_.begin();
}

Transaction::~Transaction() {
    if (!committed_) {
        connection_.rollback();
    }
}

void Transaction::commit() {
    connection_.commit();
    committed_ = true;
}

} // namespace restaurant
