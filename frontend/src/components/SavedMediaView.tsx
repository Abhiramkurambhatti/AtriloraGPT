import React, { useEffect, useState } from 'react';
import { Download, FolderHeart, Trash2 } from 'lucide-react';
import { api } from '../services/api';

interface SavedMediaViewProps {
  onNotifyError: (msg: string) => void;
}

export const SavedMediaView: React.FC<SavedMediaViewProps> = ({ onNotifyError }) => {
  const [filter, setFilter] = useState<string>('all');
  const [files, setFiles] = useState<
    Array<{
      id: string;
      original_filename: string;
      media_type: string;
      size_bytes: number;
      created_at: string;
    }>
  >([]);

  const loadFiles = async () => {
    try {
      const list = await api.listMediaFiles(filter === 'all' ? undefined : filter);
      setFiles(list);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to load media library.');
    }
  };

  useEffect(() => {
    loadFiles();
  }, [filter]);

  const handleDelete = async (id: string) => {
    try {
      await api.deleteMediaFile(id);
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } catch (err: any) {
      onNotifyError(err?.message || 'Delete failed.');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <FolderHeart className="w-5 h-5 text-[#C8A878]" />
              Saved Media & Files
            </h2>
            <p className="text-xs text-neutral-500">
              Your private uploaded images, videos, audio, documents, and code archives.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'image', 'video', 'audio', 'document', 'spreadsheet', 'code', 'archive'].map(
              (t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilter(t)}
                  className={`px-2.5 py-1 rounded-lg text-xs capitalize border ${
                    filter === t
                      ? 'bg-neutral-900 text-ivory dark:bg-ivory dark:text-neutral-900 border-transparent'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-500'
                  }`}
                >
                  {t}
                </button>
              )
            )}
          </div>
        </div>

        {files.length === 0 ? (
          <div className="text-xs text-neutral-500 py-12 text-center bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 rounded-2xl">
            No files found in this category.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {files.map((f) => (
              <div
                key={f.id}
                className="p-4 rounded-xl bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#C8A878] font-semibold">
                    {f.media_type}
                  </div>
                  <div className="text-sm font-medium truncate mt-0.5">{f.original_filename}</div>
                  <div className="text-[11px] text-neutral-500 mt-0.5">
                    {(f.size_bytes / 1024).toFixed(1)} KB •{' '}
                    {new Date(f.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      api.downloadAuthenticatedFile(
                        api.mediaFileDownloadUrl(f.id),
                        f.original_filename
                      )
                    }
                    className="inline-flex items-center gap-1 text-[#B89660] dark:text-[#C8A878] hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(f.id)}
                    className="p-1 rounded hover:bg-red-500/15 text-neutral-400 hover:text-red-500"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
