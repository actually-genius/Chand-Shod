import { describe, expect, test } from 'bun:test';
import {
  computePopoverPlacement,
  filterSelectOptions,
  findFirstEnabledIndex,
  findLastEnabledIndex,
  findNextEnabledIndex,
  findTypeaheadMatch,
  resolveHorizontalAlign,
} from '../web/src/components/ui/popover-utils';

describe('resolveHorizontalAlign', () => {
  test('maps logical start/end alignment across LTR and RTL', () => {
    expect(resolveHorizontalAlign('start', 'ltr')).toBe('left');
    expect(resolveHorizontalAlign('end', 'ltr')).toBe('right');
    expect(resolveHorizontalAlign('start', 'rtl')).toBe('right');
    expect(resolveHorizontalAlign('end', 'rtl')).toBe('left');
    expect(resolveHorizontalAlign('left', 'rtl')).toBe('left');
    expect(resolveHorizontalAlign('right', 'ltr')).toBe('right');
  });
});

describe('computePopoverPlacement', () => {
  test('returns null when trigger is hidden (0x0) or scrolled offscreen', () => {
    expect(
      computePopoverPlacement({
        triggerRect: { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 },
        viewport: { width: 1280, height: 800 },
        desiredWidth: 220,
        estimatedHeight: 180,
      }),
    ).toBeNull();

    expect(
      computePopoverPlacement({
        triggerRect: { top: -80, bottom: -36, left: 20, right: 180, width: 160, height: 44 },
        viewport: { width: 1280, height: 800 },
        desiredWidth: 220,
        estimatedHeight: 180,
      }),
    ).toBeNull();
  });

  test('opens below when space fits, and flips above when near bottom edge', () => {
    const below = computePopoverPlacement({
      triggerRect: { top: 120, bottom: 164, left: 100, right: 300, width: 200, height: 44 },
      viewport: { width: 1280, height: 800 },
      desiredWidth: 200,
      estimatedHeight: 200,
    });
    expect(below).not.toBeNull();
    expect(below?.side).toBe('bottom');
    expect(below?.top).toBe(170);
    expect(below?.left).toBe(100);

    const flipped = computePopoverPlacement({
      triggerRect: { top: 700, bottom: 744, left: 100, right: 300, width: 200, height: 44 },
      viewport: { width: 1280, height: 800 },
      desiredWidth: 200,
      estimatedHeight: 200,
    });
    expect(flipped).not.toBeNull();
    expect(flipped?.side).toBe('top');
    expect(flipped?.top).toBe(494);
  });

  test('clamps width and horizontal position inside narrow mobile viewports', () => {
    const mobile = computePopoverPlacement({
      triggerRect: { top: 200, bottom: 244, left: 260, right: 365, width: 105, height: 44 },
      viewport: { width: 375, height: 667 },
      desiredWidth: 420,
      estimatedHeight: 180,
      align: 'start',
      dir: 'ltr',
    });
    expect(mobile).not.toBeNull();
    expect(mobile?.width).toBe(351);
    expect(mobile?.left).toBe(12);
  });

  test('mirrors start/end alignment cleanly in RTL without overflowing edges', () => {
    const rtlStart = computePopoverPlacement({
      triggerRect: { top: 100, bottom: 144, left: 600, right: 680, width: 80, height: 44 },
      viewport: { width: 1280, height: 800 },
      desiredWidth: 220,
      estimatedHeight: 180,
      align: 'start',
      dir: 'rtl',
    });
    expect(rtlStart?.left).toBe(460);

    const rtlEnd = computePopoverPlacement({
      triggerRect: { top: 100, bottom: 144, left: 16, right: 60, width: 44, height: 44 },
      viewport: { width: 390, height: 844 },
      desiredWidth: 268,
      estimatedHeight: 200,
      align: 'end',
      dir: 'rtl',
    });
    expect(rtlEnd?.left).toBe(16);
  });
});

describe('select option navigation, typeahead, and bilingual search', () => {
  const options = [
    { label: 'USD', description: 'US Dollar', keywords: 'USD US Dollar دلار آمریکا' },
    { label: 'USDT', description: 'Tether', keywords: 'USDT Tether تتر', disabled: true },
    { label: 'SEKEE', description: 'Emami Coin', keywords: 'SEKEE Emami Coin سکه امامی' },
    { label: 'SOL', description: 'Solana', keywords: 'SOL Solana سولانا' },
    { label: 'GERAM18', description: '18K Gold Gram', keywords: 'GERAM18 18K Gold طلا ۱۸ عیار' },
    { label: 'BTC', description: 'Bitcoin', keywords: 'BTC Bitcoin بیت کوین', disabled: true },
  ];

  test('finds first and last enabled indices', () => {
    expect(findFirstEnabledIndex(options)).toBe(0);
    expect(findLastEnabledIndex(options)).toBe(4);
    expect(findFirstEnabledIndex([{ label: 'Only', disabled: true }])).toBe(-1);
  });

  test('steps forward and backward skipping disabled options and wrapping', () => {
    expect(findNextEnabledIndex(options, 0, 1)).toBe(2);
    expect(findNextEnabledIndex(options, 4, 1)).toBe(0);
    expect(findNextEnabledIndex(options, 0, -1)).toBe(4);
    expect(findNextEnabledIndex(options, 2, -1)).toBe(0);
  });

  test('matches English codes, Persian keywords, and skips disabled items', () => {
    expect(findTypeaheadMatch(options, 'ger', 0)).toBe(4);
    expect(findTypeaheadMatch(options, 'usdt', 0)).toBe(-1);
    expect(findTypeaheadMatch(options, 'سکه', 0)).toBe(2);
  });

  test('cycles through matching options on repeated single-letter presses', () => {
    const first = findTypeaheadMatch(options, 's', 0);
    expect(first).toBe(2);
    const second = findTypeaheadMatch(options, 'ss', first);
    expect(second).toBe(3);
    const wrapped = findTypeaheadMatch(options, 'sss', second);
    expect(wrapped).toBe(2);
  });

  test('filters options across English ticker, description, and Persian keywords', () => {
    expect(filterSelectOptions(options, '').length).toBe(options.length);
    expect(filterSelectOptions(options, 'emami').map((o) => o.label)).toEqual(['SEKEE']);
    expect(filterSelectOptions(options, 'طلا ۱۸').map((o) => o.label)).toEqual(['GERAM18']);
    expect(filterSelectOptions(options, 'دلار').map((o) => o.label)).toEqual(['USD']);
    expect(filterSelectOptions(options, 'nonexistent')).toEqual([]);
  });
});
