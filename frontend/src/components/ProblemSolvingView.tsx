import React, { useState } from 'react';
import { BrainCircuit, Loader2, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ProblemSolvingViewProps {
  selectedModel: string;
  onOpenInWorkspace: (code: string, language: string) => void;
  onNotifyError: (msg: string) => void;
}

const SAMPLE_PROBLEMS = [
  'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.',
  'Design an LRU Cache with O(1) time complexity for both get(key) and put(key, value).',
  'Given an m x n 2D binary grid representing a map of 1s (land) and 0s (water), return the number of islands.',
];

export const ProblemSolvingView: React.FC<ProblemSolvingViewProps> = ({
  selectedModel,
  onOpenInWorkspace,
  onNotifyError,
}) => {
  const [problem, setProblem] = useState('');
  const [language, setLanguage] = useState('python');
  const [difficulty, setDifficulty] = useState('Medium');
  const [loading, setLoading] = useState(false);
  const [solution, setSolution] = useState('');

  const handleSolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problem.trim() || loading) return;
    setLoading(true);
    try {
      const res = await api.solveProblem({
        problem: problem.trim(),
        language,
        difficulty,
        model: selectedModel,
      });
      setSolution(res.result);
    } catch (err: any) {
      onNotifyError(err?.message || 'Failed to solve problem.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-ivory flex items-center gap-2">
              <BrainCircuit className="w-5 h-5" />
              <span>Problem-Solving & DSA Mode</span>
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Structured breakdown: brute-force, optimal algorithm, complexity analysis, edge cases, and working code.
            </p>
          </div>
          <span className="text-[11px] font-mono text-neutral-400">
            Model: {selectedModel}
          </span>
        </div>

        <form
          onSubmit={handleSolve}
          className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-charcoal p-4 space-y-3 shadow-sm"
        >
          <textarea
            rows={4}
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            placeholder="Paste a LeetCode, Codeforces, or system interview problem statement..."
            className="w-full bg-transparent text-sm text-neutral-900 dark:text-ivory placeholder:text-neutral-400 outline-none resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
              >
                {['python', 'cpp', 'java', 'typescript', 'javascript', 'go', 'rust'].map(
                  (l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  )
                )}
              </select>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg text-xs bg-neutral-100 dark:bg-obsidian border border-neutral-200 dark:border-neutral-800"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
                <option value="Competitive">Competitive</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={!problem.trim() || loading}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-ivory text-ivory dark:text-obsidian text-xs font-medium hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Solve Problem</span>
                </>
              )}
            </button>
          </div>
        </form>

        {!solution && !loading && (
          <div className="space-y-2">
            <div className="text-xs font-medium text-neutral-500">
              Try a sample challenge:
            </div>
            <div className="grid grid-cols-1 gap-2">
              {SAMPLE_PROBLEMS.map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setProblem(sample)}
                  className="text-left p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/60 dark:bg-charcoal/60 hover:border-neutral-400 text-xs text-neutral-700 dark:text-neutral-300 transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        )}

        {solution && (
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-charcoal p-5 sm:p-6">
            <MarkdownRenderer
              content={solution}
              onOpenInWorkspace={onOpenInWorkspace}
            />
          </div>
        )}
      </div>
    </div>
  );
};
