export type WorkspaceMode =
  | 'dashboard'
  | 'chat'
  | 'workspace'
  | 'problem_solving'
  | 'image_studio'
  | 'video_studio'
  | 'audio_studio'
  | 'documents'
  | 'saved_media';

export type ChatMode =
  | 'auto'
  | 'chat'
  | 'coding'
  | 'debugging'
  | 'problem_solving'
  | 'reasoning'
  | 'code_review';

export interface UserProfile {
  full_name: string;
  avatar_url?: string | null;
  bio: string;
  preferred_language: string;
  preferred_model: string;
  response_style: 'concise' | 'balanced' | 'detailed' | 'technical' | string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url?: string | null;
  auth_provider: string;
  email_verified: boolean;
  role: string;
  last_login_at?: string | null;
  created_at: string;
  profile?: UserProfile | null;
}

export interface UserSession {
  id: string;
  user_agent: string;
  ip_address: string;
  remember_me: boolean;
  is_revoked: boolean;
  expires_at: string;
  last_active_at: string;
  created_at: string;
  is_current: boolean;
}

export interface AuthProviders {
  google_enabled: boolean;
  google_client_id?: string | null;
  email_verification_enabled: boolean;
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
  preferred_language: string;
  response_preferences: string;
  system_instructions: string;
  remember_model: boolean;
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

export interface DashboardMediaItem {
  id: string;
  title: string;
  subtitle: string;
  media_type: string;
  created_at: string;
}

export interface DashboardData {
  user: User;
  stats: {
    total_conversations: number;
    total_messages: number;
    total_files: number;
    total_images: number;
    total_videos: number;
    total_audio: number;
    total_tokens: number;
  };
  recent_conversations: ConversationSummary[];
  recent_images: DashboardMediaItem[];
  recent_videos: DashboardMediaItem[];
  recent_audio: DashboardMediaItem[];
  recent_documents: DashboardMediaItem[];
  capabilities: Record<string, boolean>;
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
