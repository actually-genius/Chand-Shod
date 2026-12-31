export interface RectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export type PopoverAlign = 'start' | 'end' | 'left' | 'right';
export type TextDir = 'ltr' | 'rtl';

export interface PopoverPlacement {
  top: number;
  left: number;
  width: number;
  side: 'bottom' | 'top';
  maxHeight: number;
}

export interface ComputePopoverPlacementInput {
  triggerRect: RectLike;
  viewport: ViewportSize;
  desiredWidth: number;
  estimatedHeight: number;
  measuredHeight?: number;
  maxPopoverHeight?: number;
  align?: PopoverAlign;
  dir?: TextDir;
  gap?: number;
  viewportMargin?: number;
}

export function resolveHorizontalAlign(
  align: PopoverAlign = 'start',
  dir: TextDir = 'ltr',
): 'left' | 'right' {
  if (align === 'left' || align === 'right') return align;
  if (dir === 'rtl') {
    return align === 'start' ? 'right' : 'left';
  }
  return align === 'start' ? 'left' : 'right';
}

export function computePopoverPlacement({
  triggerRect,
  viewport,
  desiredWidth,
  estimatedHeight,
  measuredHeight,
  maxPopoverHeight = 288,
  align = 'start',
  dir = 'ltr',
  gap = 6,
  viewportMargin = 12,
}: ComputePopoverPlacementInput): PopoverPlacement | null {
  if (
    (triggerRect.width === 0 && triggerRect.height === 0) ||
    triggerRect.bottom < 0 ||
    triggerRect.top > viewport.height ||
    triggerRect.right < 0 ||
    triggerRect.left > viewport.width
  ) {
    return null;
  }

  const maxWidth = Math.max(120, viewport.width - viewportMargin * 2);
  const width = Math.min(Math.max(120, desiredWidth), maxWidth);

  const spaceBelow = Math.max(0, viewport.height - triggerRect.bottom - gap - viewportMargin);
  const spaceAbove = Math.max(0, triggerRect.top - gap - viewportMargin);

  const referenceHeight = measuredHeight ?? estimatedHeight;
  const side: 'bottom' | 'top' =
    spaceBelow >= referenceHeight || spaceBelow >= spaceAbove ? 'bottom' : 'top';

  const availableSpace = side === 'bottom' ? spaceBelow : spaceAbove;
  const maxHeight = Math.min(maxPopoverHeight, Math.max(120, availableSpace));
  const effectiveHeight = Math.min(referenceHeight, maxHeight);

  const top =
    side === 'bottom'
      ? Math.max(
          viewportMargin,
          Math.min(triggerRect.bottom + gap, viewport.height - effectiveHeight - viewportMargin),
        )
      : Math.max(viewportMargin, triggerRect.top - effectiveHeight - gap);

  const physicalAlign = resolveHorizontalAlign(align, dir);
  const rawLeft = physicalAlign === 'right' ? triggerRect.right - width : triggerRect.left;
  const maxLeft = Math.max(viewportMargin, viewport.width - width - viewportMargin);
  const left = Math.max(viewportMargin, Math.min(rawLeft, maxLeft));

  return { top, left, width, side, maxHeight };
}

export interface OptionLike {
  label: string;
  description?: string;
  keywords?: string;
  disabled?: boolean;
}

export function findFirstEnabledIndex(options: readonly OptionLike[]): number {
  return options.findIndex((option) => !option.disabled);
}

export function findLastEnabledIndex(options: readonly OptionLike[]): number {
  for (let i = options.length - 1; i >= 0; i -= 1) {
    if (!options[i]?.disabled) return i;
  }
  return -1;
}

export function findNextEnabledIndex(
  options: readonly OptionLike[],
  currentIndex: number,
  delta: 1 | -1,
): number {
  const len = options.length;
  if (len === 0) return -1;

  const start = currentIndex < 0 || currentIndex >= len ? (delta === 1 ? -1 : len) : currentIndex;
  for (let step = 1; step <= len; step += 1) {
    const idx = (start + delta * step + len) % len;
    if (!options[idx]?.disabled) return idx;
  }
  return -1;
}

function optionMatchesPrefix(option: OptionLike, needle: string): boolean {
  if (option.label.trim().toLowerCase().startsWith(needle)) return true;
  if (option.description && option.description.trim().toLowerCase().startsWith(needle)) return true;
  if (option.keywords) {
    const tokens = option.keywords.trim().toLowerCase().split(/\s+/);
    if (tokens.some((token) => token.startsWith(needle))) return true;
  }
  return false;
}

export function findTypeaheadMatch(
  options: readonly OptionLike[],
  query: string,
  currentIndex: number,
): number {
  const normalized = query.trim().toLowerCase();
  if (!normalized || options.length === 0) return -1;

  const isRepeatedSingleChar =
    normalized.length > 1 && normalized.split('').every((ch) => ch === normalized[0]);
  const needle = isRepeatedSingleChar ? normalized[0] : normalized;
  const startIndex = isRepeatedSingleChar
    ? (Math.max(0, currentIndex) + 1) % options.length
    : Math.max(0, currentIndex);

  for (let offset = 0; offset < options.length; offset += 1) {
    const idx = (startIndex + offset) % options.length;
    const option = options[idx];
    if (!option || option.disabled) continue;
    if (optionMatchesPrefix(option, needle)) {
      return idx;
    }
  }
  return -1;
}

export function filterSelectOptions<T extends OptionLike>(
  options: readonly T[],
  query: string,
): T[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...options];
  const terms = normalized.split(/\s+/).filter(Boolean);
  return options.filter((option) => {
    const haystack = `${option.label} ${option.description ?? ''} ${option.keywords ?? ''}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: fine)').matches;
}

export function getDocumentDir(): TextDir {
  if (typeof document === 'undefined') return 'ltr';
  return document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr';
}
