import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  Film,
  Loader2,
  Mic,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import { api } from '../services/api';

interface VideoAudioStudioViewProps {
  studio: 'video' | 'audio';
  onNotifyError: (msg: string) => void;
}

export const VideoAudioStudioView: React.FC<VideoAudioStudioViewProps> = ({
  studio,
  onNotifyError,
}) => {
  const [caps, setCaps] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);

  // Video state
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoFileId, setVideoFileId] = useState<string | null>(null);
  const [videoFileName, setVideoFileName] = useState('');
  const [videoOp, setVideoOp] = useState<'trim' | 'compress' | 'extract_audio'>('trim');
  const [startSec, setStartSec] = useState(0);
  const [durationSec, setDurationSec] = useState(10);
  const [jobStatus, setJobStatus] = useState<{ id: string; status: string; progress: number } | null>(
    null
  );
  const [videoHistory, setVideoHistory] = useState<
    Array<{ id: string; prompt: string; operation: string; status: string; has_file: boolean; created_at: string }>
  >([]);

  // Audio state
  const [audioFileId, setAudioFileId] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState('');
  const [ttsText, setTtsText] = useState('');
  const [ttsVoice, setTtsVoice] = useState('alloy');
  const [convertFmt, setConvertFmt] = useState<'mp3' | 'wav' | 'ogg' | 'm4a'>('mp3');
  const [audioHistory, setAudioHistory] = useState<
    Array<{
      id: string;
      prompt: string;
      operation: string;
      transcript: string;
      has_file: boolean;
      created_at: string;
    }>
  >([]);

  const loadAll = async () => {
    try {
      const c = await api.getStudioCapabilities();
      setCaps(c);
      if (studio === 'video') {
        setVideoHistory(await api.listVideoHistory());
      } else {
        setAudioHistory(await api.listAudioHistory());
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, [studio]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const up = await api.uploadMediaFile(file);
      if (studio === 'video') {
        setVideoFileId(up.id);
        setVideoFileName(up.original_filename);
      } else {
        setAudioFileId(up.id);
        setAudioFileName(up.original_filename);
      }
    } catch (err: any) {
      onNotifyError(err?.message || 'Upload failed.');
    } finally {
      e.target.value = '';
    }
  };

  const handleVideoProcess = async () => {
    if (!videoFileId) {
      onNotifyError('Please upload a video file first.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.processVideo({
        source_file_id: videoFileId,
        operation: videoOp,
        start_seconds: startSec,
        duration_seconds: durationSec,
      });
      setJobStatus({ id: res.job_id, status: res.status, progress: 10 });
      const poll = setInterval(async () => {
        try {
          const j = await api.getVideoJob(res.job_id);
          setJobStatus({ id: j.id, status: j.status, progress: j.progress });
          if (j.status === 'completed' || j.status === 'failed') {
            clearInterval(poll);
            setLoading(false);
            if (j.status === 'failed' && j.error_message) onNotifyError(j.error_message);
            loadAll();
          }
        } catch {
          clearInterval(poll);
          setLoading(false);
        }
      }, 1500);
    } catch (err: any) {
      onNotifyError(err?.message || 'Video processing failed.');
      setLoading(false);
    }
  };

  const handleVideoGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoPrompt.trim()) return;
    setLoading(true);
    try {
      await api.generateVideo(videoPrompt.trim());
      setVideoPrompt('');
      await loadAll();
    } catch (err: any) {
      onNotifyError(err?.message || 'Video generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleTranscribe = async () => {
    if (!audioFileId) {
      onNotifyError('Upload an audio or video file first.');
      return;
    }
    setLoading(true);
    try {
      await api.transcribeAudio(audioFileId);
      await loadAll();
    } catch (err: any) {
      onNotifyError(err?.message || 'Transcription failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleTTS = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ttsText.trim()) return;
    setLoading(true);
    try {
      await api.textToSpeech(ttsText.trim(), ttsVoice);
      setTtsText('');
      await loadAll();
    } catch (err: any) {
      onNotifyError(err?.message || 'Text-to-speech failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleConvertAudio = async () => {
    if (!audioFileId) {
      onNotifyError('Upload an audio or video file first.');
      return;
    }
    setLoading(true);
    try {
      await api.convertAudio(audioFileId, convertFmt);
      await loadAll();
    } catch (err: any) {
      onNotifyError(err?.message || 'Audio conversion failed.');
    } finally {
      setLoading(false);
    }
  };

  if (studio === 'video') {
    return (
      <div className="h-full overflow-y-auto p-4 sm:p-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <div>
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Film className="w-5 h-5 text-[#C8A878]" />
              AI Video Studio
            </h2>
            <p className="text-xs text-neutral-500">
              FFmpeg deterministic processing (trim, compress, extract audio) & configurable AI video generation.
            </p>
          </div>

          {(!caps.video_ffmpeg || !caps.video_generation) && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Status: FFmpeg ({caps.video_ffmpeg ? 'Ready' : 'Not installed'}) • AI Video Provider (
                {caps.video_generation ? 'Configured' : 'Set VIDEO_PROVIDER_BASE_URL & VIDEO_PROVIDER_API_KEY'}).
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-semibold">FFmpeg Video Processing</h3>
              <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium">
                <Upload className="w-3.5 h-3.5" />
                <span>{videoFileName || 'Upload Video (MP4, MOV, WEBM)'}</span>
                <input
                  type="file"
                  accept=".mp4,.mov,.webm"
                  onChange={handleUpload}
                  className="hidden"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                {(['trim', 'compress', 'extract_audio'] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setVideoOp(op)}
                    className={`py-2 px-2 rounded-lg text-xs border ${
                      videoOp === op
                        ? 'border-[#C8A878] bg-[#C8A878]/15 font-medium'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    {op.replace('_', ' ')}
                  </button>
                ))}
              </div>

              {videoOp === 'trim' && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-neutral-500 mb-1">Start (sec)</label>
                    <input
                      type="number"
                      min={0}
                      value={startSec}
                      onChange={(e) => setStartSec(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-500 mb-1">Duration (sec)</label>
                    <input
                      type="number"
                      min={1}
                      value={durationSec}
                      onChange={(e) => setDurationSec(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={loading || !videoFileId}
                onClick={handleVideoProcess}
                className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium disabled:opacity-40"
              >
                {loading ? 'Processing...' : 'Run FFmpeg Job'}
              </button>

              {jobStatus && (
                <div className="text-xs px-3 py-2 rounded-lg bg-neutral-100 dark:bg-obsidian">
                  Job {jobStatus.id.slice(0, 8)}: <strong>{jobStatus.status}</strong> ({jobStatus.progress}%)
                </div>
              )}
            </div>

            <form
              onSubmit={handleVideoGenerate}
              className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4 flex flex-col"
            >
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C8A878]" />
                AI Video Generation
              </h3>
              <textarea
                rows={4}
                value={videoPrompt}
                onChange={(e) => setVideoPrompt(e.target.value)}
                placeholder="Describe a short marketing video or scene..."
                className="w-full flex-1 p-3 rounded-xl text-sm bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !videoPrompt.trim()}
                className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium disabled:opacity-40"
              >
                Generate Video
              </button>
            </form>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Video History
            </h3>
            {videoHistory.length === 0 ? (
              <div className="text-xs text-neutral-500 py-6 text-center bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl">
                No video jobs yet.
              </div>
            ) : (
              <div className="space-y-2">
                {videoHistory.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between px-4 py-3 rounded-xl bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 text-xs"
                  >
                    <div>
                      <div className="font-medium">{v.prompt}</div>
                      <div className="text-[11px] text-neutral-500">
                        {v.operation} • {v.status}
                      </div>
                    </div>
                    {v.has_file && (
                      <button
                        type="button"
                        onClick={() =>
                          api.downloadAuthenticatedFile(
                            api.studioVideoFileUrl(v.id),
                            `atrilora-video-${v.id}.${v.operation === 'extract_audio' ? 'mp3' : 'mp4'}`
                          )
                        }
                        className="inline-flex items-center gap-1 text-[#B89660] dark:text-[#C8A878] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Mic className="w-5 h-5 text-[#C8A878]" />
            AI Audio Studio
          </h2>
          <p className="text-xs text-neutral-500">
            Speech-to-text transcription, text-to-speech voiceovers, and FFmpeg format conversion.
          </p>
        </div>

        {!caps.audio_stt_tts && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              STT/TTS provider is not configured. Set <code>AUDIO_PROVIDER_API_KEY</code> or{' '}
              <code>OPENAI_API_KEY</code> in <code>backend/.env</code>.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Speech-to-Text & Format Conversion */}
          <div className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold">Transcribe & Convert Audio</h3>
            <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium">
              <Upload className="w-3.5 h-3.5" />
              <span>{audioFileName || 'Upload Audio/Video (MP3, WAV, M4A, MP4)'}</span>
              <input
                type="file"
                accept=".mp3,.wav,.m4a,.aac,.ogg,.mp4,.mov,.webm"
                onChange={handleUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              disabled={loading || !audioFileId}
              onClick={handleTranscribe}
              className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium disabled:opacity-40"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Transcribe Speech to Text'}
            </button>

            <div className="flex items-center gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <select
                value={convertFmt}
                onChange={(e) => setConvertFmt(e.target.value as any)}
                className="px-3 py-2 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
              >
                <option value="mp3">MP3</option>
                <option value="wav">WAV</option>
                <option value="ogg">OGG</option>
                <option value="m4a">M4A</option>
              </select>
              <button
                type="button"
                disabled={loading || !audioFileId}
                onClick={handleConvertAudio}
                className="flex-1 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium disabled:opacity-40"
              >
                Convert Format (FFmpeg)
              </button>
            </div>
          </div>

          {/* Text-to-Speech */}
          <form
            onSubmit={handleTTS}
            className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#C8A878]" />
              Text-to-Speech Voiceover
            </h3>
            <textarea
              rows={4}
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              placeholder="Enter text to synthesize into natural speech..."
              className="w-full p-3 rounded-xl text-sm bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 focus:outline-none"
            />
            <div className="flex items-center gap-3">
              <select
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
                className="px-3 py-2 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
              >
                {['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'].map((v) => (
                  <option key={v} value={v}>
                    Voice: {v}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={loading || !ttsText.trim()}
                className="flex-1 py-2.5 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium disabled:opacity-40"
              >
                Generate Voiceover
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Audio History
          </h3>
          {audioHistory.length === 0 ? (
            <div className="text-xs text-neutral-500 py-6 text-center bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl">
              No audio transcriptions or voiceovers yet.
            </div>
          ) : (
            <div className="space-y-2">
              {audioHistory.map((a) => (
                <div
                  key={a.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase text-[#C8A878]">{a.operation}</span>
                    {a.has_file && (
                      <button
                        type="button"
                        onClick={() =>
                          api.downloadAuthenticatedFile(
                            api.studioAudioFileUrl(a.id),
                            `atrilora-audio-${a.id}.mp3`
                          )
                        }
                        className="inline-flex items-center gap-1 text-[#B89660] dark:text-[#C8A878] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    )}
                  </div>
                  {a.transcript && <p className="text-neutral-700 dark:text-neutral-300">{a.transcript}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
