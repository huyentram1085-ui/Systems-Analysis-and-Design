# Checklist SORA SUSHI V5 – Kiểm thử hồi quy

**Trạng thái:** Kịch bản cần chạy, KHÔNG phải kết quả đã đạt trên trình duyệt của bạn.

1. Mở trang chủ, vào tìm bàn, nhập ngày hợp lệ (>=2 giờ, <=30 ngày), khách 4, chọn 104, hoàn tất phiếu, hiển thị QR.
2. Nhập số lượng âm/0/lẻ/51 và ngày giờ không phù hợp: phải bị từ chối.
3. Nhập 9–50 khách trong danh mục mặc định (bàn lớn nhất 8): chỉ hiển thị thông báo không có bàn đơn và hướng dẫn nhóm đông, không tạo phiếu mới. **Không tự gán nhiều bàn cho khách**.
4. Mở `pages/success.html` trực tiếp trong tab mới: không hiển thị dữ liệu phiếu cũ; dùng mã + SĐT để tra cứu.
5. Trang tra cứu: thử bấm Đổi/Hủy trước khi nhập mã + SĐT: phải từ chối. Tra cứu hợp lệ, đổi bàn 104 → 105; đóng/trở lại trang tra cứu phải nhập lại cặp mã + SĐT.
6. Đặt lần 2 trên cùng bàn, cùng thời điểm: không cho chọn; thử lệch 60 phút => vẫn trùng (120 phút); lệch 120 phút => có thể nếu còn hợp lệ theo BR01.
7. Nhân viên xem danh sách và bộ lọc. Tất cả ngày / trạng thái / khu vực đều chọn được; bảng có cột ngày hẹn.
8. Quản lý thêm/sửa/bảo trì bàn, kiểm tra bàn bảo trì không thể đặt mới. Tài khoản Nhân viên bị chặn khi mở `/pages/catalog.html`.
9. Kiểm tra responsive ở 390 × 844 và 1440 × 900, kiểm tra sidebar, bảng dài, menu, form, QR không tràn ngang toàn trang.
10. **BR05 hợp lệ và BR03 hợp lệ:** vì BR01 không cho tạo phiếu gần giờ đến bằng form, chỉ dùng dữ liệu QA local: mở DevTools (F12) → Sources → Snippets → tạo snippet mới và dán nội dung `qa/seed_v5.js` → Run. Nạp lại trang. Đăng nhập Nhân viên, QR Check-in: nhập token `QA-V5-TOKEN-VALID` (phiếu đến sau khoảng 5 phút), xác nhận thành công; thử lần 2 phải từ chối. Với phiếu `QA-V5-NOSHOW` (đã trễ ~20 phút), thử chuyển NO_SHOW trong Danh sách đặt bàn. Sau đó chạy snippet `qa/cleanup_v5.js` để dọn phiếu và bàn QA.
11. Quay về V4 nếu phát hiện hồi quy nghiêm trọng. V5 không nên ghép vào nhánh chính của nhóm trước khi kiểm tra trên Edge.

## Cách ghi lỗi

Ghi: mã/bước kiểm thử, ngày giờ thực hiện, URL, dữ liệu đầu vào (giả), kết quả mong đợi, kết quả thực tế, ảnh minh chứng, môi trường (Edge/Chrome, desktop/mobile), mức ảnh hưởng.

## Giới hạn

Demo localStorage không thể nghiệm thu chống trùng giữa 2 thiết bị, đăng nhập bảo mật, token QR server-side hoặc NFR03/NFR05. Khi có Backend Khoa, chạy lại TC01–TC13 trên dữ liệu MySQL thực tế.
