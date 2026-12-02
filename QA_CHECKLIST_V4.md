# Checklist chạy thử SORA SUSHI V4

Đây là bản frontend demo, dữ liệu chỉ lưu localStorage. Không dùng số điện thoại thật để thử nghiệm.

1. Mở `index.html` qua VS Code > Open with Live Server; nhấn Ctrl+F5 sau khi chuyển từ V3.
2. Trên trang chủ và khu vực quản lý kiểm tra menu, màu chữ banner và cỡ chữ trên Edge/Chrome.
3. Dùng `nhanvien / 123456` và `quanly / 123456` để kiểm tra hai giao diện riêng. Staff không truy cập được `pages/catalog.html`.
4. Đặt bàn cho ngày cách hiện tại ít nhất 2 giờ và không quá 30 ngày. Kiểm tra số người và bàn không đủ sức chứa.
5. Sau khi đặt thành công, bảo đảm có mã phiếu riêng và mã QR hình vuông. Có thể quét QR bằng camera điện thoại để đọc token ASCII; QR không chứa tên/số điện thoại.
6. Tra cứu phiếu: nhập sai SĐT thì phải không hiện dữ liệu; nhập đúng mã + SĐT mới hiện chi tiết và mã QR.
7. Đổi ngày/giờ/bàn của một phiếu CONFIRMED khi còn ít nhất 60 phút. Thời gian mới phải cách hiện tại 2 giờ – 30 ngày, bàn mới phải đủ sức chứa và không trùng lịch 120 phút.
8. BR04: khi phiếu cũ chỉ còn dưới 60 phút, trang tra cứu phải từ chối cả đổi và hủy, kèm hướng dẫn liên hệ nhà hàng.
9. QR demo: BR01 không cho đặt mới trong vòng 2 giờ, còn BR05 chỉ check-in trong ±15 phút; để thử ngay phải dùng dữ liệu thử do người kiểm thử đặt lịch gần hiện tại (ví dụ dữ liệu seed/DevTools), không dùng phiếu đặt thông thường. Staff nhập token QR (không phải mã phiếu) và xác nhận; lần thứ hai phải bị từ chối.
10. NO_SHOW: chỉ phiếu CONFIRMED quá giờ hẹn hơn 15 phút mới được đánh dấu Không đến. Hoàn tất yêu cầu phiếu CHECKED_IN.
11. Manager thêm/sửa khu vực hoặc bàn, bảo trì bàn rồi kiểm tra trang chọn bàn; bàn bảo trì không cho đặt.
12. Xem giao diện trên điện thoại (DevTools responsive 390 × 844), kiểm tra form/sơ đồ/menu/dashboard không bị tràn ngang.

**Lưu ý nghiệm thu:** Logic trong JS chỉ đủ cho demo một trình duyệt. Chống đặt trùng nhiều thiết bị, xác thực/role và QR server-side phải có Backend C++/MySQL, không thể xác nhận PASS NFR03/NFR05 khi chưa tích hợp. Kiểm thử trực quan/giữa thiết bị cần ghi bằng chứng thực tế cho mục 4.7.
