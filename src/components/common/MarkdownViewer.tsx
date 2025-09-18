import React, { useMemo, useEffect, useRef } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import mermaid from 'mermaid';
import './MarkdownViewer.css';

interface Props {
  markdown?: string;
  loading: boolean;
  error?: string;
  onRetry?: () => void;
  title?: string;
}

// Renders markdown (already fence-extracted) into sanitized HTML.
export const MarkdownViewer: React.FC<Props> = ({ markdown, loading, error, onRetry, title }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  // Developer test snippet (not executed):
  // const demo = `# Mixed Content\n\nSome intro text.\n\n\n\n\n\n\n\n\n\n\n\n`;

  // Configure marked to keep mermaid code fences identifiable
  const html = useMemo(() => {
    if (!markdown) return '';
    try {
      const renderer = new marked.Renderer();
      // Preserve default code rendering but ensure mermaid blocks have a stable class
      const origCode = renderer.code.bind(renderer);
      renderer.code = (code, infostring, escaped) => {
        const lang = (infostring || '').trim().toLowerCase();
        if (lang === 'mermaid') {
          // We render a placeholder pre/code which we'll replace post-sanitization
            return `<pre class="mermaid-fence"><code class="language-mermaid">${code.replace(/</g,'&lt;').replace(/>/g,'&gt;')}</code></pre>`;
        }
        return origCode(code, infostring, escaped);
      };
      const rendered = marked.parse(markdown, { async: false, renderer });
      return DOMPurify.sanitize(rendered as string, { USE_PROFILES: { html: true } });
    } catch (e) {
      console.warn('Markdown render failed, falling back to plain text', e);
      return `<pre>${markdown.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]!) )}</pre>`;
    }
  }, [markdown]);

  // Initialize mermaid once
  useEffect(() => {
    try {
      mermaid.initialize({ startOnLoad: false, securityLevel: 'loose', theme: 'default' });
    } catch {/* ignore */}
  }, []);

  // After HTML injected, find mermaid fences and render them
  useEffect(() => {
    if (!containerRef.current) return;
    const blocks = containerRef.current.querySelectorAll('pre.mermaid-fence code.language-mermaid');
    if (blocks.length === 0) return;
    blocks.forEach(async (codeEl, idx) => {
      const raw = codeEl.textContent || '';
      const parentPre = codeEl.closest('pre');
      if (!parentPre) return;
      // Skip if already rendered
      if (parentPre.getAttribute('data-rendered') === 'true') return;
      const id = `md-mermaid-${Date.now()}-${idx}`;
      try {
        const { svg } = await mermaid.render(id, raw);
        const wrapper = document.createElement('div');
        wrapper.className = 'markdown-mermaid-wrapper';
        wrapper.innerHTML = svg; // svg comes from mermaid
        parentPre.replaceWith(wrapper);
      } catch (err) {
        // Show the error inline but keep original code for reference
        const errorDiv = document.createElement('div');
        errorDiv.className = 'markdown-mermaid-error';
        errorDiv.innerHTML = `<strong>Mermaid render error:</strong> ${(err as Error).message}`;
        parentPre.parentElement?.insertBefore(errorDiv, parentPre);
        parentPre.setAttribute('data-rendered', 'true');
      }
    });
  }, [html]);

  if (loading) {
    return (
      <div className="markdown-viewer loading">
        <div className="skeleton-line" style={{ width: '60%' }} />
        <div className="skeleton-line" style={{ width: '90%' }} />
        <div className="skeleton-line" style={{ width: '75%' }} />
      </div>
    );
  }
  if (error) {
    return (
      <div className="markdown-viewer error">
        <p role="alert">{error}</p>
        {onRetry && <button onClick={onRetry}>Retry</button>}
      </div>
    );
  }

  if (!markdown) return <div className="markdown-viewer empty">No content yet.</div>;

  return (
    <div className="markdown-viewer">
      {title && <h3>{title}</h3>}
      <div ref={containerRef} className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
};

export default MarkdownViewer;