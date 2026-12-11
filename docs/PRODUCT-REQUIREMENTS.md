# Product requirements – TNTT Attendance Web App

## Product outcome

Deliver a complete, production-usable, mobile-friendly Web App for attendance management of the Gioan Don Bosco TNTT unit. The deliverable is the working Web App and its secured PostgreSQL backend, not merely a SQL schema.

## Non-negotiable architecture

- Supabase PostgreSQL is the only system of record.
- The Web App reads and writes operational data directly through authenticated Supabase APIs and narrowly-scoped SQL RPCs.
- Google Sheets and Excel are not runtime databases, synchronization targets, or import sources.
- GitHub stores source code, migrations, documentation, and deployment workflows.
- Supabase Auth handles sign-in; RLS and database authorization enforce access.
- The browser may contain only the Supabase project URL and publishable/anon key. Never commit a service-role key or other server secret.
- The existing production app remains untouched until the replacement passes acceptance testing and a controlled cutover is explicitly ready.

## User roles and permissions

### Owner ADMIN
- The only account allowed to export a complete XLSX data workbook is the GitHub account @pqtuan399-maker (GitHub provider ID 337215555).
- Export permission requires the verified GitHub provider identity (provider_id 337215555) and an active ADMIN permission for the selected unit.
- This restriction is enforced in PostgreSQL, not only by hiding the frontend button.
- The owner can manage members, classes, branches, staff permissions, unit configuration, attendance corrections, and reports.

### Class manager
- Can access only members in the class assigned to their account.
- Can perform only the attendance and member operations explicitly granted by the final permission matrix.
- Cannot export the full database or access other classes' records.

### Parent / read-only user
- Can view only the data explicitly allowed by the product permission matrix.
- Cannot change data, mark or undo attendance, manage users, or export data.

## Functional scope

1. Google sign-in and durable session handling.
2. Unit, class and branch setup.
3. Member creation, editing, activation/deactivation, and QR identity preservation.
4. QR attendance using the device camera and supported QR-image workflow.
5. Manual attendance where enabled by unit settings.
6. Duplicate prevention for one member per unit per attendance day.
7. Attendance corrections with an auditable history.
8. Monthly reports and attendance logs with role-appropriate scope.
9. Member photos and unit logo stored in Supabase Storage with protected access.
10. QR card generation and print workflows.
11. Unit configuration and role/permission management.
12. Realtime or promptly refreshed data across signed-in devices.
13. Admin-controlled data backup and recovery strategy.
14. Owner-only XLSX snapshot export; workbook edits never write back to PostgreSQL.

## Excel policy

Excel is output-only. The only planned Excel function in the new product is an on-demand multi-sheet XLSX export for pqtuan399@gmail.com with active ADMIN permission. Remove broad CSV/log export, Excel/Word imports, and Excel template generation from the new product workflow.

## Quality and security requirements

- RLS enabled on every table exposed to browser roles.
- All privileged writes go through authenticated, role-checked RPCs or trusted server functions.
- Parent role is read-only.
- Class-manager queries and mutations are restricted to their assigned class on the server.
- QR scans must not trust a user-supplied member name or role; resolve the QR identifier against active SQL records.
- Duplicate marks must be safe under concurrent scans.
- Undo and other corrections must remain visible in audit history.
- Protect member personal data and photos; do not make buckets public by default.
- Validate data types, required fields, file types and file sizes.
- Use Asia/Ho_Chi_Minh for displayed attendance dates and report periods.
- Provide useful failure messages and safe retry behaviour.

## Acceptance tests before production cutover

- All three user roles sign in and receive the intended access.
- A manager cannot query or mutate a member outside their assigned class, even by calling SQL APIs manually.
- A parent cannot perform writes through direct API calls.
- A second QR scan for the same member/day is reported as a duplicate and does not create another current attendance record.
- Concurrent attempts cannot create duplicate attendance rows.
- Every attendance mark and undo is represented in the audit history.
- Monthly reports match the underlying attendance rows.
- Camera QR flow works on supported mobile browsers.
- Photos, logo, QR cards and print preview work without public unrestricted storage.
- Only GitHub provider ID 337215555 with active ADMIN permission can call the full XLSX export RPC.
- Other ADMIN accounts, class managers, parents, and owner accounts without active ADMIN permission are denied.
- Exported workbook rows reconcile with the database snapshot.
- Data migration is reconciled by counts and sampled records before cutover.
- Rollback to the previous deployment and its untouched data source is documented.

## Current repository facts and implementation constraint

The checked-in application currently consists of a compiled/minified React bundle and a config file pointing to a Google Apps Script Web App. The Apps Script backend source and original uncompiled frontend source are not present in the checked repository snapshot. Do not edit the minified bundle blindly. Build and maintain real source files for the new app, and inspect the current backend contract before attempting a full data migration or replacing the deployed site.

## Delivery phases

1. PostgreSQL schema, authorization policies, RPCs and export gate.
2. Maintained frontend source project and Supabase data/auth adapters.
3. Complete features, storage, reports and export workbook.
4. Import/migration tooling and reconciliation tests.
5. Mobile/role/security acceptance tests.
6. Controlled deployment cutover after the owner approves it.
