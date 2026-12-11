# Supabase / PostgreSQL – Web App điểm danh TNTT

PostgreSQL trên Supabase là nguồn dữ liệu vận hành duy nhất của ứng dụng. Excel chỉ được tạo thành tệp báo cáo/đầu ra; không nhập dữ liệu từ Excel hoặc Word và không dùng Google Sheets làm database cho phiên bản mới.

## Project hiện có

- Organization: `pqtuan399-maker's Org`.
- Supabase project ref: `dyhymhhfsgzwglhacqng`.
- Project URL: `https://dyhymhhfsgzwglhacqng.supabase.co`.
- GitHub repository: `pqtuan399-maker/diem-danh-tntt`.
- Không tạo project Supabase mới; triển khai vào project hiện có sau khi kiểm tra target và backup.

## Cấu hình ứng dụng đã lưu trên GitHub

- Project URL và publishable key nằm trong `app-v2/config.js`.
- Unit UUID được cố định trong migration bootstrap và cũng đã được điền vào `app-v2/config.js`:
  `f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541`.
- Tuyệt đối không lưu database password, Supabase secret/service_role key hay Google OAuth client secret trong GitHub hoặc frontend.

## Database migrations

Có năm migration SQL, chạy theo thứ tự tên:

1. `202612110001_initial_schema.sql` – bảng, quan hệ, RLS và điểm danh.
2. `202612110002_admin_only_excel_export.sql` – quyền xuất dữ liệu dành riêng cho ADMIN chủ sở hữu.
3. `202612110003_app_api_and_media.sql` – RPC, Storage riêng tư và Realtime.
4. `202612110004_admin_catalog_and_staff.sql` – quản lý lớp, ngành và nhân sự.
5. `202612110005_seed_unit_and_owner.sql` – tạo xứ đoàn Trình Xuyên với UUID cố định, cấp ADMIN tự động cho `pqtuan399@gmail.com` khi tài khoản Google xuất hiện trong Supabase Auth.

Migration thứ năm có tính lặp an toàn: tạo đơn vị nếu chưa tồn tại; nếu slug `trinh-xuyen` đã thuộc một UUID khác thì dừng với lỗi để tránh gắn nhầm dữ liệu. Trigger chỉ cấp vai trò ADMIN cho đúng email đã chỉ định.

## Chạy migrations qua GitHub Actions

Có workflow thủ công: **Actions → Apply Supabase PostgreSQL migrations → Run workflow**.

**Chạy audit chỉ đọc trước khi thay đổi production:** sau khi thêm secret, chạy workflow **Actions → Audit Supabase database before migration**. Workflow chỉ liệt kê schema, tên bảng và số dòng; không đọc nội dung thành viên, không ghi/xóa dữ liệu. Gửi lại kết quả để xác nhận project có bảng trùng tên hay dữ liệu sẵn có trước khi chạy migration.

Sau khi audit xác nhận an toàn, mới chạy workflow áp dụng SQL.

Trước lần chạy đầu, cần thêm một Repository Secret trong GitHub:

- Tên: `SUPABASE_DB_URL`.
- Giá trị: connection string PostgreSQL của đúng project Supabase, lấy từ nút **Connect** trong Supabase Dashboard. Nên dùng kết nối Direct hoặc Session Pooler, bật SSL theo chuỗi kết nối được Supabase cung cấp.
- Không dán connection string hoặc database password vào mã nguồn, issue, chat hay log. Mở [GitHub Repository Secrets](https://github.com/pqtuan399-maker/diem-danh-tntt/settings/secrets/actions), chọn **New repository secret** và đặt tên chính xác là `SUPABASE_DB_URL`.

Sau đó chạy workflow trên nhánh `main` và nhập chính xác `APPLY` để xác nhận. Workflow áp dụng các file theo thứ tự tên và báo UUID xứ đoàn sau khi hoàn tất. Workflow chỉ chạy khi người dùng chủ động kích hoạt; push mã nguồn không tự ý thay đổi database production.

Nếu chưa có Repository Secret `SUPABASE_DB_URL`, workflow sẽ dừng an toàn. Không thay thế secret này bằng publishable key.

## Google OAuth

Web App hiện sử dụng Google OAuth qua Supabase Auth. Việc bật provider cần OAuth Client ID và Client Secret được Google cấp trong Google Cloud Console. Client Secret chỉ nhập trong Supabase Dashboard → Authentication → Providers → Google; không đưa vào GitHub hoặc `config.js`.

Địa chỉ callback của Supabase được hiển thị trong phần Google provider. URL ứng dụng cần được thêm vào Authentication → URL Configuration:

`https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/`

Tài khoản chủ sở hữu được migration bootstrap tự cấp ADMIN khi đăng nhập Google lần đầu (hoặc được cấp nếu đã có trong `auth.users` lúc chạy migration).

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
- Không đưa service_role/secret key, database password hay OAuth client secret vào frontend hoặc repository.
- Frontend chỉ dùng Project URL và publishable/anon key.
- Không xóa hoặc sửa database cũ khi chưa hoàn tất backup và đối chiếu dữ liệu.
- Trước khi vận hành phải kiểm tra đăng nhập, quyền ADMIN/phụ trách lớp/phụ huynh, chống trùng, hoàn tác, tải ảnh, Realtime và xuất XLSX.

## Chuyển dữ liệu lịch sử

Chưa có migration tự động từ hệ thống Apps Script/Google Sheets cũ. Cần bản sao lưu JSON từ ứng dụng cũ hoặc mã nguồn/backend và mô tả dữ liệu đã xác minh. Giữ nguyên mã thành viên để QR cũ tiếp tục nhận diện. Sau khi nhập thử, cần đối chiếu tổng số thành viên, mã trùng, lớp, ngành và lịch sử điểm danh trước khi chuyển sang sử dụng.

## Kiểm thử

`../supabase/tests/security_smoke.sql` được chạy trong GitHub Actions trên PostgreSQL 16 với các schema Auth/Storage giả lập. Đây là kiểm thử logic SQL; không phải bằng chứng rằng project Supabase thật, OAuth Google hoặc camera trên thiết bị thật đã được cấu hình.
