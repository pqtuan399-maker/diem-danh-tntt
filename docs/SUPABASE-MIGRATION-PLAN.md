# TNTT Web App – PostgreSQL migration plan

## Objective

Move the attendance application's system-of-record from Google Sheets to PostgreSQL (Supabase), while retaining the existing Web App behaviour and avoiding a risky big-bang cutover.

## Verified current implementation

The checked main branch contains:

- index.html loading a compiled React bundle and config.js.
- config.js points to a Google Apps Script Web App (appsScriptUrl) and contains a Google OAuth client ID.
- The compiled frontend sends operations through the Apps Script iframe bridge. Observed operations include google_login, data, action, image_get, image_save, print_create, print_get, backup, restore, and logout.
- Observed attendance actions include mark and undo; mark methods include MANUAL, QR_CAMERA, and QR_IMAGE.
- The current UI includes member management, class/branch configuration, staff permissions, monthly reporting, attendance logs, image/logo handling and print workflows.

The checked repository does not contain the Apps Script backend source or the original uncompiled React source. Therefore, a complete safe cutover cannot be implemented from this repository snapshot alone.

## Delivery sequence

### Phase 1 – database foundation (this branch)

- Add a normalized multi-unit PostgreSQL schema.
- Preserve existing text member IDs so QR identifiers need not be regenerated.
- Enforce one attendance record per member per day.
- Record marks and reversals in an audit table.
- Enable RLS and provide class-scoped read access.
- Provide checked attendance mark/undo RPCs.
- Keep the production app and Google Sheets backend untouched.

### Phase 2 – full data contract

Obtain and inspect the Apps Script backend and original frontend source. Map every stored field and operation to SQL, including member edits, staff permissions, settings, authentication, images, reports, print jobs, backup/restore, and the owner-only Excel export.

### Phase 3 – Supabase integration

Add a maintained source project and build pipeline. Replace the Apps Script bridge behind a feature flag with a Supabase data adapter. Keep the old adapter available during acceptance testing. Never expose the service-role key in the browser.

### Phase 4 – migration and validation

Export a consistent Google Sheets backup. Import members, classes, branches, staff permissions, settings and historical attendance. Reconcile row counts and sample records. Test duplicate QR scans, class permissions, parent read-only access, undo audit, reports, mobile camera flow, image access and backups.

### Phase 5 – controlled cutover

Run a pilot with a separate test unit/environment. After all acceptance tests pass, switch the production Web App to Supabase. Keep an export of the prior Google Sheets data and a documented rollback procedure. Do not delete or modify the old spreadsheet during the transition.

## Security baseline

- Frontend uses only the Supabase publishable/anon key.
- RLS stays enabled.
- All writes must pass a narrowly-scoped RPC or trusted server function.
- Staff authorization is based on Supabase Auth user ID, not a client-supplied role.
- Class staff can operate only on members in their assigned class.
- Parent role is read-only.
- Undo is admin-only and leaves an audit event.


## Excel policy (confirmed)

Excel is not used as a database, synchronization target, or import mechanism. The only retained Excel feature is an on-demand XLSX snapshot export of Web App data, restricted at database level to the GitHub Auth identity with provider ID 337215555 and an active ADMIN permission for the selected unit.

The RPC is public.export_unit_data(p_unit_id). The UI must hide the export action for every other identity, but the database function is the authoritative security boundary. Existing CSV/log export and Excel/Word import controls in the compiled legacy frontend must not be carried over as broad-access features. Replace them with the single owner-only multi-sheet XLSX export after the original frontend source is available.
