# Bật thùng rác

1. Chạy toàn bộ `trash.sql` trong Supabase SQL Editor. Đây là bản cập nhật thêm bảng, trigger và hàm khôi phục; không xoá dữ liệu đang có.
2. Tải lại web và mở **Thùng rác**. Nếu chưa chạy SQL hoặc quyền bị chặn, web báo chưa sẵn sàng và không cho xoá.
3. Thử với một tài khoản thử do bạn tạo: xoá, tải lại, tìm UID trong thùng rác, khôi phục, tải lại và kiểm tra dữ liệu.

Mỗi lần DELETE được lưu nguyên bản vào bảng riêng trong cùng giao dịch SQL. Nếu lưu bản sao thất bại, DELETE cũng bị hoàn tác. Trigger cũng bảo vệ các tab web phiên bản cũ. Thành viên được xem thùng rác; editor/admin được khôi phục. Không có nút xoá vĩnh viễn hoặc tự dọn thùng rác. Không cho ghi đè nếu UID đã tồn tại. Thao tác khôi phục cập nhật lại thống kê ngày.

Không khôi phục được các bản ghi đã xoá trước khi cài tính năng nếu không có bản sao trước đó. Thùng rác giúp xử lý xoá nhầm, không thay thế sao lưu độc lập: định kỳ xuất CSV/Excel hoặc dump database vào nơi riêng, không commit dữ liệu tài khoản lên GitHub.

Kiểm tra tự động: `node --test trash.test.cjs trash-ui.test.cjs supabase-store.test.cjs account-actions.test.cjs`.
SQL cần kiểm tra trên project thực sau khi chạy migration; phiên thực hiện chưa có quyền quản trị Supabase.
