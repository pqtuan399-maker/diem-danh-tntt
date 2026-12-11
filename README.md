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
| Kiểm thử cú pháp và 8 migration trên PostgreSQL thử nghiệm | Đạt |
| Kết nối database Supabase production | Đã kết nối và xác minh |
| Áp dụng 8 migration vào Supabase production | Hoàn thành |
| GitHub OAuth cho ADMIN | Chưa nhập Client ID/Secret GitHub |
| Edge Function tạo tài khoản phụ trách lớp | ACTIVE · phiên bản 2 |

**Lưu ý quan trọng:** Backend Supabase production đã có 8 bảng nghiệp vụ, RLS, 8 migration và Edge Function quản lý tài khoản. Chưa có dữ liệu thành viên/lớp được nhập và chưa thể kiểm thử đăng nhập đầu-cuối cho đến khi tạo GitHub OAuth App và nhập Client ID/Secret vào Supabase.

## Quyền và tài khoản dự kiến

- ADMIN duy nhất: GitHub `@pqtuan399-maker` (GitHub ID `337215555`), đăng nhập GitHub OAuth.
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
- `supabase/migrations/`: 8 bản migration SQL, gồm 5 Ngành chính thức theo Nội quy.
- `supabase/functions/manage-class-manager/`: chức năng tạo/quản lý tài khoản phụ trách lớp.

## Kiểm thử production

Chỉ đánh dấu ứng dụng sẵn sàng vận hành sau khi hoàn tất kết nối Supabase, áp dụng migration có kiểm tra an toàn, cấu hình GitHub OAuth, triển khai Edge Function và kiểm thử đăng nhập/phân quyền/điểm danh trên project thật.
