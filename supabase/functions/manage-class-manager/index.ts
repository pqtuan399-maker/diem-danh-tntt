import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY =
  Deno.env.get("SUPABASE_ANON_KEY") ??
  Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
  "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const UNIT_ID = "f5b1c86a-4d2e-4f3d-9a21-6f7c23b8e541";
const INTERNAL_EMAIL_DOMAIN = "staff.dyhymhhfsgzwglhacqng.supabase.co";
const ALLOWED_ORIGINS = new Set([
  "https://pqtuan399-maker.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function response(status: number, body: Record<string, unknown>, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });
}

function normalizedUsername(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 12 && new TextEncoder().encode(value).length <= 72;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin") ?? "";
  if (!ALLOWED_ORIGINS.has(origin)) {
    return new Response("Origin not allowed", { status: 403 });
  }

  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
      },
    });
  }

  if (request.method !== "POST") {
    return response(405, { error: "Method not allowed" }, origin);
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    return response(500, { error: "Server authentication is not configured." }, origin);
  }

  const authorization = request.headers.get("Authorization") ?? "";
  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) {
    return response(401, { error: "Authentication required." }, origin);
  }

  const token = tokenMatch[1];
  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  const actor = authData.user;
  if (authError || !actor) {
    return response(403, { error: "Only a signed-in account may manage class-manager credentials." }, origin);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return response(400, { error: "Invalid JSON body." }, origin);
  }

  const unitId = String(payload.unit_id ?? "");
  if (unitId !== UNIT_ID) {
    return response(400, { error: "Unknown unit." }, origin);
  }

  const { data: ownerPermission, error: ownerPermissionError } = await serviceClient
    .from("staff_permissions")
    .select("user_id")
    .eq("unit_id", UNIT_ID)
    .eq("user_id", actor.id)
    .eq("role", "ADMIN")
    .eq("active", true)
    .eq("email", "github:337215555")
    .maybeSingle();

  if (ownerPermissionError || !ownerPermission) {
    return response(403, { error: "The owner ADMIN permission is not active for this unit." }, origin);
  }

  const action = String(payload.action ?? "");
  const username = normalizedUsername(payload.username);
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username) || username === "pqtuan399") {
    return response(400, { error: "Username must be 3–30 characters: a-z, 0-9, dot, underscore or hyphen." }, origin);
  }

  const password = payload.password;
  if (!validPassword(password)) {
    return response(400, { error: "Password must contain at least 12 characters." }, origin);
  }

  if (action === "set_admin_password") {
    if (username !== "admin") {
      return response(400, { error: "The ADMIN username is fixed as admin." }, origin);
    }
    const { data: existingUsername, error: existingUsernameError } = await serviceClient
      .from("staff_permissions")
      .select("user_id")
      .eq("unit_id", UNIT_ID)
      .eq("username", username)
      .maybeSingle();
    if (existingUsernameError) {
      return response(500, { error: "Unable to check the ADMIN username." }, origin);
    }
    if (existingUsername && existingUsername.user_id !== actor.id) {
      return response(409, { error: "The ADMIN username is already assigned to another account." }, origin);
    }

    const internalEmail = username + "@" + INTERNAL_EMAIL_DOMAIN;
    const { error: permissionUpdateError } = await serviceClient
      .from("staff_permissions")
      .update({ username })
      .eq("unit_id", UNIT_ID)
      .eq("user_id", actor.id)
      .eq("role", "ADMIN")
      .eq("active", true);
    if (permissionUpdateError) {
      return response(500, { error: "Unable to save the ADMIN username." }, origin);
    }

    const { error: authUpdateError } = await serviceClient.auth.admin.updateUserById(actor.id, {
      email: internalEmail,
      password,
      email_confirm: true,
    });
    if (authUpdateError) {
      await serviceClient.from("staff_permissions")
        .update({ username: null })
        .eq("unit_id", UNIT_ID)
        .eq("user_id", actor.id)
        .eq("role", "ADMIN");
      return response(400, { error: authUpdateError.message }, origin);
    }

    return response(200, {
      success: true,
      username,
      message: "The designated owner account now supports username and password sign-in.",
    }, origin);
  }

  if (action === "create") {
    const className = String(payload.class_name ?? "").trim();
    if (!className) {
      return response(400, { error: "Select the class assigned to this class manager." }, origin);
    }

    const { data: classRow, error: classError } = await serviceClient
      .from("classes")
      .select("name")
      .eq("unit_id", UNIT_ID)
      .eq("name", className)
      .maybeSingle();

    if (classError || !classRow) {
      return response(400, { error: "The selected class does not exist in this unit." }, origin);
    }

    const { data: existingUsername, error: usernameError } = await serviceClient
      .from("staff_permissions")
      .select("user_id")
      .eq("unit_id", UNIT_ID)
      .eq("username", username)
      .maybeSingle();

    if (usernameError) {
      return response(500, { error: "Unable to check username availability." }, origin);
    }
    if (existingUsername) {
      return response(409, { error: "This username is already in use." }, origin);
    }

    const internalEmail = username + "@" + INTERNAL_EMAIL_DOMAIN;
    const { data: existingEmail, error: emailError } = await serviceClient
      .from("staff_permissions")
      .select("user_id")
      .eq("unit_id", UNIT_ID)
      .eq("email", internalEmail)
      .maybeSingle();

    if (emailError || existingEmail) {
      return response(409, { error: "This internal login name is already registered." }, origin);
    }

    const { data: created, error: createError } = await serviceClient.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: {
        tntt_username: username,
        tntt_unit_id: UNIT_ID,
        tntt_account_type: "class_manager",
      },
      app_metadata: { tntt_account_type: "class_manager" },
    });

    if (createError || !created.user) {
      return response(400, { error: createError?.message ?? "Unable to create account." }, origin);
    }

    const { error: permissionError } = await serviceClient
      .from("staff_permissions")
      .insert({
        unit_id: UNIT_ID,
        user_id: created.user.id,
        email: internalEmail,
        username,
        role: "PHỤ TRÁCH LỚP",
        class_name: className,
        active: true,
        created_by: actor.id,
      });

    if (permissionError) {
      await serviceClient.auth.admin.deleteUser(created.user.id);
      return response(500, { error: "Account was created but permission assignment failed; the temporary account was rolled back." }, origin);
    }

    return response(200, {
      success: true,
      username,
      class_name: className,
      message: "Class-manager account created. Share its username and initial password securely.",
    }, origin);
  }

  if (action === "reset_password") {
    const { data: staff, error: staffError } = await serviceClient
      .from("staff_permissions")
      .select("user_id, username, role")
      .eq("unit_id", UNIT_ID)
      .eq("username", username)
      .eq("role", "PHỤ TRÁCH LỚP")
      .maybeSingle();

    if (staffError || !staff) {
      return response(404, { error: "Class-manager account not found." }, origin);
    }

    const { error: updateError } = await serviceClient.auth.admin.updateUserById(
      staff.user_id,
      { password },
    );

    if (updateError) {
      return response(400, { error: updateError.message }, origin);
    }

    return response(200, {
      success: true,
      username,
      message: "The class-manager password has been reset.",
    }, origin);
  }

  return response(400, { error: "Unsupported action." }, origin);
});
