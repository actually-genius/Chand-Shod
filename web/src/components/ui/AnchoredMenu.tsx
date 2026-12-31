import {
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import {
  computePopoverPlacement,
  getDocumentDir,
  type PopoverAlign,
  type PopoverPlacement,
  prefersReducedMotion,
} from './popover-utils';

const emptySubscribe = () => () => {};

export interface AnchoredMenuTriggerProps {
  ref: RefObject<HTMLButtonElement | null>;
  onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  'aria-haspopup': 'menu';
  'aria-expanded': boolean;
}

export interface AnchoredMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ariaLabel: string;
  align?: PopoverAlign;
  menuWidthPx?: number;
  menuHeightEstimatePx?: number;
  maxMenuHeightPx?: number;
  stopPropagation?: boolean;
  trigger: (props: AnchoredMenuTriggerProps) => ReactNode;
  children: ReactNode;
}

export function AnchoredMenu({
  open,
  onOpenChange,
  ariaLabel,
  align = 'end',
  menuWidthPx = 220,
  menuHeightEstimatePx = 180,
  maxMenuHeightPx = 320,
  stopPropagation = false,
  trigger,
  children,
}: AnchoredMenuProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const next = computePopoverPlacement({
      triggerRect: rect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      desiredWidth: menuWidthPx,
      estimatedHeight: menuHeightEstimatePx,
      measuredHeight: menuRef.current?.offsetHeight,
      maxPopoverHeight: maxMenuHeightPx,
      align,
      dir: getDocumentDir(),
    });

    if (!next) {
      onOpenChange(false);
      return;
    }

    setPlacement(next);
  }, [align, maxMenuHeightPx, menuHeightEstimatePx, menuWidthPx, onOpenChange]);

  useLayoutEffect(() => {
    if (!open || !isMounted) return;
    const rafId = requestAnimationFrame(() => updatePosition());

    function handleScroll(event: Event) {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) {
        return;
      }
      updatePosition();
    }

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, isMounted, updatePosition]);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      onOpenChange(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, onOpenChange]);

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      onOpenChange(false);
      return;
    }

    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }

    event.preventDefault();
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled]):not([aria-disabled="true"])',
      ) ?? [],
    );
    if (items.length === 0) return;

    let nextItem: HTMLElement | undefined;
    if (event.key === 'Home') {
      nextItem = items[0];
    } else if (event.key === 'End') {
      nextItem = items[items.length - 1];
    } else {
      const currentIdx = items.indexOf(document.activeElement as HTMLElement);
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const nextIdx =
        currentIdx < 0
          ? delta === 1
            ? 0
            : items.length - 1
          : (currentIdx + delta + items.length) % items.length;
      nextItem = items[nextIdx];
    }

    if (nextItem) {
      nextItem.focus({ preventScroll: true });
      nextItem.scrollIntoView({
        block: 'nearest',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }
  }

  function handleTriggerClick(event: ReactMouseEvent<HTMLButtonElement>) {
    if (stopPropagation) {
      event.stopPropagation();
    }
    if (!open) {
      const next = computePopoverPlacement({
        triggerRect: event.currentTarget.getBoundingClientRect(),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        desiredWidth: menuWidthPx,
        estimatedHeight: menuHeightEstimatePx,
        maxPopoverHeight: maxMenuHeightPx,
        align,
        dir: getDocumentDir(),
      });
      if (next) {
        setPlacement(next);
      }
    }
    onOpenChange(!open);
  }

  const dir = isMounted ? getDocumentDir() : 'ltr';

  return (
    <div
      className="relative inline-flex items-center"
      onClick={stopPropagation ? (event) => event.stopPropagation() : undefined}
    >
      {trigger({
        ref: triggerRef,
        onClick: handleTriggerClick,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
      })}

      {open &&
        isMounted &&
        placement &&
        createPortal(
          <div
            ref={menuRef}
            dir={dir}
            role="menu"
            data-anchored-menu="true"
            data-side={placement.side}
            aria-label={ariaLabel}
            onKeyDown={handleMenuKeyDown}
            style={{
              position: 'fixed',
              top: placement.top,
              left: placement.left,
              width: placement.width,
              maxHeight: placement.maxHeight,
              zIndex: 80,
            }}
            onClick={stopPropagation ? (event) => event.stopPropagation() : undefined}
            className="cs-popover-surface cs-popover-scroll overflow-y-auto rounded-2xl p-1.5 flex flex-col gap-0.5"
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
}

export interface AnchoredMenuItemProps {
  icon?: ReactNode;
  tone?: 'default' | 'accent' | 'danger';
  disabled?: boolean;
  href?: string;
  onClick?: () => void;
  children: ReactNode;
}

export function AnchoredMenuItem({
  icon,
  tone = 'default',
  disabled = false,
  href,
  onClick,
  children,
}: AnchoredMenuItemProps) {
  const toneClasses =
    tone === 'danger'
      ? 'text-[var(--down)] hover:bg-[var(--down-soft)] focus-visible:bg-[var(--down-soft)]'
      : tone === 'accent'
        ? 'text-[var(--accent)] hover:bg-[var(--accent-soft)] focus-visible:bg-[var(--accent-soft)]'
        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)]';

  const baseClasses = `w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-start transition-colors select-none ${
    disabled ? 'opacity-45 cursor-not-allowed' : `${toneClasses} cursor-pointer`
  }`;

  if (href && !disabled) {
    return (
      <a href={href} role="menuitem" onClick={onClick} className={`${baseClasses} no-underline`}>
        {icon && (
          <span className="shrink-0 flex items-center" aria-hidden="true">
            {icon}
          </span>
        )}
        <span className="truncate">{children}</span>
      </a>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={baseClasses}
    >
      {icon && (
        <span className="shrink-0 flex items-center" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="truncate">{children}</span>
    </button>
  );
}
