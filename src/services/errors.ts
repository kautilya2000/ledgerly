import { isAuthApiError, isAuthError, isAuthRetryableFetchError } from '@supabase/supabase-js';

/** Error shown to the user. `message` is always safe to display. */
export class AppError extends Error {
  readonly code: string;
  constructor(code: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AppError';
    this.code = code;
  }
}

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match. Try again or reset your password.',
  email_not_confirmed: 'Please verify your email first. We sent you a link and a 6-digit code.',
  user_already_exists: 'An account with this email already exists. Try signing in instead.',
  email_exists: 'An account with this email already exists. Try signing in instead.',
  weak_password: 'Choose a stronger password: at least 8 characters with letters and numbers.',
  same_password: 'Your new password must be different from the current one.',
  over_email_send_rate_limit: 'Too many emails sent. Please wait a minute and try again.',
  over_request_rate_limit: 'Too many attempts. Please wait a minute and try again.',
  otp_expired: 'That code has expired. Request a new one.',
  otp_disabled: 'Code sign-in is turned off for this project.',
  validation_failed: 'Please check the details you entered.',
  user_not_found: 'No account found with that email.',
  session_not_found: 'Your session has expired. Please sign in again.',
  refresh_token_not_found: 'Your session has expired. Please sign in again.',
  provider_disabled: 'This sign-in method is not enabled yet.',
  bad_oauth_callback: 'Google sign-in could not be completed. Please try again.',
  flow_state_not_found: 'This link was opened on a different device or has expired. Request a new one, or enter the 6-digit code instead.',
  flow_state_expired: 'This link has expired. Request a new one.',
};

/** For links in emails: our own wording for the code in the link, never the link's text. */
export function authLinkError(code: string): AppError {
  return new AppError(code, AUTH_MESSAGES[code] ?? 'This link didn’t work. Request a new email and try again.');
}

/** Postgres error codes raised by our RPCs (see supabase/schema.sql). */
const DB_MESSAGES: Record<string, string> = {
  P0002: 'Invite code not found. Check the code and try again.',
  '42501': 'You don’t have permission to do that.',
  '23505': 'That already exists.',
};

interface PostgrestLikeError {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

function isPostgrestError(error: unknown): error is PostgrestLikeError {
  return typeof error === 'object' && error !== null && 'code' in error && 'message' in error && 'details' in error;
}

/** How a failed request reads: Expo's fetch (used on phones), React Native's own, then browsers. */
const CONNECTION_FAILURE =
  /^(\w*Error: )?(fetch failed|network request (failed|timed out)|failed to fetch|load failed|networkerror when)/i;

/**
 * True when no answer came back at all. Sign-in reports that as a retryable
 * error with status 0; the database as an error object with an empty code and
 * the fetch error's text; a plain request throws the fetch error itself.
 */
function isConnectionFailure(error: unknown): boolean {
  if (isAuthRetryableFetchError(error)) return error.status === 0;
  if (typeof error !== 'object' || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return !code && typeof message === 'string' && CONNECTION_FAILURE.test(message);
}

/**
 * True when the sign-in server answered, but with a fault of its own: an error
 * status (Supabase uses 540 for a paused project and 402 for a restricted one),
 * or a reply that isn't JSON, which comes without its status.
 */
function isAuthServerTrouble(error: unknown): boolean {
  if (!isAuthError(error)) return false;
  const status = error.status ?? 0;
  return status >= 500 || status === 402 || error.name === 'AuthUnknownError';
}

/** Normalize anything thrown by Supabase, Google Sign-In or fetch into an AppError. */
export function toAppError(error: unknown, fallback = 'Something went wrong. Please try again.'): AppError {
  if (error instanceof AppError) return error;

  // These two first: the checks below also match them, and would show a general or technical message.
  if (isConnectionFailure(error)) {
    return new AppError('network', 'You appear to be offline. Check your connection and try again.', { cause: error });
  }

  if (isAuthServerTrouble(error)) {
    return new AppError('server', 'The server is having a problem. Please try again later.', { cause: error });
  }

  if (isAuthApiError(error) || isAuthError(error)) {
    const code = (error as { code?: string }).code ?? 'auth_error';
    return new AppError(code, AUTH_MESSAGES[code] ?? error.message ?? fallback, { cause: error });
  }

  if (isPostgrestError(error)) {
    const code = error.code ?? 'db_error';
    // P0001 is a plain RAISE EXCEPTION from our functions: its message is written for users.
    const message = code === 'P0001' ? error.message : (DB_MESSAGES[code] ?? fallback);
    return new AppError(code, message ?? fallback, { cause: error });
  }

  return new AppError('unknown', fallback, { cause: error });
}
