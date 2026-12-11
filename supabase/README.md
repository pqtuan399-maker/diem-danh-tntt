# Supabase / PostgreSQL – Web App điểm danh TNTT

PostgreSQL trên Supabase là nguồn dữ liệu vận hành duy nhất của ứng dụng. Excel chỉ được tạo thành tệp báo cáo/đầu ra; không nhập dữ liệu từ Excel hoặc Word và không dùng Google Sheets làm database cho phiên bản mới.

## Trạng thái

- Mã nguồn frontend mới ở `../app-v2/`.
- Có bốn migration SQL và bộ kiểm thử quyền truy cập.
- Migration chưa được chạy trên project Supabase thực.
- Chưa có chuyển đổi dữ liệu lịch sử từ Google Apps Script/Google Sheets.
- Chưa cấu hình Google OAuth hoặc thực hiện kiểm thử chấp nhận trên thiết bị thật.

## Thiết lập database

1. Tạo project Supabase.
2. Vào SQL Editor.
3. Chạy **theo đúng thứ tự** tất cả tệp trong `migrations/`:
   - `202612110001_initial_schema.sql`
   - `202612110002_admin_only_excel_export.sql`
   - `202612110003_app_api_and_media.sql`
   - `202612110004_admin_catalog_and_staff.sql`
4. Tạo đơn vị và ghi lại UUID:

```sql
insert into public.units (slug, name)
values ('trinh-xuyen', 'XỨ ĐOÀN GIOAN DONBOSCO GIÁO XỨ TRÌNH XUYÊN')
returning id;
```

5. Đăng nhập ứng dụng/Supabase Auth một lần với Google bằng tài khoản `pqtuan399@gmail.com`. Trong Authentication > Users, sao chép UUID của tài khoản.
6. Cấp quyền ADMIN đầu tiên cho đúng tài khoản này:

```sql
insert into public.staff_permissions (unit_id, user_id, email, role)
values (
  '<UNIT_UUID>',
  '<AUTH_USER_UUID>',
  'pqtuan399@gmail.com',
  'ADMIN'
);
```

Thay hai giá trị UUID bằng giá trị thực do Supabase cấp. Không tự tạo UUID và không thay đổi email chủ sở hữu xuất Excel.

## Vai trò

- `ADMIN`: quản lý thành viên, cài đặt, điểm danh và hoàn tác theo chính sách SQL.
- `PHỤ TRÁCH LỚP`: xem và điểm danh trong lớp được phân công.
- `PHỤ HUYNH`: chỉ đọc dữ liệu được cấp.
- Chỉ `pqtuan399@gmail.com` với quyền ADMIN đang hoạt động mới được xuất toàn bộ dữ liệu đơn vị thành XLSX. Các ADMIN khác không có quyền này.

Quyền xuất được xác thực trong RPC `public.export_unit_data(p_unit_id)`; không dựa riêng vào điều kiện hiển thị nút ở frontend.

## Các nhóm dữ liệu

- `units`: đơn vị/xứ đoàn.
- `classes`, `branches`: danh mục lớp và ngành.
- `members`: thông tin thành viên; giữ nguyên mã văn bản hiện có để không phải đổi nhận diện QR.
- `staff_permissions`: người dùng, vai trò và phạm vi lớp.
- `unit_settings`: cấu hình của đơn vị.
- `attendance`: trạng thái điểm danh theo thành viên/ngày.
- `attendance_logs`: nhật ký ghi nhận và hoàn tác.

## Quy tắc an toàn

- Bật RLS và chỉ cấp quyền qua chính sách/RPC có kiểm tra vai trò.
- Không đưa service_role key, database password hay OAuth client secret vào frontend, GitHub Pages hoặc tệp công khai.
- Frontend chỉ dùng Project URL và publishable/anon key.
- Không xóa hoặc sửa database cũ khi chưa hoàn tất backup và đối chiếu dữ liệu.
- Trước khi vận hành phải kiểm tra đăng nhập, quyền ADMIN/phụ trách lớp/phụ huynh, chống trùng, hoàn tác, tải ảnh, Realtime và xuất XLSX.

## Chuyển dữ liệu lịch sử

Chưa có migration tự động từ hệ thống Apps Script/Google Sheets cũ. Cần bản sao lưu JSON từ ứng dụng cũ hoặc mã nguồn/backend và mô tả dữ liệu đã xác minh. Giữ nguyên mã thành viên để QR cũ tiếp tục nhận diện. Sau khi nhập thử, cần đối chiếu tổng số thành viên, mã trùng, lớp, ngành và lịch sử điểm danh trước khi chuyển sang sử dụng.

## Kiểm thử

`../supabase/tests/security_smoke.sql` được chạy trong GitHub Actions trên PostgreSQL 16 với các schema Auth/Storage giả lập. Đây là kiểm thử logic SQL; không phải bằng chứng rằng project Supabase thật hoặc luồng OAuth đã được cấu hình.
