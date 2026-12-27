import type {
  ApiEnvelope,
  ChatReplyResponse,
  ChecklistResponse,
  CreateGoalResponse,
  GoalCategory,
  HealthResponse,
  LanguageCode,
  MessagesSessionResponse,
  ProcrastinationType,
  ProgressCardDto,
  RecalibrateResponse,
  SessionDto,
  SessionStateResponse,
  VaultDto,
  WorkspacesResponse,
} from './types';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'
).replace(/\/+$/, '');

export class ApiError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(code: string, message: string, statusCode: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function resolveMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function unwrapEnvelope<T>(payload: unknown, httpStatus: number): T {
  if (!payload || typeof payload !== 'object' || !('status' in payload)) {
    throw new ApiError(
      'INVALID_RESPONSE',
      'Unexpected server response shape.',
      httpStatus || 500
    );
  }

  const envelope = payload as ApiEnvelope<T>;
  if (envelope.status === true) {
    return envelope.data;
  }

  throw new ApiError(
    envelope.error?.code ?? 'INTERNAL_ERROR',
    envelope.message || 'Request failed.',
    envelope.statusCode || httpStatus || 500,
    envelope.error?.details
  );
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch (err) {
    throw new ApiError(
      'NETWORK_UNAVAILABLE',
      err instanceof Error ? err.message : 'Unable to reach PakkaKar API.',
      0
    );
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new ApiError(
      'INVALID_RESPONSE',
      `Server returned status ${response.status} without JSON body.`,
      response.status
    );
  }

  return unwrapEnvelope<T>(parsed, response.status);
}

export const api = {
  health(): Promise<HealthResponse> {
    return request<HealthResponse>('/health');
  },

  createSession(body?: {
    name?: string;
    preferredLanguage?: LanguageCode;
    ownerId?: string;
  }): Promise<SessionDto> {
    return request<SessionDto>('/api/v1/sessions', {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    });
  },

  listWorkspaces(ownerId: string): Promise<WorkspacesResponse> {
    return request<WorkspacesResponse>(
      `/api/v1/workspaces?ownerId=${encodeURIComponent(ownerId)}`
    );
  },

  claimWorkspace(body: {
    sessionId: string;
    ownerId: string;
  }): Promise<WorkspacesResponse> {
    return request<WorkspacesResponse>('/api/v1/workspaces/claim', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  getChecklist(sessionId: string): Promise<ChecklistResponse> {
    return request<ChecklistResponse>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/checklist`
    );
  },

  getSession(sessionId: string): Promise<SessionDto> {
    return request<SessionDto>(`/api/v1/sessions/${encodeURIComponent(sessionId)}`);
  },

  getSessionState(sessionId: string): Promise<SessionStateResponse> {
    return request<SessionStateResponse>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/state`
    );
  },

  updateLanguage(
    sessionId: string,
    preferredLanguage: LanguageCode
  ): Promise<SessionDto> {
    return request<SessionDto>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/language`,
      {
        method: 'POST',
        body: JSON.stringify({ preferredLanguage }),
      }
    );
  },

  getVault(sessionId: string): Promise<VaultDto> {
    return request<VaultDto>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/vault`
    );
  },

  sendChat(sessionId: string, text: string): Promise<ChatReplyResponse> {
    return request<ChatReplyResponse>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      }
    );
  },

  createGoal(
    sessionId: string,
    body: { title: string; category?: GoalCategory; proofRule?: string }
  ): Promise<CreateGoalResponse> {
    return request<CreateGoalResponse>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/goals`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  submitProof(
    goalId: string,
    body: { imageBase64: string; mimeType?: string }
  ): Promise<MessagesSessionResponse> {
    return request<MessagesSessionResponse>(
      `/api/v1/goals/${encodeURIComponent(goalId)}/proofs`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  submitFollowup(
    submissionId: string,
    body: { answerText?: string; audioBase64?: string; mimeType?: string }
  ): Promise<MessagesSessionResponse> {
    return request<MessagesSessionResponse>(
      `/api/v1/proofs/${encodeURIComponent(submissionId)}/followup`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  submitRetake(
    submissionId: string,
    body: { imageBase64: string; mimeType?: string }
  ): Promise<MessagesSessionResponse> {
    return request<MessagesSessionResponse>(
      `/api/v1/proofs/${encodeURIComponent(submissionId)}/retake`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  respondDownscale(
    sessionId: string,
    body: { envelopeId: string; accept: boolean }
  ): Promise<MessagesSessionResponse> {
    return request<MessagesSessionResponse>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/downscale/accept`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  recalibrate(
    sessionId: string,
    body: {
      action: 'shrink_goal' | 'update_diagnosis' | 'keep_going';
      procrastinationType?: ProcrastinationType;
      newDailyBudgetInr?: number;
    }
  ): Promise<RecalibrateResponse> {
    return request<RecalibrateResponse>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/recalibrate`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  requestFirstStep(
    sessionId: string,
    body: {
      pdfBase64?: string;
      mimeType?: string;
      text?: string;
      goalTitle?: string;
      language?: LanguageCode;
    }
  ): Promise<MessagesSessionResponse> {
    return request<MessagesSessionResponse>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/first-step`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  transcribeVoice(
    sessionId: string,
    body: { audioBase64: string; mimeType?: string; language?: LanguageCode }
  ): Promise<{ transcript: string }> {
    return request<{ transcript: string }>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/voice/transcribe`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  speak(body: {
    text: string;
    language: LanguageCode;
  }): Promise<{ audioUrl: string; hash: string; cached: boolean }> {
    return request<{ audioUrl: string; hash: string; cached: boolean }>(
      '/api/v1/voice/speak',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  translate(body: {
    texts: string[];
    targetLanguage: LanguageCode;
    sourceLanguage?: LanguageCode;
  }): Promise<{ translations: string[] }> {
    return request<{ translations: string[] }>('/api/v1/translate', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  translateUi(body: {
    texts: string[];
    targetLanguage: LanguageCode;
  }): Promise<{ translations: string[] }> {
    return request<{ translations: string[] }>('/api/v1/translate/ui', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  getProgress(sessionId: string, query = ''): Promise<{ cards: ProgressCardDto[] }> {
    const q = encodeURIComponent(query);
    return request<{ cards: ProgressCardDto[] }>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/progress?q=${q}`
    );
  },
};
