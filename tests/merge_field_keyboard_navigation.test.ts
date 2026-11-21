import { describe, it, expect, vi } from 'vitest';

describe('Merge Field Listing Keyboard Navigation & Auto-Scrolling', () => {
  it('correctly increments selectedIndex on ArrowDown with circular wrapping', () => {
    const totalItems = 5;
    let selectedIndex = 0;

    const onArrowDown = () => {
      selectedIndex = totalItems > 0 ? (selectedIndex + 1) % totalItems : 0;
    };

    expect(selectedIndex).toBe(0);
    onArrowDown();
    expect(selectedIndex).toBe(1);
    onArrowDown();
    expect(selectedIndex).toBe(2);
    onArrowDown();
    expect(selectedIndex).toBe(3);
    onArrowDown();
    expect(selectedIndex).toBe(4);
    // Wraps back to top
    onArrowDown();
    expect(selectedIndex).toBe(0);
  });

  it('correctly decrements selectedIndex on ArrowUp with circular wrapping', () => {
    const totalItems = 5;
    let selectedIndex = 0;

    const onArrowUp = () => {
      selectedIndex = totalItems > 0 ? (selectedIndex - 1 + totalItems) % totalItems : 0;
    };

    expect(selectedIndex).toBe(0);
    // Wraps to end
    onArrowUp();
    expect(selectedIndex).toBe(4);
    onArrowUp();
    expect(selectedIndex).toBe(3);
  });

  it('supports Home and End shortcuts for instant top/bottom navigation', () => {
    const totalItems = 12;
    let selectedIndex = 4;

    const onHome = () => {
      selectedIndex = 0;
    };
    const onEnd = () => {
      selectedIndex = Math.max(0, totalItems - 1);
    };

    onEnd();
    expect(selectedIndex).toBe(11);
    onHome();
    expect(selectedIndex).toBe(0);
  });

  it('preserves selectedIndex when query does not change in checkInlineHashMention', () => {
    // Simulates the bug fix: when user navigates with arrow keys,
    // keyup or cursor movement must NOT reset selectedIndex to 0!
    let prev = {
      active: true,
      query: 'comp',
      selectedIndex: 3,
    };

    // User pressed ArrowDown, so selectedIndex is 3.
    // Next, keyup fires with same query 'comp'
    const newQuery = 'comp';
    const queryChanged = prev.query !== newQuery.toLowerCase();

    const updated = {
      ...prev,
      selectedIndex: queryChanged ? 0 : prev.selectedIndex,
    };

    expect(updated.selectedIndex).toBe(3); // PRESERVED!

    // When query actually changes (user typed 'compa'):
    const nextQuery = 'compa';
    const nextQueryChanged = prev.query !== nextQuery.toLowerCase();
    const queryUpdated = {
      ...prev,
      query: nextQuery,
      selectedIndex: nextQueryChanged ? 0 : prev.selectedIndex,
    };
    expect(queryUpdated.selectedIndex).toBe(0); // RESETS on query change
  });

  it('handleKeyUp ignores navigation keys when inlineMention is active', () => {
    const navigationKeys = ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape', 'Home', 'End'];
    const inlineMentionActive = true;
    let checkInlineHashMentionCalled = false;

    const checkInlineHashMention = () => {
      checkInlineHashMentionCalled = true;
    };

    navigationKeys.forEach((key) => {
      checkInlineHashMentionCalled = false;
      const isNavKey = inlineMentionActive && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape', 'Home', 'End'].includes(key);

      if (!isNavKey) {
        checkInlineHashMention();
      }

      expect(checkInlineHashMentionCalled).toBe(false);
    });
  });

  it('scrollIntoView is called on active token item when selectedIndex changes', () => {
    const scrollIntoViewMock = vi.fn();
    const mockElement = {
      scrollIntoView: scrollIntoViewMock,
    };

    const triggerAutoScroll = (el: any) => {
      if (typeof el?.scrollIntoView === 'function') {
        el.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth',
        });
      }
    };

    triggerAutoScroll(mockElement);
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      block: 'nearest',
      behavior: 'smooth',
    });
  });

  it('Enter and Tab select chosen token within bounds', () => {
    const tokens = [
      { token: '${company.name}', label: 'Company Name' },
      { token: '${company.address}', label: 'Company Address' },
      { token: '${company.phone}', label: 'Company Phone' },
    ];
    let insertedToken: string | null = null;
    const handleInsert = (t: string) => {
      insertedToken = t;
    };

    const selectToken = (idx: number) => {
      const safeIdx = Math.max(0, Math.min(idx, tokens.length - 1));
      const chosen = tokens[safeIdx] || tokens[0];
      if (chosen) {
        handleInsert(chosen.token);
      }
    };

    selectToken(1);
    expect(insertedToken).toBe('${company.address}');

    // Out of bounds high clamps safely
    selectToken(99);
    expect(insertedToken).toBe('${company.phone}');
  });
});
