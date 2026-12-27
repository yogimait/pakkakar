/**
 * Every API error code lives here. Helpers and filters take codes from this module only.
 */
export const ERROR_DEFINITIONS = {
  VALIDATION_FAILED: { statusCode: 400, message: 'Request validation failed.' },
  NOT_FOUND: { statusCode: 404, message: 'The requested resource does not exist.' },
  SESSION_NOT_FOUND: { statusCode: 404, message: 'That session could not be found.' },
  GOAL_NOT_FOUND: { statusCode: 404, message: 'That goal could not be found.' },
  PROOF_NOT_FOUND: { statusCode: 404, message: 'That proof submission could not be found.' },
  ENVELOPE_NOT_FOUND: { statusCode: 404, message: 'That daily envelope could not be found.' },
  INVALID_STATE: { statusCode: 409, message: 'That action is not allowed in the current state.' },
  DUPLICATE_RESOURCE: { statusCode: 409, message: 'A resource with those values already exists.' },
  PAYLOAD_TOO_LARGE: { statusCode: 413, message: 'Request body is too large.' },
  RATE_LIMITED: { statusCode: 429, message: 'Too many requests. Try again shortly.' },
  SARVAM_UNAVAILABLE: { statusCode: 503, message: 'Sarvam AI is unavailable right now. Try again shortly.' },
  PROVIDER_UNAVAILABLE: { statusCode: 503, message: 'The AI provider is unavailable right now. Try again shortly.' },
  INTERNAL_ERROR: { statusCode: 500, message: 'Something went wrong. Please try again.' },
} as const satisfies Record<string, { statusCode: number; message: string }>;

export type ErrorCode = keyof typeof ERROR_DEFINITIONS;

export function statusForError(code: ErrorCode): number {
  return ERROR_DEFINITIONS[code].statusCode;
}

export function defaultMessageForError(code: ErrorCode): string {
  return ERROR_DEFINITIONS[code].message;
}
