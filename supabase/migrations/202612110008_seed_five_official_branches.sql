-- Seed the five official age-based branches named in the TNTT Viet Nam bylaw.
-- Sort order follows Article 19: Chien con, Au nhi, Thieu nhi, Nghia si, Hiep si.
-- No local classes, teams, chi-doan or phan-doan are fabricated here.

insert into public.branches (unit_id, name, sort_order)
values
  ('f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid, 'CHIÊN CON', 1),
  ('f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid, 'ẤU NHI', 2),
  ('f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid, 'THIẾU NHI', 3),
  ('f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid, 'NGHĨA SĨ', 4),
  ('f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541'::uuid, 'HIỆP SĨ', 5)
on conflict (unit_id, name) do nothing;
