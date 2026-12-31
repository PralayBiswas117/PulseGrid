// PULSEGRID Supabase Client (modern publishable key — safe for browser clients)
// All data access is enforced server-side by Postgres Row Level Security (RLS).

export const SUPABASE_URL = 'https://trgddfvuwzwmfyylgadp.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_wVoXfZLbYkCYEtiaMmKxNw_8hw-tWSy';

function baseHeaders(accessToken = null, extra = {}) {
  const headers = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    'Content-Type': 'application/json',
    ...extra,
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

async function parseJson(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function sbSignInWithPassword(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: baseHeaders(null),
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    const code = data?.error_code || data?.error || '';
    const msg = data?.msg || data?.error_description || data?.error || `Authentication failed (${res.status})`;
    return { ok: false, code, status: res.status, error: msg };
  }
  return { ok: true, data };
}

export async function sbSignUp(email, password, fullName, redirectTo) {
  const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
  const res = await fetch(`${SUPABASE_URL}/auth/v1/signup${qs}`, {
    method: 'POST',
    headers: baseHeaders(null),
    body: JSON.stringify({
      email,
      password,
      data: { full_name: fullName },
    }),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    const msg = data?.msg || data?.error_description || data?.message || data?.error || `Sign up failed (${res.status})`;
    return { ok: false, error: msg };
  }
  return { ok: true, data };
}

export async function sbResendVerification(email, redirectTo) {
  const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
  const res = await fetch(`${SUPABASE_URL}/auth/v1/resend${qs}`, {
    method: 'POST',
    headers: baseHeaders(null),
    body: JSON.stringify({ type: 'signup', email }),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: data?.msg || data?.error_description || 'Could not resend verification email.',
    };
  }
  return { ok: true, data };
}

export async function sbRecoverPassword(email, redirectTo) {
  const qs = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
  const res = await fetch(`${SUPABASE_URL}/auth/v1/recover${qs}`, {
    method: 'POST',
    headers: baseHeaders(null),
    body: JSON.stringify({ email }),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: data?.msg || data?.error_description || 'Could not send password reset email.',
    };
  }
  return { ok: true, data };
}

export async function sbUpdatePassword(accessToken, newPassword) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: baseHeaders(accessToken),
    body: JSON.stringify({ password: newPassword }),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    return {
      ok: false,
      error: data?.msg || data?.error_description || 'Could not update password.',
    };
  }
  return { ok: true, data };
}

export async function sbGetUser(accessToken) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'GET',
    headers: baseHeaders(accessToken),
  });
  const data = await parseJson(res);
  if (!res.ok) return { ok: false, error: data?.msg || 'Could not fetch user.' };
  return { ok: true, data };
}

export async function sbRefreshSession(refreshToken) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: baseHeaders(null),
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  const data = await parseJson(res);
  if (!res.ok) return { ok: false, error: data?.error_description || 'Session refresh failed' };
  return { ok: true, data };
}

export async function sbSignOut(accessToken) {
  if (!accessToken) return;
  try {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: baseHeaders(accessToken),
    });
  } catch {
    // Ignore logout network failure
  }
}

export function sbGoogleOAuthUrl(redirectTo) {
  const params = new URLSearchParams({
    provider: 'google',
    redirect_to: redirectTo,
  });
  return `${SUPABASE_URL}/auth/v1/authorize?${params.toString()}`;
}

export async function sbSelect(table, query = 'select=*', accessToken) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    method: 'GET',
    headers: baseHeaders(accessToken),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `SELECT ${table} failed (${res.status})`);
  }
  return Array.isArray(data) ? data : [];
}

export async function sbInsert(table, rows, accessToken) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: baseHeaders(accessToken, {
      Prefer: 'return=minimal',
    }),
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const data = await parseJson(res);
    throw new Error(data?.message || data?.error || `INSERT ${table} failed (${res.status})`);
  }
  return true;
}

export async function sbUpsert(table, rows, accessToken, onConflict = null) {
  const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'POST',
    headers: baseHeaders(accessToken, {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const data = await parseJson(res);
    throw new Error(data?.message || data?.error || `UPSERT ${table} failed (${res.status})`);
  }
  return true;
}

export async function sbPatch(table, filterQuery, patch, accessToken) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filterQuery}`, {
    method: 'PATCH',
    headers: baseHeaders(accessToken, { Prefer: 'return=minimal' }),
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const data = await parseJson(res);
    throw new Error(data?.message || data?.error || `PATCH ${table} failed (${res.status})`);
  }
  return true;
}

export async function sbDelete(table, filterQuery, accessToken) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filterQuery}`, {
    method: 'DELETE',
    headers: baseHeaders(accessToken, { Prefer: 'return=minimal' }),
  });
  if (!res.ok) {
    const data = await parseJson(res);
    throw new Error(data?.message || data?.error || `DELETE ${table} failed (${res.status})`);
  }
  return true;
}

export async function sbRpc(fnName, params = {}, accessToken) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: baseHeaders(accessToken),
    body: JSON.stringify(params),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `RPC ${fnName} failed (${res.status})`);
  }
  return data;
}
