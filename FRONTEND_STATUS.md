# Tình trạng Frontend V5 – Đối chiếu theo tiểu luận SAD

| Yêu cầu | V5 chạy localStorage | Cần Backend để nghiệm thu thật |
|---|---|---|
| FR01 | Tra cứu ngày/giờ/số khách/khu vực, kiểm tra thời gian và sức chứa; báo không có bàn đơn phù hợp | Lấy tình trạng từ DB, đồng bộ nhiều thiết bị |
| FR02 | Tạo phiếu, sinh mã phiếu/token QR, tránh trùng trong cùng browser | Transaction MySQL, sinh token/mã ở server, kiểm tra lại khi commit |
| FR03 | Tra cứu theo mã + SĐT, QR hiển thị cho phiếu đã xác nhận | Tra cứu qua server, kiểm soát dữ liệu khách |
| FR04 | Đổi thời gian/bàn, hủy khi phiếu CONFIRMED và còn >=60 phút | Server xác thực quyền sở hữu và BR01/BR02/BR04 trước ghi |
| FR05 | Sinh QR thực trong UI, nhập token/camera (tùy trình duyệt), từ chối sai/hết hạn/dùng lại ở local | Token và trạng thái cập nhật từ server; kiểm tra thiết bị cùng dữ liệu |
| FR06 | Nhân viên lọc, bố trí/ghép bàn cùng khu vực, xử lý NO_SHOW và COMPLETED demo | Đồng bộ/kiểm tra BR02, BR03, transaction |
| FR07 | Quản lý thêm/sửa/bảo trì bàn và khu vực trong dữ liệu local | DB, ràng buộc khóa ngoại, quyền ADMIN |
| FR08 | Trang login chung, điều hướng Staff/Admin, chặn giao diện theo role | Password hash, session, quyền server-side |
| NFR01/02 | Đã có giao diện đồng nhất, responsive CSS; người dùng đã báo đạt thử trước V5 | Test lại trên V5/thiết bị thật |
| NFR03/05 | **Chưa nghiệm thu** | Ràng buộc DB, transaction, bảo mật và QR server-side |
| NFR04 | **Chưa đo** | Đo tra cứu và QR dưới tải dữ liệu thử thực tế |
| NFR06 | Có xử lý lỗi đầu vào và phản hồi demo | Kiểm thử lỗi API, mạng, DB và đầu vào độc hại |

## Ghi chú khi bàn giao

Bản V5 dựa trên V4 đã được người dùng tự kiểm thử 11/11 tình huống trong **một trình duyệt**. Kết quả đó **không tự động chuyển thành Pass** của TC01–TC13 hay nghiệm thu tích hợp. V5 cần được kiểm thử hồi quy. Dữ liệu chỉ có trên trình duyệt đã tạo; không được dùng làm bằng chứng cho tính đồng bộ.
