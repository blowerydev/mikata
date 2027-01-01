import { getCurrentScope, onCleanup, renderEffect, signal } from '@mikata/reactivity';
import { adoptElement } from '@mikata/runtime';
import { appendChildren, readContent } from '../../utils/append-children';
import { mergeClasses } from '../../utils/class-merge';
import { assignRef } from '../../utils/merge-refs';
import { useProps } from '../../theme/component-defaults';
import { Loader } from '../Loader';
import type { DropzoneErrorCode, DropzoneProps, FileRejection } from './Dropzone.types';
import './Dropzone.css';

function createUploadIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of [
    ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
    ['polyline', { points: '17 8 12 3 7 8' }],
    ['line', { x1: '12', x2: '12', y1: '3', y2: '15' }],
  ] as const) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
  }
  return svg;
}

function matchesAccept(file: File, accept: string[] | undefined): boolean {
  if (!accept || accept.length === 0) return true;
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return accept.some((rule) => {
    const r = rule.trim().toLowerCase();
    if (!r) return true;
    if (r.startsWith('.')) return name.endsWith(r);
    if (r.endsWith('/*')) return mime.startsWith(r.slice(0, -1));
    return mime === r;
  });
}

export function Dropzone(userProps: DropzoneProps): HTMLElement {
  const props = useProps<DropzoneProps>('Dropzone', userProps);
  const [dragState, setDragState] = signal<'idle' | 'accept' | 'reject'>('idle');
  let inputEl: HTMLInputElement | null = null;
  let dragDepth = 0;

  const isBlocked = () => !!props.disabled || !!props.loading;

  const processFiles = (rawFiles: File[]) => {
    if (isBlocked() || rawFiles.length === 0) return;
    const multiple = props.multiple ?? true;
    const maxFiles = props.maxFiles ?? (multiple ? undefined : 1);
    const accept = props.accept;
    const maxSize = props.maxSize;

    const accepted: File[] = [];
    const rejected: FileRejection[] = [];

    for (const file of rawFiles) {
      const errors: DropzoneErrorCode[] = [];
      if (!matchesAccept(file, accept)) errors.push('file-invalid-type');
      if (maxSize != null && file.size > maxSize) errors.push('file-too-large');
      if (maxFiles != null && accepted.length >= maxFiles) errors.push('too-many-files');

      if (errors.length > 0) rejected.push({ file, errors });
      else accepted.push(file);
    }

    if (accepted.length > 0) props.onDrop(accepted);
    if (rejected.length > 0) props.onReject?.(rejected);
  };

  return adoptElement<HTMLElement>('div', (root) => {
    root.setAttribute('role', 'button');
    renderEffect(() => {
      root.className = mergeClasses('mkt-dropzone', props.class, props.classNames?.root);
    });
    renderEffect(() => { root.dataset.state = dragState(); });
    renderEffect(() => {
      const disabled = !!props.disabled;
      const loading = !!props.loading;
      root.tabIndex = disabled || loading ? -1 : 0;
      if (disabled) {
        root.dataset.disabled = '';
        root.setAttribute('aria-disabled', 'true');
      } else {
        delete root.dataset.disabled;
        root.removeAttribute('aria-disabled');
      }
      if (loading) {
        root.dataset.loading = '';
        root.setAttribute('aria-busy', 'true');
      } else {
        delete root.dataset.loading;
        root.removeAttribute('aria-busy');
      }
    });
    renderEffect(() => {
      const label = props['aria-label'] ?? props.title ?? 'Drop files here or click to upload';
      root.setAttribute('aria-label', label);
    });

    adoptElement<HTMLInputElement>('input', (input) => {
      inputEl = input;
      input.type = 'file';
      input.className = 'mkt-dropzone__input';
      input.tabIndex = -1;
      input.setAttribute('aria-hidden', 'true');
      renderEffect(() => { input.multiple = props.multiple ?? true; });
      renderEffect(() => {
        if (props.accept?.length) input.accept = props.accept.join(',');
        else input.removeAttribute('accept');
      });
      renderEffect(() => { input.disabled = isBlocked(); });

      const onInputChange = () => {
        const files = input.files ? Array.from(input.files) : [];
        processFiles(files);
        input.value = '';
      };
      input.addEventListener('change', onInputChange);
      if (getCurrentScope()) {
        onCleanup(() => input.removeEventListener('change', onInputChange));
      }
    });

    adoptElement<HTMLDivElement>('div', (inner) => {
      renderEffect(() => {
        inner.className = mergeClasses('mkt-dropzone__inner', props.classNames?.inner);
      });
      const children = readContent(() => props.children);
      if (children != null && children !== '') {
        appendChildren(inner, children);
      } else {
        adoptElement<HTMLDivElement>('div', (iconWrap) => {
          renderEffect(() => {
            iconWrap.className = mergeClasses('mkt-dropzone__icon', props.classNames?.icon);
          });
          if (!iconWrap.firstChild) iconWrap.appendChild(createUploadIcon());
        });
        adoptElement<HTMLParagraphElement>('p', (titleEl) => {
          renderEffect(() => {
            titleEl.className = mergeClasses('mkt-dropzone__title', props.classNames?.title);
          });
          renderEffect(() => {
            titleEl.textContent = props.title ?? 'Drag files here or click to select';
          });
        });
        adoptElement<HTMLParagraphElement>('p', (descEl) => {
          renderEffect(() => {
            descEl.className = mergeClasses('mkt-dropzone__description', props.classNames?.description);
          });
          renderEffect(() => {
            const desc = props.description;
            descEl.textContent = desc ?? '';
            descEl.hidden = !desc;
          });
        });
      }
    });

    adoptElement<HTMLDivElement>('div', (loaderWrap) => {
      loaderWrap.className = 'mkt-dropzone__loader';
      renderEffect(() => {
        loaderWrap.replaceChildren();
        if (props.loading) loaderWrap.appendChild(Loader({ size: 'md' }));
        loaderWrap.hidden = !props.loading;
      });
    });

    const openPicker = () => {
      if (!isBlocked()) inputEl?.click();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPicker();
      }
    };
    const evaluateDrag = (e: DragEvent): 'accept' | 'reject' => {
      const items = e.dataTransfer?.items;
      if (!items || items.length === 0 || !props.accept?.length) return 'accept';
      for (const item of Array.from(items)) {
        if (item.kind !== 'file') continue;
        const fakeFile = { type: item.type, name: '' } as File;
        if (item.type && !matchesAccept(fakeFile, props.accept)) return 'reject';
      }
      return 'accept';
    };
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      if (isBlocked()) return;
      dragDepth++;
      setDragState(evaluateDrag(e));
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (isBlocked()) return;
      if (e.dataTransfer) e.dataTransfer.dropEffect = dragState() === 'reject' ? 'none' : 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setDragState('idle');
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepth = 0;
      setDragState('idle');
      if (isBlocked()) return;
      const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
      processFiles(files);
    };

    root.addEventListener('click', openPicker);
    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('dragenter', onDragEnter);
    root.addEventListener('dragover', onDragOver);
    root.addEventListener('dragleave', onDragLeave);
    root.addEventListener('drop', onDrop);

    if (getCurrentScope()) {
      onCleanup(() => {
        root.removeEventListener('click', openPicker);
        root.removeEventListener('keydown', onKeyDown);
        root.removeEventListener('dragenter', onDragEnter);
        root.removeEventListener('dragover', onDragOver);
        root.removeEventListener('dragleave', onDragLeave);
        root.removeEventListener('drop', onDrop);
      });
    }

    assignRef(props.ref, root);
  });
}
