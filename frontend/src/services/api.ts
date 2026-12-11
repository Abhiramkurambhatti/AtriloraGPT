import type {
  AIModelInfo,
  Attachment,
  AuthProviders,
  ChatMode,
  CodeAction,
  ConversationDetail,
  ConversationSummary,
  DashboardData,
  UsageSummary,
  User,
  UserProfile,
  UserSession,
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
  // Auth & Profile & Sessions
  getAuthProviders: () => request<AuthProviders>('/api/auth/providers'),
  getMe: () => request<User>('/api/auth/me'),
  login: (email: string, password: string, remember_me = false) =>
    request<{ access_token: string; session_id?: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, remember_me }),
    }),
  register: (email: string, name: string, password: string) =>
    request<{ access_token: string; session_id?: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, name, password }),
    }),
  googleAuth: (id_token: string, remember_me = true) =>
    request<{ access_token: string; session_id?: string; user: User }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ id_token, remember_me }),
    }),
  logout: () => request<{ message: string }>('/api/auth/logout', { method: 'POST' }),
  logoutAll: () => request<{ message: string }>('/api/auth/logout-all', { method: 'POST' }),
  listSessions: () => request<UserSession[]>('/api/auth/sessions'),
  revokeSession: (sessionId: string) =>
    request<{ message: string }>(`/api/auth/sessions/${sessionId}`, { method: 'DELETE' }),
  verifyEmail: (token: string) =>
    request<User>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  resendVerification: () =>
    request<{ message: string }>('/api/auth/resend-verification', { method: 'POST' }),
  forgotPassword: (email: string) =>
    request<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, new_password: string) =>
    request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, new_password }),
    }),
  changePassword: (current_password: string, new_password: string) =>
    request<{ message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    }),
  updateProfile: (payload: Partial<UserProfile> & { name?: string }) =>
    request<User>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Dashboard
  getDashboard: () => request<DashboardData>('/api/dashboard'),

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

  // Multimodal Media Files & Studios
  getStudioCapabilities: () =>
    request<Record<string, boolean>>('/api/studio/capabilities'),
  uploadMediaFile: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{
      id: string;
      filename: string;
      original_filename: string;
      media_type: string;
      mime_type: string;
      size_bytes: number;
      extracted_text: string;
      created_at: string;
    }>('/api/media/upload', { method: 'POST', body: form });
  },
  listMediaFiles: (mediaType?: string) =>
    request<
      Array<{
        id: string;
        filename: string;
        original_filename: string;
        media_type: string;
        mime_type: string;
        size_bytes: number;
        extracted_text: string;
        created_at: string;
      }>
    >(`/api/media/files${mediaType ? `?media_type=${encodeURIComponent(mediaType)}` : ''}`),
  deleteMediaFile: (fileId: string) =>
    request<void>(`/api/media/files/${fileId}`, { method: 'DELETE' }),
  mediaFileDownloadUrl: (fileId: string) => `${API_BASE}/api/media/files/${fileId}/download`,

  // Image Studio
  generateImage: (payload: {
    prompt: string;
    operation?: string;
    size?: string;
    style?: string;
  }) =>
    request<{
      id: string;
      prompt: string;
      operation: string;
      model: string;
      created_at: string;
    }>('/api/studio/image/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  editImage: (payload: {
    source_file_id: string;
    instruction: string;
    operation?: string;
    size?: string;
  }) =>
    request<{
      id: string;
      prompt: string;
      operation: string;
      model: string;
      source_file_id?: string;
      created_at: string;
    }>('/api/studio/image/edit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  transformImage: (payload: {
    source_file_id: string;
    operation: 'enhance' | 'grayscale' | 'rotate_90' | 'flip_horizontal' | 'crop_square' | 'resize';
    width?: number;
    height?: number;
  }) =>
    request<{
      id: string;
      prompt: string;
      operation: string;
      model: string;
      source_file_id?: string;
      created_at: string;
    }>('/api/studio/image/transform', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  fetchAuthenticatedBlobUrl: async (url: string): Promise<string> => {
    const token = getToken();
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error(`Failed to load media (${res.status})`);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
  downloadAuthenticatedFile: async (url: string, filename: string): Promise<void> => {
    const blobUrl = await api.fetchAuthenticatedBlobUrl(url);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  },
  listImageHistory: () =>
    request<
      Array<{
        id: string;
        prompt: string;
        operation: string;
        model: string;
        source_file_id?: string;
        created_at: string;
      }>
    >('/api/studio/image/history'),
  studioImageFileUrl: (imageId: string) => `${API_BASE}/api/studio/image/${imageId}/file`,

  // Video Studio
  processVideo: (payload: {
    source_file_id: string;
    operation: 'trim' | 'compress' | 'extract_audio';
    start_seconds?: number;
    duration_seconds?: number;
  }) =>
    request<{ video_id: string; job_id: string; status: string }>('/api/studio/video/process', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateVideo: (prompt: string) =>
    request<{ id: string; prompt: string; status: string }>('/api/studio/video/generate', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),
  getVideoJob: (jobId: string) =>
    request<{
      id: string;
      status: string;
      progress: number;
      error_message: string;
      result_json: string;
    }>(`/api/studio/video/jobs/${jobId}`),
  listVideoHistory: () =>
    request<
      Array<{
        id: string;
        prompt: string;
        operation: string;
        model: string;
        status: string;
        has_file: boolean;
        created_at: string;
      }>
    >('/api/studio/video/history'),
  studioVideoFileUrl: (videoId: string) => `${API_BASE}/api/studio/video/${videoId}/file`,

  // Audio Studio
  transcribeAudio: (source_file_id: string, language?: string) =>
    request<{ id: string; operation: string; transcript: string; created_at: string }>(
      '/api/studio/audio/transcribe',
      {
        method: 'POST',
        body: JSON.stringify({ source_file_id, language }),
      }
    ),
  textToSpeech: (text: string, voice = 'alloy') =>
    request<{ id: string; operation: string; prompt: string; created_at: string }>(
      '/api/studio/audio/tts',
      {
        method: 'POST',
        body: JSON.stringify({ text, voice }),
      }
    ),
  convertAudio: (source_file_id: string, target_format: 'mp3' | 'wav' | 'ogg' | 'm4a') =>
    request<{ id: string; operation: string; prompt: string; created_at: string }>(
      '/api/studio/audio/convert',
      {
        method: 'POST',
        body: JSON.stringify({ source_file_id, target_format }),
      }
    ),
  listAudioHistory: () =>
    request<
      Array<{
        id: string;
        prompt: string;
        operation: string;
        model: string;
        transcript: string;
        has_file: boolean;
        created_at: string;
      }>
    >('/api/studio/audio/history'),
  studioAudioFileUrl: (audioId: string) => `${API_BASE}/api/studio/audio/${audioId}/file`,

  // Document Intelligence
  askDocuments: (question: string, documentIds: string[], model?: string) =>
    request<{ answer: string; model: string; sources: string[] }>('/api/studio/documents/ask', {
      method: 'POST',
      body: JSON.stringify({ question, document_ids: documentIds, model }),
    }),
};
