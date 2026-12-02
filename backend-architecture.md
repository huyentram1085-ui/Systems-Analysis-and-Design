# Backend Architecture

## Scope

The backend is a C++17 HTTP service for the restaurant table-booking system.
It implements table availability, creating and looking up reservations,
changing/cancelling reservations, QR check-in, and reservation status
transitions to `COMPLETED` and `NO_SHOW`.

## Layers

```text
HTTP request
    |
    v
Controllers (route, JSON validation, HTTP status/error mapping)
    |
    v
Services (booking rules, validation, transaction boundaries)
    |
    v
MySqlConnection (one MySQL C API connection per request operation,
                 prepared statements, transaction RAII)
    |
    v
MySQL: QuanLyDatBanNhaHang
```

### Directory map

| Path | Responsibility |
|---|---|
| `backend/src/main.cpp` | Environment configuration, CORS, HTTP server startup |
| `backend/include/controllers/` and `backend/src/controllers/` | HTTP routes and JSON handling |
| `backend/include/services/` and `backend/src/services/` | Booking business rules and SQL workflows |
| `backend/include/models/` | Request data structures and API errors |
| `backend/include/db/` and `backend/src/db/` | MySQL connection, prepared statements, transaction handling |
| `database/` | Schema, seed data, API SQL reference, and verification SQL |

Each operation owns a separate database connection. The connection is closed
when the request completes; no connection or transaction is shared between
HTTP worker threads.

The existing frontend pages are still a UI prototype using browser storage and
sample data. They are not wired to these endpoints yet; frontend integration
must replace the mock booking flow and map area/table IDs to the API fields.

## Configuration and launch

The service reads settings from environment variables; credentials are not
stored in source code:

| Variable | Default | Description |
|---|---|---|
| `DB_HOST` | `127.0.0.1` | MySQL host |
| `DB_PORT` | `3306` | MySQL port |
| `DB_USER` | required | MySQL account |
| `DB_PASSWORD` | empty | MySQL password |
| `DB_NAME` | `QuanLyDatBanNhaHang` | Database name |
| `API_HOST` | `127.0.0.1` | HTTP bind address |
| `API_PORT` | `8080` | HTTP port |
| `CORS_ORIGIN` | `http://127.0.0.1:5500` | Allowed development frontend origin |

Configure CMake with the MySQL Server/Connector-C installation root:

```powershell
cmake -S backend -B backend/build -G Ninja -DCMAKE_CXX_COMPILER="C:/msys64/ucrt64/bin/g++.exe" -DMYSQL_ROOT="C:/Program Files/MySQL/MySQL Server 8.0"
cmake --build backend/build --config Release
```

Set `DB_USER` and `DB_PASSWORD` in the terminal before starting the executable.
On Windows, add the MySQL `lib` and `bin` directories to `PATH` so the client
DLL and its dependencies can be found; MSYS2 builds also need
`C:\msys64\ucrt64\bin` on `PATH`.
Run `database/init_schema.sql` once on a new database, then
`database/seed_data.sql`. The MySQL server and API must use the same local
restaurant timezone because the schema stores local `DATETIME` values.

## Transaction invariants

- Search is advisory. Every create/change operation repeats the availability
  check inside a transaction.
- Lock selected `Ban` rows in ascending `MaBan` order using `FOR UPDATE`.
- Check all selected table IDs exist, are not under maintenance, belong to the
  requested area, have sufficient combined capacity, and have no overlapping
  `CONFIRMED`/`CHECKED_IN` reservation.
- Create or change the reservation and its `ChiTietDatBan` rows atomically.
- On conflict, validation failure, or SQL error, roll back the transaction.
- Cancellation changes the status to `CANCELLED`; it does not delete history.
- QR check-in locks the reservation and its tables, enforces the BR05
  15-minute window and `CONFIRMED` state, then changes the reservation to
  `CHECKED_IN`.
- `COMPLETED` is allowed only from `CHECKED_IN`; `NO_SHOW` is allowed only from
  `CONFIRMED` and more than 15 minutes after the scheduled start (BR03).
- The table status is recalculated from maintenance and active reservations.

## Scope boundaries

Staff authentication and admin table/area CRUD remain outside the implemented
backend scope. The QR check-in and status-transition routes are staff
operations, but currently have no authentication/authorization. Keep
`API_HOST` bound to `127.0.0.1`; do not expose the service to other machines
until staff authentication is implemented.
