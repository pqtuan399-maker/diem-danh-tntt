# TNTT Attendance Web App – Supabase version

This is the maintained, source-first replacement frontend. It is kept separate from the deployed legacy app until database setup, migration and acceptance tests are complete.

## Configure the Supabase browser connection

1. Create a Supabase project.
2. Run SQL migrations in lexicographic order:
   - 202612110001_initial_schema.sql
   - 202612110002_admin_only_excel_export.sql
   - 202612110003_app_api_and_media.sql
3. In Authentication > Providers, enable Google OAuth and configure the authorised redirect URL shown by your Supabase project.
4. Add the site URL and the exact GitHub Pages app URL to Authentication > URL Configuration.
5. Copy config.js.template to config.js (or edit config.js) and fill:
   - url: Supabase Project URL
   - anonKey: Supabase publishable/anon key
   - unitId: unit UUID created in SQL
6. Do not use a service_role key in the browser.

## Bootstrap

Create the first unit row, sign in once with the designated owner Google account, then insert that Auth user into staff_permissions with role ADMIN as described in ../supabase/README.md.

## Development

This version is a static ES module app. It loads Supabase JS v2, SheetJS (XLSX output only), and jsQR from version-pinned ESM CDN packages.

To preview locally, serve this folder over HTTP (not file://), then open its index.html. Supabase redirect URLs must include the local preview URL during testing.

## Current feature coverage

- Google OAuth via Supabase Auth.
- Unit-scoped role resolution from PostgreSQL.
- Class-scoped member reads through RLS.
- Dashboard counts.
- Manual and camera QR attendance.
- QR image decode.
- Member list and ADMIN create/edit/deactivate.
- Monthly summary and attendance audit view.
- Owner-only XLSX export via database RPC.
- Responsive desktop/mobile layout.

## Important limitations of this first source implementation

The app requires a configured Supabase project and the three SQL migrations. It does not migrate legacy Google Sheets data automatically. The original Apps Script backend source and original React source were not in the repository snapshot, so historical data migration, visual parity, QR print-card parity, complete staff-management UI, private photo upload UI, and full end-to-end acceptance testing still need to be completed before production cutover.


## Updated development scope

The current v2 source includes:
- Google sign-in through Supabase Auth.
- PostgreSQL-backed role loading and RLS-scoped data reads.
- Attendance by QR camera, QR image and manual action.
- Duplicate-safe attendance RPC and admin undo with audit.
- Member create/edit/deactivate.
- Class and branch catalogs (designated owner ADMIN only).
- Staff permission assignment and revocation (designated owner ADMIN only).
- Monthly report and attendance log.
- QR card printing.
- XLSX export generated from the database and restricted to pqtuan399@gmail.com with active ADMIN permission.

Still not production-ready:
- No Supabase project has been connected to this repository yet.
- No migration has been run against a live database.
- No production data has been imported or reconciled.
- Private member-photo/logo upload and full backup/recovery UI remain to be implemented.
- The app is not deployed as the production root app; it is isolated under app-v2 to protect the current deployment.
- All four SQL migrations and role flows still require live Supabase integration tests before cutover.


## Automated validation

GitHub Actions runs:
- Node.js syntax check for the browser application.
- PostgreSQL 16 migration smoke test for all four SQL migrations using minimal Supabase Auth/Storage test schemas.
- SQL authorization smoke tests for owner export, duplicate attendance prevention, class-scoped manager access, successful in-class manager marking, and read-only parent access.

The latest recorded run on this branch passed all steps. This is a PostgreSQL compatibility/security smoke test, not a live Supabase project acceptance test.
