// Real-time Email Verification Helper
// Layer 1: Syntax check & common domain typo suggestions
// Layer 2: Disposable / burner / fake domain blocklist
// Layer 3: Live DNS MX record lookup via dns.google (checks real mail servers)
// Note: True inbox ownership is then proven by Supabase Auth's verification email link.

const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

const TYPO_MAP = {
  'gmial.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'icloud.con': 'icloud.com',
  'protonmal.com': 'protonmail.com',
};

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org',
  'sharklasers.com', 'grr.la', 'pokemail.net', 'spam4.me',
  '10minutemail.com', '10minutemail.net', 'tempmail.com', 'temp-mail.org',
  'temp-mail.io', 'tmpmail.org', 'tmpmail.net', 'yopmail.com', 'yopmail.fr',
  'yopmail.net', 'throwawaymail.com', 'throwaway.email', 'fakeinbox.com',
  'trashmail.com', 'trashmail.net', 'getnada.com', 'nada.email',
  'dispostable.com', 'maildrop.cc', 'mailnesia.com', 'mytemp.email',
  'mintemail.com', 'emailondeck.com', 'mohmal.com', 'burnermail.io',
  'mailsac.com', 'inboxkitten.com', 'tempr.email', 'discard.email',
  'example.com', 'example.org', 'example.net', 'test.com', 'fake.com',
  'invalid.com', 'mail.test', 'localhost',
]);

const mxCache = new Map();

export function checkEmailSyntaxAndPolicy(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) return { status: 'empty', message: '' };
  if (email.length > 254 || !EMAIL_RE.test(email) || email.includes('..')) {
    return { status: 'invalid', message: 'Enter a valid email format (e.g., name@gmail.com).' };
  }
  const [local, domain] = email.split('@');
  if (!local || !domain || local.startsWith('.') || local.endsWith('.')) {
    return { status: 'invalid', message: 'Email address format is invalid.' };
  }
  if (TYPO_MAP[domain]) {
    const fixed = `${local}@${TYPO_MAP[domain]}`;
    return {
      status: 'typo',
      message: `Did you mean ${fixed}?`,
      suggestion: fixed,
    };
  }
  if (DISPOSABLE_DOMAINS.has(domain) || domain.endsWith('.invalid') || domain.endsWith('.test')) {
    return {
      status: 'disposable',
      message: 'Temporary or fake email domains are not allowed. Use a real inbox.',
    };
  }
  return { status: 'syntax_ok', domain, email };
}

export async function verifyEmailDomainRealtime(rawEmail) {
  const base = checkEmailSyntaxAndPolicy(rawEmail);
  if (base.status !== 'syntax_ok') return base;

  const { domain } = base;
  if (mxCache.has(domain)) return mxCache.get(domain);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`, {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return { status: 'network_warn', message: 'Could not reach DNS checker — confirmation email will still verify ownership.' };
    }
    const data = await res.json();
    const status = data?.Status;
    const answers = Array.isArray(data?.Answer) ? data.Answer : [];
    const hasMx = answers.some((a) => a.type === 15 && a.data && !String(a.data).trim().startsWith('0 .'));

    let result;
    if (status === 3 || (status === 0 && !hasMx)) {
      result = {
        status: 'invalid',
        message: `Domain "${domain}" has no active mail server — please enter a real email.`,
      };
    } else if (hasMx) {
      result = {
        status: 'valid',
        domain,
        message: `Mail server verified for ${domain}.`,
      };
    } else {
      result = {
        status: 'network_warn',
        message: `Could not confirm MX records for ${domain}.`,
      };
    }
    mxCache.set(domain, result);
    return result;
  } catch {
    window.clearTimeout(timer);
    return {
      status: 'network_warn',
      message: 'Live domain check unavailable — email verification link will confirm ownership.',
    };
  }
}

export function evaluatePasswordStrength(pw) {
  const s = String(pw || '');
  let score = 0;
  if (s.length >= 8) score++;
  if (/[A-Z]/.test(s) && /[a-z]/.test(s)) score++;
  if (/\d/.test(s)) score++;
  if (/[^A-Za-z0-9]/.test(s)) score++;
  const labels = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  const colors = ['#d4193c', '#d4193c', '#c97f10', '#5b8f43', '#2e7d32'];
  return { score, label: labels[score], color: colors[score] };
}
