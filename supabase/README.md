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
- Tuyệt đối không lưu database password, Supabase secret/service_role key hay GitHub OAuth client secret trong GitHub hoặc frontend.

## Database migrations

Có tám migration SQL, chạy theo thứ tự tên:

1. `202612110001_initial_schema.sql` – bảng, quan hệ, RLS và điểm danh.
2. `202612110002_admin_only_excel_export.sql` – quyền xuất dữ liệu dành riêng cho ADMIN chủ sở hữu.
3. `202612110003_app_api_and_media.sql` – RPC, Storage riêng tư và Realtime.
4. `202612110004_admin_catalog_and_staff.sql` – quản lý lớp, ngành và nhân sự.
5. `202612110005_seed_unit_and_owner.sql` – tạo xứ đoàn Trình Xuyên với UUID cố định. (Cơ chế tự cấp ADMIN bằng email Google ở migration này đã được loại bỏ trong migration 7.)
6. `202612110006_username_password_class_managers.sql` – thêm username, bắt buộc duy nhất một ADMIN đang hoạt động; các quyền ADMIN khác bị hạ xuống PHỤ HUYNH và khóa, không bị xóa.
7. `202612110007_github_owner_auth.sql` – chuyển xác thực chủ sở hữu sang GitHub ID `337215555`, bỏ trigger cấp ADMIN theo Gmail và cung cấp RPC `claim_github_owner()`.
8. `202612110008_seed_five_official_branches.sql` – tạo sẵn năm Ngành: Chiên con, Ấu nhi, Thiếu nhi, Nghĩa sĩ và Hiệp sĩ theo Điều 19.

Migration thứ năm có tính lặp an toàn: tạo đơn vị nếu chưa tồn tại; nếu slug `trinh-xuyen` đã thuộc một UUID khác thì dừng với lỗi để tránh gắn nhầm dữ liệu. Trigger chỉ cấp vai trò ADMIN cho đúng email đã chỉ định.

## Chạy migrations qua GitHub Actions

GitHub Actions dùng **Supabase CLI** để đọc các file trong `supabase/migrations/` và chạy `supabase db push`. Supabase ghi lại lịch sử trong `supabase_migrations.schema_migrations`, xem trước được các migration đang chờ bằng `--dry-run`, và những migration đã áp dụng sẽ không bị chạy lại.

### Kết nối một lần

Thêm Repository Secret sau trong GitHub:

- Tên: `SUPABASE_DB_URL`.
- Giá trị: PostgreSQL connection string của đúng project Supabase, lấy từ nút **Connect** trong Supabase Dashboard. Chọn Direct hoặc Session Pooler và dùng chuỗi kết nối SSL do Supabase cung cấp.

Mở [GitHub Repository Secrets](https://github.com/pqtuan399-maker/diem-danh-tntt/settings/secrets/actions), chọn **New repository secret** và đặt tên chính xác `SUPABASE_DB_URL`. Không dán connection string hoặc database password vào chat, mã nguồn hay log.

### Lần triển khai đầu tiên

1. Chạy workflow **Audit Supabase database before migration** trước. Đây là bước chỉ đọc bảng/schema và số dòng, không sửa dữ liệu.
2. Kiểm tra kết quả audit để chắc chắn các bảng đích không xung đột với dữ liệu hiện có.
3. Khi đã xác nhận an toàn, mở Actions → **Deploy Supabase SQL migrations** → Run workflow và nhập chính xác `APPLY`.
4. GitHub sẽ chạy `supabase db push --dry-run` để xem trước, sau đó mới `supabase db push --yes` để áp dụng và ghi migration history.

Migration số 6 khóa quyền phụ trách lớp cũ đăng nhập bằng Gmail (không xóa bản ghi). Migration số 7 thu hồi mọi quyền ADMIN cũ theo email; chỉ GitHub ID `337215555` có thể tự nhận ADMIN qua `claim_github_owner()`.

### Các lần cập nhật sau

Khi đã thiết lập baseline thành công, mỗi khi có **file migration mới** được thêm vào `supabase/migrations/` và đẩy lên nhánh `main`, GitHub Actions sẽ tự chạy quy trình preview rồi apply. Supabase chỉ áp dụng các migration chưa có trong lịch sử.

Không sửa lại file migration đã chạy trên production. Mỗi thay đổi schema mới phải là file mới có timestamp mới. Không xóa lịch sử migration để ép chạy lại.

Workflow database dùng connection string lưu trong GitHub Secret; nó không cần đưa service_role key vào trình duyệt. Workflow triển khai Edge Function là riêng và cần thêm `SUPABASE_ACCESS_TOKEN` như hướng dẫn bên dưới.

## Tài khoản ADMIN và phụ trách lớp

- Chỉ GitHub `@pqtuan399-maker` với provider ID `337215555` được giữ quyền ADMIN.
- Người phụ trách lớp không cần tài khoản Gmail hoặc GitHub. ADMIN tự tạo tên đăng nhập, mật khẩu ban đầu và gán lớp trong trang Quản trị.
- Để Supabase Auth hỗ trợ đăng nhập mật khẩu, hệ thống tạo một email kỹ thuật nội bộ dạng `<username>@staff.dyhymhhfsgzwglhacqng.supabase.co`. Đây không phải hộp thư Gmail và không dùng để nhận thư; người phụ trách chỉ nhập username và mật khẩu trên màn hình Web App.
- Password được tạo bởi Auth Admin API ở Edge Function server-side; chỉ password hash do Supabase Auth quản lý, không ghi password thô vào PostgreSQL.
- Chỉ Edge Function `manage-class-manager` được phép tạo tài khoản hoặc đặt lại mật khẩu. Các quyền phụ trách lớp cũ đăng nhập bằng Gmail (nếu có) được migration 6 khóa lại, không xóa dữ liệu; ADMIN cần cấp lại bằng username/mật khẩu. Function xác minh JWT và quyền ADMIN đang hoạt động của đúng user_id tại server; quyền ADMIN được SQL giới hạn cho GitHub provider ID `337215555`. Browser không bao giờ nhận service_role key.
- ADMIN có thể khóa/khôi phục tài khoản hoặc đặt lại mật khẩu. Tài khoản bị thu hồi quyền không thể gọi dữ liệu của xứ đoàn do RLS và RPC kiểm tra quyền ở database.

Để triển khai Edge Function, cần thêm GitHub Repository Secret `SUPABASE_ACCESS_TOKEN` (Personal Access Token của Supabase) tại [GitHub Repository Secrets](https://github.com/pqtuan399-maker/diem-danh-tntt/settings/secrets/actions). Sau khi các migration được áp dụng, chạy **Actions → Deploy class manager authentication function**. Workflow dùng Supabase CLI để triển khai riêng function `manage-class-manager`; runtime của Supabase giữ service key, không phải GitHub hay trình duyệt.

Kiểm tra Email/Password provider của Supabase Auth đang bật (thông thường đã bật mặc định) để người phụ trách dùng password login. Không cần bật đăng ký công khai; tài khoản được tạo bởi Edge Function sau khi chủ sở hữu xác thực.

## GitHub OAuth

Chỉ tài khoản GitHub `@pqtuan399-maker` (provider ID `337215555`) được sử dụng GitHub OAuth và giữ quyền ADMIN. Tạo **GitHub OAuth App** tại `https://github.com/settings/developers` → OAuth Apps → New OAuth App:

- Homepage URL: `https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/`
- Authorization callback URL: `https://dyhymhhfsgzwglhacqng.supabase.co/auth/v1/callback`

Sau khi tạo, sao chép Client ID và Generate new client secret; nhập trực tiếp vào Supabase Dashboard → Authentication → Sign In / Providers → GitHub. Không lưu Client Secret trong repository hoặc `config.js`.

Thêm URL ứng dụng `https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/` vào Authentication → URL Configuration. Ứng dụng gọi `claim_github_owner()` sau khi đăng nhập GitHub; PostgreSQL xác minh `auth.identities.provider='github'` và `provider_id='337215555'` rồi mới cấp ADMIN. Không dựa vào email hoặc user_metadata để cấp quyền.

## Vai trò

- `ADMIN`: quản lý thành viên, cài đặt, điểm danh và hoàn tác theo chính sách SQL.
- `PHỤ TRÁCH LỚP`: xem và điểm danh trong lớp được phân công.
- `PHỤ HUYNH`: chỉ đọc dữ liệu được cấp.
- Chỉ GitHub ID `337215555` với quyền ADMIN đang hoạt động mới được xuất toàn bộ dữ liệu đơn vị thành XLSX. Các ADMIN khác không có quyền này.

Quyền xuất được xác thực trong RPC `public.export_unit_data(p_unit_id)`; không dựa riêng vào điều kiện hiển thị nút ở frontend.

## Các nhóm dữ liệu

- `units`: đơn vị/xứ đoàn.
- Giao diện cơ cấu hiển thị quy định Đội, Chi đoàn, Phân đoàn, Ngành và Ban Điều hành theo Nội quy; danh mục các Đội/Chi đoàn/Phân đoàn thực tế chưa được tự tạo từ dữ liệu giả.
- `classes`, `branches`: danh mục lớp quản lý và 5 Ngành TNTT.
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

`../supabase/tests/security_smoke.sql` được chạy trong GitHub Actions trên PostgreSQL 16 với các schema Auth/Storage giả lập. Đây là kiểm thử logic SQL; không phải bằng chứng rằng project Supabase thật, GitHub OAuth hoặc camera trên thiết bị thật đã được cấu hình.
