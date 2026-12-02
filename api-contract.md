# Backend API Contract

Base URL: `http://127.0.0.1:8080`

All request/response bodies use UTF-8 JSON. Date/time values are local
restaurant time, formatted `YYYY-MM-DDTHH:MM[:SS]`. A reservation lasts
120 minutes. Prepared SQL parameters are used for database values.

## `GET /health`

Checks the MySQL connection.

```json
{"status":"ok","database":"connected"}
```

## `GET /api/v1/tables/availability`

Query parameters:

| Name | Type | Required | Meaning |
|---|---|---:|---|
| `areaId` | integer | yes | `MaKhuVuc` |
| `guestCount` | integer | yes | Number of guests |
| `startsAt` | datetime | yes | Requested start time |
| `durationMinutes` | integer | no | Only `120` is currently supported |

Example:

```http
GET /api/v1/tables/availability?areaId=1&guestCount=4&startsAt=2026-12-01T18%3A00
```

Success `200`:

```json
{
  "startsAt":"2026-12-01 18:00:00",
  "endsAt":"2026-12-01 20:00:00",
  "tables":[
    {
      "tableId":3,
      "tableNumber":"T1-03",
      "capacity":4,
      "status":"AVAILABLE",
      "areaId":1,
      "areaName":"Tầng 1"
    }
  ]
}
```

The current HTML area selector uses labels, while the API expects `MaKhuVuc`.
Frontend integration must map the selected area to its ID.

## `POST /api/v1/reservations`

Creates a reservation. The API validates the selected tables, locks them in
ascending ID order, checks overlapping reservations, upserts the customer, and
inserts the reservation and detail rows in one transaction.

Request:

```json
{
  "areaId":1,
  "tableIds":[3],
  "startsAt":"2026-12-01T18:00",
  "guestCount":4,
  "customer":{
    "name":"Nguyen Van A",
    "phone":"0901234567",
    "email":"a@example.com"
  },
  "note":"Ghi chú cho bàn"
}
```

Success `201`:

```json
{
  "reservationId":3,
  "reservationCode":"RSV000003",
  "customerId":1,
  "startsAt":"2026-12-01 18:00:00",
  "endsAt":"2026-12-01 20:00:00",
  "guestCount":4,
  "status":"CONFIRMED",
  "tokenQR":"<random-token>",
  "tableIds":[3]
}
```

`reservationCode` formats the database `MaPhieuDat`; it is not a separate
column. The QR payload is a separate random token. Do not generate either value
in browser storage.

## `GET /api/v1/reservations/{reservationCode}?phone={phone}`

Looks up the reservation by code and customer phone. Example:

```http
GET /api/v1/reservations/RSV000003?phone=0901234567
```

Success `200` returns the customer, reservation fields, status, QR token, and
all assigned tables. A non-matching code/phone pair returns `404`.

## `PUT /api/v1/reservations/{reservationCode}?phone={phone}`

Changes a `CONFIRMED` reservation. The API revalidates the booking window,
locks the reservation and old/new table rows, excludes the current reservation
from the conflict check, and replaces the table details atomically.

Request:

```json
{
  "areaId":1,
  "tableIds":[4],
  "startsAt":"2026-12-01T19:00",
  "guestCount":4,
  "note":"Cập nhật ghi chú"
}
```

The customer must request the change at least 60 minutes before the current
start time.

## `DELETE /api/v1/reservations/{reservationCode}?phone={phone}`

Cancels a `CONFIRMED` reservation; the row remains for audit/history. The same
60-minute cutoff applies. Success `200`:

```json
{
  "reservationId":3,
  "reservationCode":"RSV000003",
  "status":"CANCELLED"
}
```

## `POST /api/v1/check-ins`

Validates a QR token and checks in the matching reservation. The token must
belong to a `CONFIRMED` reservation, and the request must arrive from 15 minutes
before through 15 minutes after its start time (inclusive).

Request:

```json
{"tokenQR":"<random-token>"}
```

Success `200` changes the reservation to `CHECKED_IN`, updates the assigned
tables to `OCCUPIED`, and returns their locations:

```json
{
  "reservationId":3,
  "reservationCode":"RSV000003",
  "startsAt":"2026-12-01 18:00:00",
  "endsAt":"2026-12-01 20:00:00",
  "status":"CHECKED_IN",
  "tables":[
    {
      "tableId":3,
      "tableNumber":"T1-03",
      "areaId":1,
      "areaName":"Tầng 1"
    }
  ]
}
```

A token that does not exist returns `404 QR_TOKEN_INVALID`. A token already
used, outside the BR05 window, or attached to a non-`CONFIRMED` reservation is
rejected with `409`.

## `PATCH /api/v1/reservations/{reservationCode}/status`

Staff status transitions supported by this endpoint:

```json
{"status":"COMPLETED"}
```

`COMPLETED` is allowed only from `CHECKED_IN`. To mark a guest as a no-show:

```json
{"status":"NO_SHOW"}
```

`NO_SHOW` is allowed only from `CONFIRMED` and strictly more than 15 minutes
after the scheduled start time (BR03). Both transitions preserve the
reservation history and recalculate affected table statuses in the same
transaction. `COMPLETED` frees an occupied table unless another active
reservation still requires it.

These are staff operations. Staff authentication is not yet implemented in
this backend; keep the API bound to localhost and do not expose it to a network
until an authentication/authorization layer is added.

## Errors

Errors use this shape:

```json
{
  "error":{
    "code":"BOOKING_CONFLICT",
    "message":"Một hoặc nhiều bàn vừa được đặt trong khung giờ này."
  }
}
```

| HTTP status | Typical codes |
|---:|---|
| `400` | `INVALID_REQUEST`, `INVALID_DATETIME`, `INVALID_RESERVATION_CODE`, `INVALID_QR_TOKEN`, `INVALID_RESERVATION_STATUS`, `MISSING_FIELD` |
| `404` | `RESERVATION_NOT_FOUND`, `QR_TOKEN_INVALID` |
| `409` | `BOOKING_CONFLICT`, `TABLE_UNAVAILABLE`, `CHANGE_WINDOW_CLOSED`, `INVALID_RESERVATION_STATUS`, `QR_TOKEN_ALREADY_USED`, `QR_NOT_YET_VALID`, `QR_EXPIRED`, `QR_WINDOW_CLOSED`, `NO_SHOW_NOT_ALLOWED`, `RESERVATION_STATE_CHANGED`, `TABLE_ASSIGNMENT_MISSING`, `TABLE_ASSIGNMENT_INVALID` |
| `422` | `TABLE_NOT_FOUND`, `TABLE_AREA_MISMATCH`, `INSUFFICIENT_CAPACITY`, `START_TIME_IN_PAST` |
| `500` | `INTERNAL_ERROR` |
