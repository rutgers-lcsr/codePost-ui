// Copyright © 2026 Rutgers, the State University of New Jersey. All rights reserved except as defined by the Rutgers Non-Commercial License, included with this software.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { SetStateAction } from 'react';

import { useConsoleCallbacks } from '../useConsoleCallbacks';
import { useConsoleHotkeys } from '../useConsoleHotkeys';
import { useCodeConsoleStore } from '../../../../stores/useCodeConsoleStore';
import type { ICodeConsoleState } from '../../../../types/CodeConsole.types';

vi.mock('../../../../components/core/operatingSystem', () => ({
  getOsTriggerKeyFromEvent: (e: KeyboardEvent) => e.ctrlKey,
}));

/** Runs the updater a hook hands to setState against a starting state. */
function applyTo(start: Partial<ICodeConsoleState>) {
  let state = start as ICodeConsoleState;
  const setState = (updater: SetStateAction<ICodeConsoleState>) => {
    state = typeof updater === 'function' ? updater(state) : updater;
  };
  return { setState, current: () => state };
}

describe('changeSelectedFile and the side panel', () => {
  const files = [{ id: 7, name: 'main.py' }];
  const select = (activeSiderKey: string | null) => {
    const store = applyTo({ files, activeSiderKey } as unknown as Partial<ICodeConsoleState>);
    const { result } = renderHook(() =>
      useConsoleCallbacks({ setState: store.setState, submissionCaps: {}, changeActiveComment: vi.fn() }),
    );
    act(() => result.current.changeSelectedFile(7));
    return store.current();
  };

  it('leaves a closed side panel closed', () => {
    const state = select(null);
    expect(state.activeSiderKey).toBeNull();
    expect((state.selectedFile as { id: number }).id).toBe(7);
  });

  it('brings an open side panel to the file list', () => {
    expect(select('rubric-menu').activeSiderKey).toBe('file-menu');
  });
});

describe('the help shortcut', () => {
  beforeEach(() => {
    useCodeConsoleStore.getState().setShowHelpModal(false);
  });

  // CodeConsole registers both handlers on the same keydown.
  const press = (init: KeyboardEventInit) => {
    const { result } = renderHook(() => useConsoleHotkeys({ setState: vi.fn() }));
    const event = new KeyboardEvent('keydown', { ctrlKey: true, ...init });
    act(() => {
      result.current.handleCursor(event);
      result.current.handleHotkeys(event);
    });
  };

  it('opens the help on Ctrl+?', () => {
    press({ key: '?', code: 'Slash', shiftKey: true });
    expect(useCodeConsoleStore.getState().showHelpModal).toBe(true);
  });

  it('opens the help on Ctrl+/', () => {
    press({ key: '/', code: 'Slash' });
    expect(useCodeConsoleStore.getState().showHelpModal).toBe(true);
  });
});
