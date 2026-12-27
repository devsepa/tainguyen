# Cập nhật Follow TikTok

Kho TikTok có cột **Follow**, thời điểm lấy dữ liệu thành công và nút refresh từng dòng.
**Refresh Follow** cập nhật các tài khoản đã chọn; nếu chưa chọn thì cập nhật toàn bộ danh sách đang lọc, kể cả các trang sau. Chạy tuần tự và lưu kết quả thành công lên Supabase. Các dòng lỗi giữ nguyên số và thời điểm cũ, kèm thông báo.

UID cần là username TikTok, ví dụ `sample.user` hoặc `@sample.user`. Không dùng URL hoặc ID người dùng dạng số thay cho username.

## Triển khai

```sh
supabase functions deploy tiktok-followers --project-ref uecdimszburryafqtszf --no-verify-jwt --use-api
```

Function tự kiểm tra JWT bằng Supabase Auth, chỉ nhận admin/editor, đọc tài khoản bằng JWT người gọi để áp dụng RLS. Không cần SQL mới, API key trả phí hay đăng nhập TikTok. Client gửi UID bản ghi, không gửi mật khẩu hoặc cookie TikTok. Không có tác vụ tự động chạy nền.

Nguồn là dữ liệu hồ sơ công khai tại `https://www.tiktok.com/@username`, trường `userInfo.statsV2.followerCount`. Đây là truy xuất trang công khai, không phải API TikTok chính thức. Chỉ nhận số nguyên đầy đủ, không chuyển các nhãn rút gọn hay số đã làm tròn thành số follower chính xác. Cache tối đa 30 giây, giữ nguyên thời điểm đo. Không cam kết truy xuất được mọi tài khoản: TikTok có thể giới hạn/chặn IP hoặc thay đổi cấu trúc trang. Khi không có dữ liệu chính xác, API trả lỗi; không ghi 0 để thay lỗi.

API chính thức cần tài khoản cấp quyền `user.info.stats` qua TikTok Login Kit; chưa cấu hình OAuth TikTok trong bản này. Tham khảo: https://developers.tiktok.com/docs/en/tiktok-api-v2-get-user-info

Các trường bổ sung trong JSONB của bản ghi: `followers`, `followersCheckedAt` (ISO), `followersSource`.

Kiểm tra local:

```sh
node --test tiktok-followers.test.cjs tiktok-followers-ui.test.cjs tiktok.test.cjs
```
