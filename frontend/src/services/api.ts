import type {
  AIModelInfo,
  Attachment,
  ChatMode,
  CodeAction,
  ConversationDetail,
  ConversationSummary,
  UsageSummary,
  User,
  UserSettings,
  WorkspaceMode,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

function getToken(): string | null {
  return localStorage.getItem('atrilora_token');
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem('atrilora_token', token);
  } else {
    localStorage.removeItem('atrilora_token');
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  const token = getToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.detail) {
        message = typeof errData.detail === 'string' ? errData.detail : JSON.stringify(errData.detail);
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  getMe: () => request<User>('/api/auth/me'),
  login: (email: string, password: string) =>
    request<{ access_token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, name: string, password: string) =>
    request<{ access_token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, name, password }),
    }),

  // Models
  listModels: (refresh = false) =>
    request<AIModelInfo[]>(`/api/models${refresh ? '?refresh=true' : ''}`),

  // Conversations
  listConversations: (q?: string) =>
    request<ConversationSummary[]>(
      `/api/conversations${q ? `?q=${encodeURIComponent(q)}` : ''}`
    ),
  createConversation: (payload: {
    title?: string;
    model?: string;
    mode?: WorkspaceMode;
  }) =>
    request<ConversationSummary>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getConversation: (id: string) =>
    request<ConversationDetail>(`/api/conversations/${id}`),
  updateConversation: (id: string, payload: { title?: string; model?: string }) =>
    request<ConversationSummary>(`/api/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteConversation: (id: string) =>
    request<void>(`/api/conversations/${id}`, { method: 'DELETE' }),
  togglePinConversation: (id: string) =>
    request<{ conversation_id: string; is_pinned: boolean }>(
      `/api/conversations/${id}/pin`,
      { method: 'POST' }
    ),
  exportConversationUrl: (id: string) => `${API_BASE}/api/conversations/${id}/export`,

  // Chat
  regenerate: (conversationId: string, model?: string) =>
    request<{ conversation_id: string; assistant_message: any }>('/api/chat/regenerate', {
      method: 'POST',
      body: JSON.stringify({ conversation_id: conversationId, model }),
    }),
  editAndResend: (
    conversationId: string,
    messageId: string,
    newContent: string,
    model?: string
  ) =>
    request<{ conversation_id: string }>('/api/chat/edit', {
      method: 'POST',
      body: JSON.stringify({
        conversation_id: conversationId,
        message_id: messageId,
        new_content: newContent,
        model,
      }),
    }),

  streamChat: async (
    payload: {
      conversation_id?: string | null;
      message: string;
      model?: string;
      mode?: ChatMode | WorkspaceMode;
      auto_route?: boolean;
      attachment_ids?: string[];
    },
    handlers: {
      onMeta?: (meta: { conversation_id: string; user_message_id: string; model: string }) => void;
      onNotice?: (notice: string, model: string) => void;
      onDelta: (chunk: string, model: string) => void;
      onDone: (info: { conversation_id: string; message_id?: string; model: string }) => void;
      onError: (err: string) => void;
    },
    signal?: AbortSignal
  ) => {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    const token = getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const res = await fetch(`${API_BASE}/api/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok || !res.body) {
      let msg = `Stream failed (${res.status})`;
      try {
        const d = await res.json();
        if (d?.detail) msg = d.detail;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const block of lines) {
        const dataLine = block
          .split('\n')
          .find((l) => l.startsWith('data: '));
        if (!dataLine) continue;
        try {
          const event = JSON.parse(dataLine.slice(6));
          if (event.type === 'meta') handlers.onMeta?.(event);
          else if (event.type === 'notice') handlers.onNotice?.(event.notice, event.model);
          else if (event.type === 'delta') handlers.onDelta(event.content, event.model);
          else if (event.type === 'done') handlers.onDone(event);
          else if (event.type === 'error') handlers.onError(event.error);
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  },

  // Files
  uploadFile: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<Attachment>('/api/files/upload', {
      method: 'POST',
      body: fd,
    });
  },

  // Code Assistant
  runCodeAction: (
    action: CodeAction,
    payload: {
      code: string;
      language: string;
      target_language?: string;
      instructions?: string;
      error_message?: string;
      model?: string;
    }
  ) => {
    const endpointMap: Record<CodeAction, string> = {
      generate: '/api/code/generate',
      explain: '/api/code/explain',
      debug: '/api/code/debug',
      fix: '/api/code/fix',
      optimize: '/api/code/optimize',
      refactor: '/api/code/refactor',
      test: '/api/code/test',
      review: '/api/code/review',
      convert: '/api/code/convert',
      explain_error: '/api/code/explain-error',
    };
    return request<{ action: string; model: string; result: string; language: string }>(
      endpointMap[action],
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  solveProblem: (payload: {
    problem: string;
    language: string;
    difficulty?: string;
    model?: string;
  }) =>
    request<{ model: string; language: string; result: string }>('/api/code/problem-solve', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Settings & Usage
  getSettings: () => request<UserSettings>('/api/settings'),
  updateSettings: (payload: Partial<UserSettings>) =>
    request<UserSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getUsage: () => request<UsageSummary>('/api/usage'),
};
