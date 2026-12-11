# ĐIỂM DANH THIẾU NHI THÁNH THỂ – TRÌNH XUYÊN

## MỞ ỨNG DỤNG KIỂM THỬ

**[🚀 NHẤN VÀO ĐÂY ĐỂ MỞ WEB APP ĐIỂM DANH](https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/)**

Đây là lối mở ứng dụng chính thức. Giao diện Web App đã được xuất bản trên GitHub Pages. Có thể dùng repository này làm địa chỉ duy nhất để quay lại dự án; mở trang này rồi nhấn nút ở trên để vào ứng dụng.

## Trạng thái triển khai hiện tại

| Hạng mục | Trạng thái |
|---|---|
| Mã nguồn Web App v2 | Đã đưa lên repository |
| GitHub Pages | Đã triển khai thành công |
| Cấu hình URL và publishable key Supabase ở frontend | Đã điền |
| Kiểm thử cú pháp và 6 migration trên PostgreSQL thử nghiệm | Đạt |
| Kiểm tra kết nối database Supabase production | Chưa thực hiện được |
| Áp dụng 6 migration vào Supabase production | Chưa chạy |
| Google OAuth cho ADMIN | Chưa xác minh/cấu hình hoàn tất |
| Edge Function tạo tài khoản phụ trách lớp | Chưa triển khai |

**Lưu ý quan trọng:** Giao diện đã được xuất bản, nhưng backend production chưa hoàn tất. Vì vậy chưa thể xác nhận đăng nhập ADMIN hoặc thao tác ghi/đọc dữ liệu thật. Workflow audit gần nhất đã dừng an toàn vì GitHub chưa nhận được Repository Secret `SUPABASE_DB_URL`; chưa có migration production nào được chạy trong lần triển khai này.

## Quyền và tài khoản dự kiến

- ADMIN duy nhất: `pqtuan399@gmail.com`, đăng nhập Google OAuth.
- Phụ trách lớp: mỗi người có tên đăng nhập và mật khẩu riêng, không cần Gmail cá nhân.
- ADMIN có thể tạo tài khoản phụ trách lớp, gán lớp, đặt lại mật khẩu và khóa/mở tài khoản.
- Dữ liệu vận hành lưu trong PostgreSQL/Supabase. Excel chỉ là tệp xuất báo cáo, không phải cơ sở dữ liệu.

## Công nghệ

- Frontend: HTML, CSS, JavaScript ES modules.
- Backend: Supabase Auth, PostgreSQL, Row Level Security, RPC, Storage và Realtime.
- Mã QR: quét bằng camera, đọc ảnh QR hoặc nhập mã thủ công.
- GitHub Actions: kiểm tra mã nguồn, migration và triển khai.

## Tài liệu kỹ thuật

- `app-v2/README.md`: chức năng frontend và cấu hình ứng dụng.
- `supabase/README.md`: database, quyền truy cập, OAuth và Edge Function.
- `supabase/migrations/`: 6 bản migration SQL.
- `supabase/functions/manage-class-manager/`: chức năng tạo/quản lý tài khoản phụ trách lớp.

## Kiểm thử production

Chỉ đánh dấu ứng dụng sẵn sàng vận hành sau khi hoàn tất kết nối Supabase, áp dụng migration có kiểm tra an toàn, cấu hình Google OAuth, triển khai Edge Function và kiểm thử đăng nhập/phân quyền/điểm danh trên project thật.
