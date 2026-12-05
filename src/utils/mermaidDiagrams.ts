// Mermaid uses these APIs on the Safari 15 build target.
import 'core-js/actual/array/at';
import 'core-js/actual/object/has-own';
import 'core-js/actual/string/at';
import 'core-js/actual/structured-clone';
import mermaid from 'mermaid';

const diagramCache = new Map<string, HTMLImageElement>();
let renderQueue = Promise.resolve();

async function renderDiagram(source: string, dark: boolean): Promise<HTMLImageElement> {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    htmlLabels: false,
    secure: [...(mermaid.mermaidAPI.defaultConfig.secure ?? []), 'htmlLabels', 'arrowMarkerAbsolute'],
    theme: dark ? 'dark' : 'neutral',
    fontFamily: 'system-ui, sans-serif',
  });

  const host = document.createElement('div');
  host.style.cssText = 'position: fixed; left: -10000px; top: 0; visibility: hidden;';
  document.body.appendChild(host);

  try {
    const { svg } = await mermaid.render('wisp-mermaid-svg', source, host);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    if (root.localName !== 'svg') throw new Error('Invalid Mermaid SVG');

    // Give the SVG intrinsic dimensions so it scales correctly as an image in WebKit.
    const [, , width, height] = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
    if (width > 0 && height > 0) {
      root.setAttribute('width', String(width));
      root.setAttribute('height', String(height));
    }

    const image = new Image();
    image.className = 'wisp-mermaid-diagram';
    image.alt = root.querySelector('title')?.textContent || 'Mermaid';
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(root))}`;
    await image.decode();
    return image;
  } finally {
    host.remove();
  }
}

function showDiagram(block: HTMLElement, image: HTMLImageElement): void {
  const content = block.querySelector('pre, img');
  if (content && content.getAttribute('src') !== image.src) {
    content.replaceWith(image.cloneNode());
  }
}

export async function renderMermaidDiagrams(
  blocks: NodeListOf<HTMLElement>,
  dark: boolean,
  signal?: AbortSignal
): Promise<void> {
  if (signal?.aborted) return;
  const jobs = [];
  for (const block of blocks) {
    const source = block.querySelector<HTMLButtonElement>('[data-copy-code]')?.dataset.copyCode;
    if (!source) continue;
    const key = `${dark}:${source}`;
    const cached = diagramCache.get(key);
    if (cached) {
      showDiagram(block, cached);
    } else {
      jobs.push({ block, key, source });
    }
  }
  if (jobs.length === 0) return;

  // Debounce new layouts in the live preview. Cached diagrams can appear immediately.
  if (signal) await new Promise((resolve) => setTimeout(resolve, 160));
  await document.fonts.ready;

  for (const { block, key, source } of jobs) {
    if (signal?.aborted) return;
    // Mermaid's configuration is global, so previews and exports share a render queue.
    const pending = renderQueue.then(async () => {
      if (signal?.aborted) return;
      const cached = diagramCache.get(key);
      if (cached) return cached;

      const image = await renderDiagram(decodeURIComponent(source), dark);
      const oldest = diagramCache.keys().next().value;
      if (diagramCache.size >= 24 && oldest) diagramCache.delete(oldest);
      diagramCache.set(key, image);
      return image;
    });
    renderQueue = pending.then(() => undefined, () => undefined);

    try {
      const diagram = await pending;
      if (diagram && !signal?.aborted) showDiagram(block, diagram);
    } catch {
      // Incomplete or unsupported diagrams remain copyable as source code.
    }
  }
}
