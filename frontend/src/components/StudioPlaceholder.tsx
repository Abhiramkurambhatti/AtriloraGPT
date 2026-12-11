import React from 'react';
import {
  ArrowLeft,
  FileText,
  Film,
  FolderHeart,
  Image as ImageIcon,
  Mic,
  Sparkles,
} from 'lucide-react';
import type { WorkspaceMode } from '../types';

interface StudioPlaceholderProps {
  mode: WorkspaceMode;
  onBackToDashboard: () => void;
  onOpenChat: () => void;
}

const STUDIO_META: Record<
  string,
  {
    title: string;
    phase: string;
    description: string;
    icon: React.ReactNode;
    capabilities: string[];
    providerNote: string;
  }
> = {
  image_studio: {
    title: 'AI Image Studio',
    phase: 'Phase 5',
    description:
      'Generate images from text prompts, edit uploaded images with natural language, remove or replace backgrounds, upscale, and compare before/after results.',
    icon: <ImageIcon className="w-6 h-6 text-[#C8A878]" />,
    capabilities: [
      'Text-to-image generation & variations',
      'Natural-language image editing & object removal',
      'Background removal & replacement',
      'Marketing creatives, logos, banners & product photography',
    ],
    providerNote: 'Requires dedicated image provider adapter (e.g., OpenAI Images API) in Phase 5.',
  },
  video_studio: {
    title: 'AI Video Studio',
    phase: 'Phase 6',
    description:
      'Generate videos from text or images, run asynchronous FFmpeg trimming/cropping/compression jobs, extract audio, and generate subtitles.',
    icon: <Film className="w-6 h-6 text-[#C8A878]" />,
    capabilities: [
      'Text-to-video & image-to-video generation',
      'FFmpeg deterministic trimming, cropping & compression',
      'Video summarization, transcription & subtitle generation',
      'Async background job queue with progress tracking',
    ],
    providerNote: 'Requires FFmpeg + Redis/Celery + configurable video provider in Phase 6.',
  },
  audio_studio: {
    title: 'AI Audio Studio',
    phase: 'Phase 7',
    description:
      'Transcribe speech to text, synthesize natural voiceovers, translate audio, reduce noise, and convert formats.',
    icon: <Mic className="w-6 h-6 text-[#C8A878]" />,
    capabilities: [
      'Multilingual speech-to-text transcription',
      'Text-to-speech & voiceover generation',
      'Noise reduction & audio format conversion',
      'Extract audio from video & generate subtitles',
    ],
    providerNote: 'Requires dedicated STT/TTS provider adapters in Phase 7.',
  },
  documents: {
    title: 'Document & File Intelligence',
    phase: 'Phase 8',
    description:
      'Upload PDFs, DOCX, Markdown, CSV, Excel spreadsheets, and ZIP archives for table extraction, summarization, and pgvector RAG Q&A.',
    icon: <FileText className="w-6 h-6 text-[#C8A878]" />,
    capabilities: [
      'PDF, DOCX, TXT, Markdown analysis & Q&A',
      'CSV & XLSX spreadsheet summarization & table extraction',
      'Multi-document comparison & search',
      'pgvector Retrieval-Augmented Generation (RAG)',
    ],
    providerNote: 'Requires PyMuPDF, python-docx, pandas & embedding provider in Phase 8.',
  },
  saved_media: {
    title: 'Saved Media Library',
    phase: 'Phase 9',
    description:
      'Browse, preview, download, and manage your private generated images, videos, audio tracks, and uploaded documents.',
    icon: <FolderHeart className="w-6 h-6 text-[#C8A878]" />,
    capabilities: [
      'Private per-user media gallery with signed URLs',
      'Filter by images, videos, audio, and documents',
      'Original vs edited comparison & one-click download',
      'S3-compatible or local object storage management',
    ],
    providerNote: 'Media history & object storage management will be wired in Phase 9.',
  },
};

export const StudioPlaceholder: React.FC<StudioPlaceholderProps> = ({
  mode,
  onBackToDashboard,
  onOpenChat,
}) => {
  const meta = STUDIO_META[mode] || STUDIO_META.image_studio;

  return (
    <div className="h-full overflow-y-auto flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              {meta.icon}
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-[#B89660] dark:text-[#C8A878]">
                <Sparkles className="w-3 h-3" />
                {meta.phase} Roadmap
              </span>
              <h2 className="text-xl font-semibold text-neutral-900 dark:text-ivory">
                {meta.title}
              </h2>
            </div>
          </div>
        </div>

        <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
          {meta.description}
        </p>

        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Planned Capabilities
          </div>
          <ul className="space-y-2">
            {meta.capabilities.map((cap) => (
              <li
                key={cap}
                className="flex items-center gap-2.5 text-sm text-neutral-700 dark:text-neutral-300"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#C8A878] shrink-0" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-4 py-3 text-xs text-neutral-600 dark:text-neutral-400">
          {meta.providerNote}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900 text-xs font-medium hover:opacity-90"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </button>
          <button
            type="button"
            onClick={onOpenChat}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            Open AI Chat
          </button>
        </div>
      </div>
    </div>
  );
};
