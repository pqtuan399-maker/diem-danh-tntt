# Web App điểm danh TNTT – Supabase / PostgreSQL

Đây là ứng dụng Web App mới, mã nguồn được duy trì trực tiếp trong repository này tại `app-v2/`. Trang GitHub Pages chính chuyển tới ứng dụng tại:

`https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/`

## Kiến trúc

- PostgreSQL trên Supabase là nguồn dữ liệu vận hành duy nhất.
- GitHub OAuth thông qua Supabase Auth; ADMIN được xác minh bằng GitHub provider ID `337215555`.
- Ứng dụng frontend tĩnh, chạy bằng JavaScript ES modules.
- RLS và các RPC trong PostgreSQL kiểm soát quyền đọc/ghi.
- Excel chỉ là tệp đầu ra. Không có chức năng nhập Excel/Word và không dùng bảng tính làm cơ sở dữ liệu.
- Không đưa service_role key, mật khẩu cơ sở dữ liệu hoặc OAuth client secret vào trình duyệt hay repository.

## Thiết lập lần đầu

1. Dùng Supabase project hiện có: `dyhymhhfsgzwglhacqng`; không tạo thêm project.
2. Tám file SQL trong `../supabase/migrations/` được lưu trên GitHub. Thêm Repository Secret `SUPABASE_DB_URL`, chạy audit chỉ đọc trước; sau khi xác nhận an toàn, chạy lần đầu workflow **Actions → Deploy Supabase SQL migrations** và nhập `APPLY`. Workflow dùng Supabase CLI, preview trước rồi áp dụng và ghi lịch sử migration. Các file SQL mới đẩy lên `main` về sau sẽ tự triển khai. Hướng dẫn ở `../supabase/README.md`.
3. Migration thứ năm tạo xứ đoàn Trình Xuyên với UUID cố định `f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541`; migration thứ sáu bổ sung username/password cho phụ trách lớp; migration thứ bảy chuyển quyền chủ sở hữu sang GitHub ID `337215555` và chỉ cấp ADMIN sau khi tài khoản GitHub đã đăng nhập; migration thứ tám tạo 5 Ngành theo Nội quy.
4. Chỉ GitHub `@pqtuan399-maker` (ID `337215555`) đăng nhập bằng GitHub OAuth để giữ quyền ADMIN. Tạo một **GitHub OAuth App** tại GitHub Developer Settings, sau đó nhập Client ID và Client Secret trong Supabase Dashboard → Authentication → Sign In / Providers → GitHub. Không lưu Client Secret trong GitHub repository hoặc `config.js`.
5. Người phụ trách lớp không cần Gmail. ADMIN tạo username, mật khẩu ban đầu và lớp được giao trong trang Quản trị. Tài khoản nội bộ được tạo bởi Edge Function `manage-class-manager`; password được Supabase Auth lưu dưới dạng hash.
6. Kiểm tra Email/Password provider trong Supabase Auth đang bật (thông thường đã bật mặc định). Không cần mở đăng ký công khai: tài khoản phụ trách lớp chỉ được tạo qua Edge Function sau khi ADMIN xác thực.
7. Thêm GitHub Repository Secret `SUPABASE_ACCESS_TOKEN`, rồi chạy workflow **Actions → Deploy class manager authentication function** để triển khai Edge Function lên project hiện có.
8. Thêm URL ứng dụng `https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/` vào Supabase Authentication → URL Configuration. Callback GitHub dùng đúng URL Supabase hiển thị trong phần GitHub provider.

`config.js` đã có Project URL, publishable key và Unit UUID. Không đưa service_role/secret key, database password hoặc OAuth client secret vào file này.

## Chức năng hiện có

- Đăng nhập GitHub qua Supabase Auth và xác định vai trò từ PostgreSQL.
- Dashboard theo dõi hiện diện và 5 Ngành TNTT.
- Trang Cơ cấu Xứ đoàn tham chiếu Điều 1–4, 13–16, 19–29 và 66 của Nội quy; thể hiện độ tuổi, khẩu hiệu, ba cấp thăng tiến, sĩ số Đội, hệ thống Đội – Chi đoàn – Phân đoàn – Ngành – Xứ đoàn và Ban Điều hành.
- Điểm danh bằng QR camera, ảnh QR hoặc nhập thủ công.
- Ngăn điểm danh trùng ở tầng cơ sở dữ liệu; ADMIN có thể hoàn tác và lưu nhật ký.
- Quản lý hồ sơ thành viên, ảnh hồ sơ, trạng thái hoạt động và mã QR.
- Quản lý lớp, ngành, phân quyền nhân sự và cấu hình đơn vị theo quyền được cấp.
- Báo cáo tháng, nhật ký điểm danh, in thẻ QR.
- Đồng bộ Realtime kết hợp cơ chế tải lại dự phòng.
- Xuất workbook XLSX nhiều trang tính chỉ dành cho GitHub ID `337215555` khi tài khoản đó đang có quyền ADMIN hoạt động trong đơn vị. Quyền này được kiểm tra ở SQL/RPC, không chỉ dựa vào việc ẩn nút giao diện.

## Kiểm thử

GitHub Actions kiểm tra cú pháp JavaScript và Edge Function, chạy cả tám migration trên PostgreSQL 16 kiểm thử và thực hiện smoke test quyền truy cập. Các kiểm thử này xác nhận logic SQL trong môi trường giả lập tương thích Supabase; chúng **không thay thế** kiểm thử trên project Supabase thực, OAuth Google, thiết bị camera và nhiều thiết bị.

## Trạng thái triển khai

Mã nguồn đã có trong repository. Các bước còn lại trước khi vận hành thực tế:
- Thêm GitHub Repository Secret `SUPABASE_DB_URL`, chạy audit chỉ đọc và xác nhận an toàn trước lần migration đầu tiên. Các migration mới sau đó được GitHub Actions tự triển khai khi đẩy lên `main`.
- Hoàn tất GitHub OAuth bằng Client ID/Secret của GitHub OAuth App; OAuth redirect cố định về GitHub Pages.
- Kiểm thử đăng nhập, phân quyền, camera, lưu ảnh, Realtime, báo cáo và xuất dữ liệu trên môi trường thật.
- Chuyển dữ liệu lịch sử từ hệ thống cũ, đối chiếu số lượng và mã QR.

Không tự động nhập dữ liệu lịch sử từ Google Sheets. Cần có bản sao lưu JSON hoặc hợp đồng dữ liệu rõ ràng từ backend cũ để thực hiện chuyển đổi và đối chiếu. Không dùng Excel làm nguồn nhập.

## Chạy thử cục bộ

Phục vụ thư mục này qua HTTP (không mở trực tiếp bằng `file://`). Cấu hình URL chuyển hướng của Supabase cho địa chỉ thử nghiệm trước khi đăng nhập GitHub.
