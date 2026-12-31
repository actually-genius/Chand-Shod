import { Check, ChevronDown, Search, X } from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import {
  computePopoverPlacement,
  filterSelectOptions,
  findFirstEnabledIndex,
  findLastEnabledIndex,
  findNextEnabledIndex,
  findTypeaheadMatch,
  getDocumentDir,
  isFinePointer,
  type PopoverAlign,
  type PopoverPlacement,
  prefersReducedMotion,
} from './popover-utils';

const emptySubscribe = () => () => {};

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  triggerLabel?: string;
  description?: string;
  keywords?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  id?: string;
  name?: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  variant?: 'field' | 'filter' | 'compact';
  align?: PopoverAlign;
  minMenuWidthPx?: number;
  maxMenuHeightPx?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  className?: string;
}

export function Select<T extends string = string>({
  id,
  name,
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  disabled = false,
  ariaLabel,
  ariaLabelledBy,
  variant = 'field',
  align = 'start',
  minMenuWidthPx,
  maxMenuHeightPx = 300,
  searchable = false,
  searchPlaceholder = 'Search...',
  emptyMessage = 'No matches found',
  className = '',
}: SelectProps<T>) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const generatedId = useId();
  const triggerId = id ?? `cs-select-${generatedId}`;
  const listboxId = `${triggerId}-listbox`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const suppressNextClickRef = useRef(false);
  const typeaheadRef = useRef<{ query: string; timer: ReturnType<typeof setTimeout> | null }>({
    query: '',
    timer: null,
  });

  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredOptions = useMemo(
    () => (searchable ? filterSelectOptions(options, searchQuery) : options),
    [options, searchable, searchQuery],
  );

  const selectedIndex = useMemo(
    () => options.findIndex((option) => option.value === value),
    [options, value],
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const estimatedMenuHeight = useMemo(() => {
    const searchHeaderHeight = searchable ? 52 : 0;
    const rowHeight = options.some((o) => o.description) ? 52 : 42;
    return Math.min(maxMenuHeightPx, Math.max(64, filteredOptions.length * rowHeight + 16 + searchHeaderHeight));
  }, [filteredOptions.length, maxMenuHeightPx, options, searchable]);

  const getDesiredWidth = useCallback(
    (triggerWidth: number) => {
      const floor = minMenuWidthPx ?? (variant === 'filter' ? 196 : variant === 'compact' ? 176 : 168);
      return Math.max(triggerWidth, floor);
    },
    [minMenuWidthPx, variant],
  );

  const scrollOptionIntoView = useCallback((index: number, instant = false) => {
    const el = optionRefs.current[index];
    if (!el) return;
    el.scrollIntoView({
      block: 'nearest',
      behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, []);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setSearchQuery('');
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const next = computePopoverPlacement({
      triggerRect: rect,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      desiredWidth: getDesiredWidth(rect.width),
      estimatedHeight: estimatedMenuHeight,
      measuredHeight: popoverRef.current?.offsetHeight,
      maxPopoverHeight: maxMenuHeightPx,
      align,
      dir: getDocumentDir(),
    });

    if (!next) {
      closeMenu(false);
      return;
    }

    setPlacement(next);
  }, [align, closeMenu, estimatedMenuHeight, getDesiredWidth, maxMenuHeightPx]);

  const openMenu = useCallback(
    (initialIndex?: number) => {
      if (disabled || options.length === 0) return;
      const triggerEl = triggerRef.current;
      if (!triggerEl) return;

      const rect = triggerEl.getBoundingClientRect();
      const next = computePopoverPlacement({
        triggerRect: rect,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        desiredWidth: getDesiredWidth(rect.width),
        estimatedHeight: estimatedMenuHeight,
        maxPopoverHeight: maxMenuHeightPx,
        align,
        dir: getDocumentDir(),
      });
      if (!next) return;

      const resolvedIndex =
        initialIndex !== undefined && initialIndex >= 0 && !options[initialIndex]?.disabled
          ? initialIndex
          : selectedIndex >= 0 && !options[selectedIndex]?.disabled
            ? selectedIndex
            : findFirstEnabledIndex(options);

      setSearchQuery('');
      setPlacement(next);
      setActiveIndex(resolvedIndex);
      setOpen(true);
    },
    [align, disabled, estimatedMenuHeight, getDesiredWidth, maxMenuHeightPx, options, selectedIndex],
  );

  const commitFilteredIndex = useCallback(
    (index: number) => {
      const target = filteredOptions[index];
      if (!target || target.disabled) return;
      if (target.value !== value) {
        onChange(target.value);
      }
      closeMenu(true);
    },
    [closeMenu, filteredOptions, onChange, value],
  );

  // Focus inline search input on fine-pointer (desktop) devices when opening searchable selects.
  useEffect(() => {
    if (!open || !searchable) return;
    if (!isFinePointer()) return;
    const rafId = requestAnimationFrame(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(rafId);
  }, [open, searchable]);

  // Keep activeIndex valid whenever filtered options change during search.
  useEffect(() => {
    if (!open || !searchable) return;
    if (filteredOptions.length === 0) {
      setActiveIndex(-1);
      return;
    }
    const matchingSelected = filteredOptions.findIndex((o) => o.value === value && !o.disabled);
    if (searchQuery.trim() === '' && matchingSelected >= 0) {
      setActiveIndex(matchingSelected);
    } else {
      setActiveIndex(findFirstEnabledIndex(filteredOptions));
    }
  }, [filteredOptions, open, searchQuery, searchable, value]);

  useLayoutEffect(() => {
    if (!open || !isMounted) return;
    const rafId = requestAnimationFrame(() => {
      updatePosition();
      if (activeIndex >= 0) {
        scrollOptionIntoView(activeIndex, true);
      }
    });

    function handleScroll(event: Event) {
      if (event.target instanceof Node && popoverRef.current?.contains(event.target)) {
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
  }, [open, isMounted, updatePosition, activeIndex, scrollOptionIntoView]);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
    }

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleEscape, true);
    };
  }, [open, closeMenu]);

  useEffect(() => {
    const typeahead = typeaheadRef.current;
    return () => {
      if (typeahead.timer) {
        clearTimeout(typeahead.timer);
      }
    };
  }, []);

  function handleTriggerClick(event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (disabled) return;
    if (suppressNextClickRef.current && event.detail === 0) {
      suppressNextClickRef.current = false;
      return;
    }
    suppressNextClickRef.current = false;
    if (open) {
      closeMenu(false);
    } else {
      openMenu();
    }
  }

  function handleListNavigationKey(event: ReactKeyboardEvent<HTMLElement>): boolean {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = findNextEnabledIndex(filteredOptions, activeIndex, delta);
      if (nextIdx >= 0) {
        setActiveIndex(nextIdx);
        scrollOptionIntoView(nextIdx);
      }
      return true;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      const firstIdx = findFirstEnabledIndex(filteredOptions);
      if (firstIdx >= 0) {
        setActiveIndex(firstIdx);
        scrollOptionIntoView(firstIdx);
      }
      return true;
    }

    if (event.key === 'End') {
      event.preventDefault();
      const lastIdx = findLastEnabledIndex(filteredOptions);
      if (lastIdx >= 0) {
        setActiveIndex(lastIdx);
        scrollOptionIntoView(lastIdx);
      }
      return true;
    }

    return false;
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    if (event.key === 'Tab') {
      if (open) closeMenu(false);
      return;
    }

    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(false);
      }
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      if (!open) {
        const startIndex = selectedIndex >= 0 ? selectedIndex : delta === 1 ? -1 : options.length;
        const nextIdx =
          selectedIndex >= 0 && !options[selectedIndex]?.disabled
            ? selectedIndex
            : findNextEnabledIndex(options, startIndex, delta);
        openMenu(nextIdx);
      } else {
        handleListNavigationKey(event);
      }
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const targetIdx =
        event.key === 'Home' ? findFirstEnabledIndex(filteredOptions) : findLastEnabledIndex(filteredOptions);
      if (targetIdx >= 0) {
        if (!open) {
          openMenu(targetIdx);
        } else {
          setActiveIndex(targetIdx);
          scrollOptionIntoView(targetIdx);
        }
      }
      return;
    }

    if (event.key === 'Enter' || (event.key === ' ' && !typeaheadRef.current.query)) {
      event.preventDefault();
      event.stopPropagation();
      suppressNextClickRef.current = true;
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 50);
      if (!open) {
        openMenu();
      } else if (activeIndex >= 0) {
        commitFilteredIndex(activeIndex);
      } else {
        closeMenu(false);
      }
      return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (typeaheadRef.current.timer) {
        clearTimeout(typeaheadRef.current.timer);
      }
      const nextQuery = typeaheadRef.current.query + event.key;
      typeaheadRef.current.query = nextQuery;
      typeaheadRef.current.timer = setTimeout(() => {
        typeaheadRef.current.query = '';
        typeaheadRef.current.timer = null;
      }, 500);

      const pool = open ? filteredOptions : options;
      const baseIndex = open ? activeIndex : selectedIndex;
      const matchIdx = findTypeaheadMatch(pool, nextQuery, baseIndex);
      if (matchIdx >= 0) {
        if (open) {
          setActiveIndex(matchIdx);
          scrollOptionIntoView(matchIdx);
        } else {
          const matched = pool[matchIdx];
          if (matched && !matched.disabled && matched.value !== value) {
            onChange(matched.value);
          }
        }
      }
    }
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Tab') {
      closeMenu(false);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (searchQuery) {
        setSearchQuery('');
      } else {
        closeMenu(true);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (activeIndex >= 0) {
        commitFilteredIndex(activeIndex);
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      handleListNavigationKey(event);
    }
  }

  const activeOptionId =
    open && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined;

  const triggerVariantClasses =
    variant === 'compact'
      ? 'min-h-[36px] sm:min-h-[32px] px-2.5 py-1 rounded-lg bg-[var(--bg-canvas)] text-[11px] font-semibold'
      : variant === 'filter'
        ? 'min-h-[40px] sm:min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] text-xs font-semibold'
        : 'w-full min-h-[44px] px-3 py-2 rounded-xl bg-[var(--bg-canvas)] text-xs font-semibold';

  const triggerDisplay = selectedOption
    ? (selectedOption.triggerLabel ?? selectedOption.label)
    : placeholder;

  const dir = isMounted ? getDocumentDir() : 'ltr';

  return (
    <>
      {name && <input type="hidden" name={name} value={value} />}

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center justify-between gap-2 border text-start transition-colors ${triggerVariantClasses} ${
          disabled
            ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] opacity-55 cursor-not-allowed'
            : open
              ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20 text-[var(--text-primary)] cursor-pointer'
              : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]/50 text-[var(--text-primary)] cursor-pointer'
        } ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {selectedOption?.icon && (
            <span className="shrink-0 flex items-center text-[var(--text-secondary)]" aria-hidden="true">
              {selectedOption.icon}
            </span>
          )}
          <span
            className={`truncate ${
              selectedOption ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {triggerDisplay}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--accent)]' : ''
          }`}
        />
      </button>

      {open &&
        isMounted &&
        placement &&
        createPortal(
          <div
            ref={popoverRef}
            dir={dir}
            data-side={placement.side}
            style={{
              position: 'fixed',
              top: placement.top,
              left: placement.left,
              width: placement.width,
              maxHeight: placement.maxHeight,
              zIndex: 80,
            }}
            onClick={(event) => event.stopPropagation()}
            className="cs-popover-surface rounded-2xl flex flex-col overflow-hidden"
          >
            {searchable && (
              <div className="p-2 pb-1.5 border-b border-[var(--border-subtle)] shrink-0">
                <div className="relative flex items-center">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute start-2.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    aria-controls={listboxId}
                    aria-activedescendant={activeOptionId}
                    className="w-full min-h-[36px] ps-8 pe-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Clear search"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      className="absolute end-1.5 w-6 h-6 rounded-lg inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              aria-labelledby={ariaLabelledBy}
              className="cs-popover-scroll overflow-y-auto p-1.5 flex flex-col gap-0.5 flex-1 min-h-0"
            >
              {filteredOptions.length === 0 ? (
                <div className="py-6 px-3 text-center text-xs text-[var(--text-secondary)]">
                  {emptyMessage}
                </div>
              ) : (
                filteredOptions.map((option, index) => {
                  const isSelected = option.value === value;
                  const isActive = index === activeIndex;
                  return (
                    <div
                      key={option.value}
                      ref={(node) => {
                        optionRefs.current[index] = node;
                      }}
                      id={`${listboxId}-option-${index}`}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      onMouseDown={(event) => {
                        event.preventDefault();
                      }}
                      onMouseEnter={() => {
                        if (!option.disabled) {
                          setActiveIndex(index);
                        }
                      }}
                      onClick={() => {
                        if (!option.disabled) {
                          commitFilteredIndex(index);
                        }
                      }}
                      className={`w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-start transition-colors select-none ${
                        option.disabled
                          ? 'opacity-45 cursor-not-allowed text-[var(--text-secondary)]'
                          : isSelected && isActive
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] cursor-pointer'
                            : isActive
                              ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer'
                              : isSelected
                                ? 'bg-[var(--accent-soft)]/75 text-[var(--text-primary)] cursor-pointer'
                                : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 flex-1">
                        {option.icon && (
                          <span
                            className={`shrink-0 flex items-center ${
                              isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                            }`}
                            aria-hidden="true"
                          >
                            {option.icon}
                          </span>
                        )}
                        <span className="flex flex-col min-w-0">
                          <span className="text-xs font-semibold leading-snug truncate">
                            {option.label}
                          </span>
                          {option.description && (
                            <span className="text-[11px] font-normal text-[var(--text-secondary)] leading-snug truncate">
                              {option.description}
                            </span>
                          )}
                        </span>
                      </span>

                      <span
                        className="w-4 h-4 shrink-0 flex items-center justify-center"
                        aria-hidden="true"
                      >
                        {isSelected && <Check className="w-4 h-4 text-[var(--accent)]" />}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
