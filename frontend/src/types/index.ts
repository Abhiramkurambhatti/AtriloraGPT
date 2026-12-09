export type WorkspaceMode = 'chat' | 'workspace' | 'problem_solving';

export type ChatMode =
  | 'auto'
  | 'chat'
  | 'coding'
  | 'debugging'
  | 'problem_solving'
  | 'reasoning'
  | 'code_review';

export interface User {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export interface AIModelInfo {
  id: string;
  name: string;
  provider: string;
  specialty: string;
  description: string;
  context_length?: number | null;
  is_free: boolean;
  is_available: boolean;
  is_featured: boolean;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  model?: string | null;
  token_count: number;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  model: string;
  mode: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail extends ConversationSummary {
  system_prompt?: string | null;
  messages: Message[];
}

export interface Attachment {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  extracted_text: string;
  created_at: string;
}

export interface UserSettings {
  default_model: string;
  theme: 'dark' | 'light';
  system_instructions: string;
  temperature: number;
  max_tokens: number;
}

export interface ModelUsageRow {
  model: string;
  requests: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface UsageSummary {
  total_requests: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  total_tokens: number;
  per_model: ModelUsageRow[];
  recent_logs: Array<{
    id: string;
    endpoint: string;
    model: string;
    total_tokens: number;
    created_at: string;
  }>;
}

export type CodeAction =
  | 'generate'
  | 'explain'
  | 'debug'
  | 'fix'
  | 'optimize'
  | 'refactor'
  | 'test'
  | 'review'
  | 'convert'
  | 'explain_error';
