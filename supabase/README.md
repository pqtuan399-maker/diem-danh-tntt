# Supabase / PostgreSQL – TNTT Attendance

This folder contains the SQL database foundation for the TNTT attendance web app.

## Current status

- The production GitHub Pages app remains on its existing Google Apps Script + Google Sheets backend.
- The SQL migration is being developed on a separate feature branch.
- This migration does not connect the live app to Supabase and does not move or delete existing data.
- The frontend bundle in the current repository is compiled/minified. Backend and UI integration must be done against original source, not by editing the generated bundle blindly.

## Apply the first migration

1. Create a Supabase project.
2. Open the project's SQL Editor.
3. Run the SQL migration in the migrations folder in order.
4. Create the first unit row and retain its returned UUID:

       insert into public.units (slug, name)
       values ('trinh-xuyen', 'XỨ ĐOÀN GIOAN DONBOSCO GIÁO XỨ TRÌNH XUYÊN')
       returning id;

5. Sign in to the Supabase project once with the intended administrator's Google account.
6. In Supabase Dashboard > Authentication > Users, copy that user's UUID.
7. Add the first administrator permission using the unit UUID and Auth user UUID:

       insert into public.staff_permissions (unit_id, user_id, email, role)
       values ('<UNIT_UUID>', '<AUTH_USER_UUID>', '<ADMIN_EMAIL>', 'ADMIN');

8. Insert the approved class and branch names into public.classes and public.branches.
9. Add the initial configuration JSON to public.unit_settings after it has been reviewed and mapped.

Never put a Supabase service_role key in config.js, frontend JavaScript, GitHub Pages, or any public repository file. The browser may use only the Supabase project URL and publishable/anon key, with RLS enabled. Privileged operations belong in checked SQL functions or a trusted server environment.

## Tables

- units: one row per unit/organization.
- classes, branches: controlled lists scoped to a unit.
- members: member identity and profile; the existing text QR member ID is preserved.
- staff_permissions: per-unit user role and class scope.
- unit_settings: existing app configuration represented as JSONB until every setting has been mapped.
- attendance: current attendance state, with one record per member per day.
- attendance_logs: append-only mark/undo audit trail.

## RPCs included

- mark_attendance(p_unit_id, p_member_ids, p_day, p_method): validates the signed-in user's role and class scope, rejects invalid/inactive members, prevents duplicate marks, and writes attendance plus audit log in one database transaction.
- undo_attendance(p_unit_id, p_member_id, p_day): admin-only removal that records an audit event.

All browser-facing write policies remain closed by default. Add specific RPCs and tests before enabling member, staff, or settings edits from the Web App.


## Excel export rule

PostgreSQL remains the only database. Excel is output-only.

The only account allowed to export a complete workbook is pqtuan399@gmail.com, and only while that account has an active ADMIN permission for the selected unit. This is enforced by the database RPC public.export_unit_data(p_unit_id), not merely by hiding a button in the UI.

Run migrations in filename order. The second migration adds this owner-only export endpoint. The authorized Web App will turn its JSON response into a multi-sheet XLSX snapshot. No workbook is written back to the database.

Excel/Word import and template-generation tools are not part of the SQL-first product workflow.
