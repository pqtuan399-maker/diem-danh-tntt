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

1. Dùng Supabase project hiện có: `dyhymhhfsgzwglhacqng`. Không tạo thêm project.
2. Năm file trong `../supabase/migrations/` được lưu trên GitHub. Có thể chạy qua workflow thủ công **Actions → Apply Supabase PostgreSQL migrations** sau khi thêm GitHub Repository Secret `SUPABASE_DB_URL`. Hướng dẫn chi tiết ở `../supabase/README.md`.
3. Migration thứ năm tạo xứ đoàn Trình Xuyên với UUID cố định `f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541`, tự cấp quyền ADMIN cho `pqtuan399@gmail.com` khi tài khoản xuất hiện trong Supabase Auth. Không cần tự tạo hoặc sao chép Unit UUID.
4. Google OAuth vẫn cần OAuth Client ID và Client Secret do Google Cloud Console cấp. Chỉ nhập Client Secret trong Supabase Dashboard → Authentication → Providers → Google; tuyệt đối không đưa secret vào GitHub hoặc `config.js`.
5. Thêm URL ứng dụng `https://pqtuan399-maker.github.io/diem-danh-tntt/app-v2/` vào Supabase Authentication → URL Configuration và khai báo callback URL theo địa chỉ Supabase hiển thị trong cấu hình Google provider.

`config.js` đã chứa Project URL, publishable key và Unit UUID công khai. Tuyệt đối không đưa service_role/secret key, database password hoặc OAuth client secret vào file này.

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

Mã nguồn đã có trong repository. Các bước còn lại trước khi vận hành thực tế:
- Thêm GitHub Repository Secret `SUPABASE_DB_URL` rồi chủ động chạy workflow migration trên project Supabase hiện có.
- Hoàn tất Google OAuth và URL chuyển hướng bằng OAuth credentials do Google cấp.
- Kiểm thử đăng nhập, phân quyền, camera, lưu ảnh, Realtime, báo cáo và xuất dữ liệu trên môi trường thật.
- Chuyển dữ liệu lịch sử từ hệ thống cũ, đối chiếu số lượng và mã QR.
- Kiểm thử đăng nhập, phân quyền, camera, lưu ảnh, Realtime, báo cáo và xuất dữ liệu trên môi trường thật.

Không tự động nhập dữ liệu lịch sử từ Google Sheets. Cần có bản sao lưu JSON hoặc hợp đồng dữ liệu rõ ràng từ backend cũ để thực hiện chuyển đổi và đối chiếu. Không dùng Excel làm nguồn nhập.

## Chạy thử cục bộ

Phục vụ thư mục này qua HTTP (không mở trực tiếp bằng `file://`). Cấu hình URL chuyển hướng của Supabase cho địa chỉ thử nghiệm trước khi đăng nhập Google.
