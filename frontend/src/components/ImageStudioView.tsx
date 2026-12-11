import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { api } from '../services/api';

interface ImageStudioViewProps {
  onNotifyError: (msg: string) => void;
}

interface ImageHistoryItem {
  id: string;
  prompt: string;
  operation: string;
  model: string;
  source_file_id?: string;
  created_at: string;
}

export const ImageStudioView: React.FC<ImageStudioViewProps> = ({ onNotifyError }) => {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [mode, setMode] = useState<'generate' | 'edit'>('edit');
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('');
  const [size, setSize] = useState('1024x1024');
  const [loading, setLoading] = useState(false);

  const [sourceFileId, setSourceFileId] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>('');
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [editedPreviewUrl, setEditedPreviewUrl] = useState<string | null>(null);
  const [latestImageId, setLatestImageId] = useState<string | null>(null);
  const [history, setHistory] = useState<ImageHistoryItem[]>([]);

  const loadData = async () => {
    try {
      const [caps, hist] = await Promise.all([
        api.getStudioCapabilities(),
        api.listImageHistory(),
      ]);
      setConfigured(Boolean(caps.image_studio));
      setHistory(hist);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadPreviewForImageId = async (imageId: string) => {
    try {
      const url = await api.fetchAuthenticatedBlobUrl(api.studioImageFileUrl(imageId));
      setEditedPreviewUrl(url);
      setLatestImageId(imageId);
    } catch {
      // ignore preview error
    }
  };

  const handleUploadSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await api.uploadMediaFile(file);
      setSourceFileId(uploaded.id);
      setSourceName(uploaded.original_filename);
      setEditedPreviewUrl(null);
      const preview = await api.fetchAuthenticatedBlobUrl(
        api.mediaFileDownloadUrl(uploaded.id)
      );
      setSourcePreviewUrl(preview);
    } catch (err: any) {
      onNotifyError(err?.message || 'Image upload failed.');
    } finally {
      e.target.value = '';
    }
  };

  const handleQuickTransform = async (
    operation: 'enhance' | 'grayscale' | 'rotate_90' | 'flip_horizontal' | 'crop_square'
  ) => {
    if (!sourceFileId) {
      onNotifyError('Please upload an image first.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.transformImage({ source_file_id: sourceFileId, operation });
      await loadPreviewForImageId(res.id);
      await loadData();
    } catch (err: any) {
      onNotifyError(err?.message || 'Image transform failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    try {
      if (mode === 'generate') {
        const res = await api.generateImage({
          prompt: prompt.trim(),
          operation: 'generate',
          size,
          style,
        });
        await loadPreviewForImageId(res.id);
      } else {
        if (!sourceFileId) {
          onNotifyError('Please upload a source image to edit.');
          setLoading(false);
          return;
        }
        const res = await api.editImage({
          source_file_id: sourceFileId,
          instruction: prompt.trim(),
          operation: 'edit',
          size,
        });
        await loadPreviewForImageId(res.id);
      }
      setPrompt('');
      await loadData();
    } catch (err: any) {
      onNotifyError(err?.message || 'Image operation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#C8A878]" />
              AI Image Studio
            </h2>
            <p className="text-xs text-neutral-500">
              Instant local edits (enhance, crop, rotate, grayscale) + AI generation & natural-language editing.
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-neutral-200/70 dark:bg-neutral-900 p-1 border border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                mode === 'edit'
                  ? 'bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900'
                  : 'text-neutral-500'
              }`}
            >
              Edit Uploaded Image
            </button>
            <button
              type="button"
              onClick={() => setMode('generate')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                mode === 'generate'
                  ? 'bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900'
                  : 'text-neutral-500'
              }`}
            >
              Generate Image
            </button>
          </div>
        </div>

        {configured === false && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Quick local edits (Enhance, Crop, Rotate, Flip, Grayscale) work right now. For AI prompt generation & natural-language editing, set{' '}
              <code>IMAGE_PROVIDER_API_KEY</code> or <code>OPENAI_API_KEY</code> on the backend.
            </span>
          </div>
        )}

        <div className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 space-y-4">
          {mode === 'edit' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-900">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{sourceName || 'Upload Image (PNG, JPG, WEBP)'}</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    onChange={handleUploadSource}
                    className="hidden"
                  />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'enhance', label: 'Enhance Quality' },
                      { id: 'crop_square', label: 'Crop 1:1' },
                      { id: 'rotate_90', label: 'Rotate 90°' },
                      { id: 'flip_horizontal', label: 'Flip' },
                      { id: 'grayscale', label: 'B&W' },
                    ] as const
                  ).map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      disabled={loading || !sourceFileId}
                      onClick={() => handleQuickTransform(op.id)}
                      className="text-[11px] px-2.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-[#C8A878] disabled:opacity-40"
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>

              {(sourcePreviewUrl || editedPreviewUrl) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {sourcePreviewUrl && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-neutral-500">Original</div>
                      <img
                        src={sourcePreviewUrl}
                        alt="Original"
                        className="w-full max-h-64 object-contain rounded-xl bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
                      />
                    </div>
                  )}
                  {editedPreviewUrl && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#C8A878]">Edited Result</span>
                        {latestImageId && (
                          <button
                            type="button"
                            onClick={() =>
                              api.downloadAuthenticatedFile(
                                api.studioImageFileUrl(latestImageId),
                                `edited-${latestImageId}.png`
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-[#B89660] dark:text-[#C8A878] hover:underline"
                          >
                            <Download className="w-3 h-3" /> Download
                          </button>
                        )}
                      </div>
                      <img
                        src={editedPreviewUrl}
                        alt="Edited"
                        className="w-full max-h-64 object-contain rounded-xl bg-neutral-100 dark:bg-obsidian border border-[#C8A878]/60"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'generate' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {['Minimalist Logo', 'Product Photography', 'Marketing Banner', 'Social Media Post'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setStyle(preset)}
                      className={`text-[11px] px-2.5 py-1 rounded-lg border ${
                        style === preset
                          ? 'border-[#C8A878] bg-[#C8A878]/15 text-[#B89660] dark:text-[#C8A878]'
                          : 'border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900'
                      }`}
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
              {editedPreviewUrl && (
                <img
                  src={editedPreviewUrl}
                  alt="Generated"
                  className="w-full max-h-72 object-contain rounded-xl bg-neutral-100 dark:bg-obsidian border border-[#C8A878]/60"
                />
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === 'generate'
                  ? 'Describe the image you want to generate...'
                  : 'Or enter an AI editing instruction (e.g., remove background and place on marble)...'
              }
              className="w-full p-3 rounded-xl text-sm bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:border-[#C8A878]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <select
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="text-xs px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
              >
                <option value="1024x1024">1024 × 1024 (Square)</option>
                <option value="1792x1024">1792 × 1024 (Landscape)</option>
                <option value="1024x1792">1024 × 1792 (Portrait)</option>
              </select>

              <button
                type="submit"
                disabled={loading || !prompt.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium disabled:opacity-40"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : mode === 'generate' ? (
                  <Sparkles className="w-4 h-4" />
                ) : (
                  <Wand2 className="w-4 h-4" />
                )}
                <span>{mode === 'generate' ? 'Generate' : 'Apply AI Edit'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Image History */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Your Image History
          </h3>
          {history.length === 0 ? (
            <div className="text-xs text-neutral-500 py-8 text-center bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl">
              No generated or edited images yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {history.map((img) => (
                <div
                  key={img.id}
                  className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="p-3 space-y-2 flex-1">
                    <div className="flex items-center justify-between text-[10px] text-neutral-500 uppercase">
                      <span>{img.operation}</span>
                      <span>{img.model}</span>
                    </div>
                    <p className="text-xs line-clamp-3">{img.prompt}</p>
                  </div>
                  <div className="px-3 py-2 border-t border-neutral-100 dark:border-neutral-800 flex justify-between items-center text-xs">
                    <button
                      type="button"
                      onClick={() => loadPreviewForImageId(img.id)}
                      className="text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-ivory"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        api.downloadAuthenticatedFile(
                          api.studioImageFileUrl(img.id),
                          `atrilora-${img.id}.png`
                        )
                      }
                      className="inline-flex items-center gap-1 text-[#B89660] dark:text-[#C8A878] hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
