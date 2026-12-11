# Web App điểm danh TNTT – Supabase / PostgreSQL

Đây là ứng dụng Web App mới, mã nguồn được duy trì trực tiếp trong repository này tại `app-v2/`. Trang GitHub Pages chính chuyển tới ứng dụng tại:

`https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/`

## Kiến trúc

- PostgreSQL trên Supabase là nguồn dữ liệu vận hành duy nhất.
- Google OAuth thông qua Supabase Auth.
- Ứng dụng frontend tĩnh, chạy bằng JavaScript ES modules.
- RLS và các RPC trong PostgreSQL kiểm soát quyền đọc/ghi.
- Excel chỉ là tệp đầu ra. Không có chức năng nhập Excel/Word và không dùng bảng tính làm cơ sở dữ liệu.
- Không đưa service_role key, mật khẩu cơ sở dữ liệu hoặc OAuth client secret vào trình duyệt hay repository.

## Thiết lập lần đầu

1. Dùng project Supabase hiện có; không tạo thêm project.
2. Mở SQL Editor và chạy lần lượt **cả năm** tệp trong `../supabase/migrations/`, theo thứ tự tên:
   - `202612110001_initial_schema.sql`
   - `202612110002_admin_only_excel_export.sql`
   - `202612110003_app_api_and_media.sql`
   - `202612110004_admin_catalog_and_staff.sql`\n   - `202612110005_seed_unit_and_owner.sql`
3. Trong Authentication > Providers, bật Google và cấu hình OAuth callback theo hướng dẫn của Supabase.
4. Thêm URL trang GitHub Pages của ứng dụng vào Authentication > URL Configuration. URL ứng dụng là `https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/`.
5. Tạo một dòng trong `public.units`, lưu lại UUID trả về.
6. Đăng nhập Supabase Auth một lần bằng tài khoản quản trị chính `pqtuan399@gmail.com`; lấy UUID người dùng trong Authentication > Users.
7. Thêm quyền ADMIN đầu tiên vào `public.staff_permissions` bằng UUID đơn vị, UUID người dùng và email `pqtuan399@gmail.com`. Hướng dẫn SQL nằm trong `../supabase/README.md`.
8. Mở `config.js` và điền Supabase Project URL, publishable/anon key và UUID đơn vị.

`config.js` chỉ chứa thông tin công khai dành cho trình duyệt. Tuyệt đối không dán service_role key vào đây.

## Chức năng hiện có

- Đăng nhập Google qua Supabase Auth và xác định vai trò từ PostgreSQL.
- Dashboard và bộ lọc ngày điểm danh.
- Điểm danh bằng QR camera, ảnh QR hoặc nhập thủ công.
- Ngăn điểm danh trùng ở tầng cơ sở dữ liệu; ADMIN có thể hoàn tác và lưu nhật ký.
- Quản lý hồ sơ thành viên, ảnh hồ sơ, trạng thái hoạt động và mã QR.
- Quản lý lớp, ngành, phân quyền nhân sự và cấu hình đơn vị theo quyền được cấp.
- Báo cáo tháng, nhật ký điểm danh, in thẻ QR.
- Đồng bộ Realtime kết hợp cơ chế tải lại dự phòng.
- Xuất workbook XLSX nhiều trang tính chỉ dành cho tài khoản `pqtuan399@gmail.com` khi tài khoản đó đang có quyền ADMIN hoạt động trong đơn vị. Quyền này được kiểm tra ở SQL/RPC, không chỉ dựa vào việc ẩn nút giao diện.

## Kiểm thử

GitHub Actions kiểm tra cú pháp JavaScript, chạy cả năm migration trên PostgreSQL 16 kiểm thử và thực hiện smoke test quyền truy cập. Các kiểm thử này xác nhận logic SQL trong môi trường giả lập tương thích Supabase; chúng **không thay thế** kiểm thử trên project Supabase thực, OAuth Google, thiết bị camera và nhiều thiết bị.

## Trạng thái triển khai

Mã nguồn đã có trong repository nhưng chưa thể vận hành thực tế cho đến khi:
- Tạo và cấu hình project Supabase.
- Chạy bốn migration trên database thật.
- Cấu hình Google OAuth và URL chuyển hướng.
- Điền cấu hình công khai trong `config.js`.
- Tạo đơn vị và cấp quyền ADMIN đầu tiên.
- Chuyển dữ liệu lịch sử từ hệ thống cũ, đối chiếu số lượng và mã QR.
- Kiểm thử đăng nhập, phân quyền, camera, lưu ảnh, Realtime, báo cáo và xuất dữ liệu trên môi trường thật.

Không tự động nhập dữ liệu lịch sử từ Google Sheets. Cần có bản sao lưu JSON hoặc hợp đồng dữ liệu rõ ràng từ backend cũ để thực hiện chuyển đổi và đối chiếu. Không dùng Excel làm nguồn nhập.

## Chạy thử cục bộ

Phục vụ thư mục này qua HTTP (không mở trực tiếp bằng `file://`). Cấu hình URL chuyển hướng của Supabase cho địa chỉ thử nghiệm trước khi đăng nhập Google.
