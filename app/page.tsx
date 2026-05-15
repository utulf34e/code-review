'use client';

import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Meta {
  title: string;
  url: string;
  kind: string;
  files: number;
  totalBytes: number;
  truncated: boolean;
}

const SAMPLES = [
  'github.com/vercel/next.js/pull/72000',
  'github.com/anthropics/anthropic-sdk-python',
  'github.com/sindresorhus/p-limit/blob/main/index.js',
];

export default function Home() {
  const [url, setUrl] = useState('');
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const outputRef = useRef<HTMLDivElement | null>(null);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (running) {
      startTimeRef.current = Date.now();
      timerRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 200);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [running]);

  useEffect(() => {
    if (outputRef.current && running) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output, running]);

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!url.trim() || running) return;

    setError(null);
    setOutput('');
    setMeta(null);
    setStage(null);
    setElapsed(0);
    setRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(t || `HTTP ${res.status}`);
      }
      if (!res.body) throw new Error('No response body');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split('\n\n');
        buf = events.pop() ?? '';
        for (const block of events) {
          const event = parseSse(block);
          if (!event) continue;
          if (event.event === 'status') setStage(event.data.stage);
          else if (event.event === 'meta') setMeta(event.data);
          else if (event.event === 'chunk') setOutput((prev) => prev + event.data.text);
          else if (event.event === 'error') setError(event.data.message);
          else if (event.event === 'done') setStage('done');
        }
      }
    } catch (e: any) {
      if (e.name !== 'AbortError') setError(e.message ?? 'Request failed');
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  function abort() {
    abortRef.current?.abort();
    setRunning(false);
    setStage(null);
  }

  return (
    <main className="min-h-screen flex flex-col">
      <Header />

      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-12">
        <Hero />

        <form onSubmit={handleSubmit} className="mt-10 sm:mt-14">
          <label className="block">
            <span className="text-xs uppercase tracking-widest text-ash mb-2 block">
              [01] paste github url
            </span>
            <div className="flex flex-col sm:flex-row gap-0 sm:gap-0 border-3 border-bone bg-slab focus-within:shadow-brut transition-shadow">
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="github.com/owner/repo  ·  /pull/123  ·  /blob/main/file.ts"
                disabled={running}
                className="flex-1 bg-transparent px-4 py-4 sm:py-5 text-base sm:text-lg outline-none placeholder:text-ash/60 font-mono"
                spellCheck={false}
                autoFocus
              />
              {!running ? (
                <button
                  type="submit"
                  className="px-6 sm:px-8 py-4 sm:py-5 bg-acid text-ink font-bold uppercase tracking-widest border-t-3 sm:border-t-0 sm:border-l-3 border-bone hover:bg-bone active:translate-y-[1px] transition-all whitespace-nowrap"
                >
                  ▸ Review
                </button>
              ) : (
                <button
                  type="button"
                  onClick={abort}
                  className="px-6 sm:px-8 py-4 sm:py-5 bg-blood text-bone font-bold uppercase tracking-widest border-t-3 sm:border-t-0 sm:border-l-3 border-bone hover:bg-bone hover:text-blood transition-colors whitespace-nowrap"
                >
                  ◼ Abort
                </button>
              )}
            </div>
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-ash uppercase tracking-widest">try:</span>
            {SAMPLES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => !running && setUrl(s)}
                className="px-2 py-1 border border-wire text-ash hover:border-acid hover:text-acid transition-colors"
              >
                {s.replace('github.com/', '')}
              </button>
            ))}
          </div>
        </form>

        <StatusBar
          running={running}
          stage={stage}
          elapsed={elapsed}
          meta={meta}
          error={error}
        />

        <Output output={output} running={running} outputRef={outputRef} />

        {!output && !running && !error && <Empty />}
      </div>

      <Footer />
    </main>
  );
}

function parseSse(block: string): { event: string; data: any } | null {
  const lines = block.split('\n');
  let event = 'message';
  let dataLine = '';
  for (const line of lines) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLine = line.slice(5).trim();
  }
  if (!dataLine) return null;
  try {
    return { event, data: JSON.parse(dataLine) };
  } catch {
    return null;
  }
}

function Header() {
  return (
    <header className="border-b-3 border-bone bg-ink relative z-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
        <a href="/" className="flex items-center gap-3">
          <Logo />
          <span className="font-bold text-lg sm:text-xl tracking-tight">
            CODEREVIEW.AI
          </span>
        </a>
        <div className="hidden sm:flex items-center gap-6 text-xs uppercase tracking-widest text-ash">
          <span>v0.1 · MVP</span>
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-plasma animate-pulse" />
            online
          </span>
        </div>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <div className="w-8 h-8 sm:w-9 sm:h-9 grid place-items-center bg-acid text-ink font-black text-base sm:text-lg shadow-brut-sm shadow-bone">
      ▸
    </div>
  );
}

function Hero() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-end">
      <div className="sm:col-span-9">
        <div className="text-xs uppercase tracking-widest text-acid mb-3">
          // automated review terminal
        </div>
        <h1 className="text-4xl sm:text-6xl font-black uppercase leading-[0.95] tracking-tight">
          paste a repo.<br />
          <span className="text-acid">get the verdict.</span>
        </h1>
        <p className="mt-5 text-ash text-sm sm:text-base max-w-xl leading-relaxed">
          AI code review for any public GitHub URL. Security, performance, architecture.
          No login. No tracking. Brutally honest. Streams as it thinks.
        </p>
      </div>
      <div className="sm:col-span-3 hidden sm:block">
        <div className="border-3 border-bone p-4 bg-slab text-xs space-y-2">
          <div className="text-acid uppercase tracking-widest font-bold">accepts</div>
          <div className="text-ash">▸ /repo</div>
          <div className="text-ash">▸ /pull/N</div>
          <div className="text-ash">▸ /blob/...</div>
          <div className="text-ash">▸ /tree/...</div>
        </div>
      </div>
    </div>
  );
}

function StatusBar({
  running,
  stage,
  elapsed,
  meta,
  error,
}: {
  running: boolean;
  stage: string | null;
  elapsed: number;
  meta: Meta | null;
  error: string | null;
}) {
  if (!running && !meta && !error && elapsed === 0) return null;
  return (
    <div className="mt-6 border-3 border-wire bg-slab text-xs sm:text-sm font-mono">
      <div className="px-4 py-2.5 border-b-2 border-wire flex flex-wrap items-center gap-x-6 gap-y-1">
        <span className="flex items-center gap-2">
          <span
            className={`w-2 h-2 ${
              error
                ? 'bg-blood'
                : running
                ? 'bg-acid animate-pulse'
                : stage === 'done'
                ? 'bg-plasma'
                : 'bg-ash'
            }`}
          />
          <span className="uppercase tracking-widest text-ash">
            {error
              ? 'error'
              : running
              ? stage ?? 'starting'
              : stage === 'done'
              ? 'complete'
              : 'idle'}
          </span>
        </span>
        <span className="text-ash">
          <span className="text-acid">t</span>={elapsed}s
        </span>
        {meta && (
          <>
            <span className="text-ash">
              <span className="text-acid">files</span>={meta.files}
            </span>
            <span className="text-ash">
              <span className="text-acid">bytes</span>={meta.totalBytes.toLocaleString()}
            </span>
            {meta.truncated && (
              <span className="text-flare uppercase tracking-widest">truncated</span>
            )}
          </>
        )}
      </div>
      {meta && (
        <div className="px-4 py-2 text-ash border-b-2 border-wire">
          <span className="text-bone font-bold">{meta.title}</span>{' '}
          <a
            href={meta.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-plasma hover:underline ml-2"
          >
            ↗ open
          </a>
        </div>
      )}
      {error && (
        <div className="px-4 py-3 text-blood border-b-2 border-blood/30 bg-blood/5">
          ✕ {error}
        </div>
      )}
    </div>
  );
}

function Output({
  output,
  running,
  outputRef,
}: {
  output: string;
  running: boolean;
  outputRef: React.RefObject<HTMLDivElement>;
}) {
  if (!output && !running) return null;
  return (
    <div className="mt-6 border-3 border-bone bg-slab shadow-brut">
      <div className="px-4 py-2 bg-bone text-ink text-xs uppercase tracking-widest font-bold flex items-center justify-between">
        <span>// review.md</span>
        {output && !running && (
          <button
            onClick={() => navigator.clipboard.writeText(output)}
            className="hover:underline"
          >
            [copy]
          </button>
        )}
      </div>
      <div
        ref={outputRef}
        className="p-5 sm:p-7 max-h-[70vh] overflow-y-auto prose-brut text-sm sm:text-base"
      >
        {output ? (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{output}</ReactMarkdown>
        ) : (
          <div className="text-ash flex items-center gap-2">
            <span className="animate-blink">▌</span>
            warming up the model...
          </div>
        )}
        {running && output && (
          <span className="inline-block w-2.5 h-5 bg-acid align-middle animate-blink ml-1" />
        )}
      </div>
    </div>
  );
}

function Empty() {
  return (
    <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4">
      {[
        { n: '01', t: 'Security', d: 'SQL injection, XSS, secrets in code, auth bypass.' },
        { n: '02', t: 'Performance', d: 'N+1 queries, blocking I/O, memory leaks, hot paths.' },
        { n: '03', t: 'Architecture', d: 'Coupling, abstractions, error handling, testability.' },
      ].map((c) => (
        <div key={c.n} className="border-3 border-wire p-5 bg-slab hover:border-acid transition-colors">
          <div className="text-acid text-xs font-bold tracking-widest mb-2">[{c.n}]</div>
          <div className="font-bold text-lg uppercase mb-1">{c.t}</div>
          <div className="text-ash text-sm leading-relaxed">{c.d}</div>
        </div>
      ))}
    </div>
  );
}

function Footer() {
  return (
    <footer className="border-t-3 border-bone mt-12 bg-ink">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-ash">
        <div className="flex items-center gap-3">
          <span>// stateless. no db. no auth. no tracking.</span>
        </div>
        <div className="flex items-center gap-4">
          <span>powered by AI</span>
          <span className="text-bone">·</span>
          <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="hover:text-acid">
            source
          </a>
        </div>
      </div>
    </footer>
  );
}
