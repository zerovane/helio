// @vitest-environment jsdom
/**
 * Codex Auth 命令字段是受控输入：onChange 里就 trim / 按空格拆分，
 * 用户敲下的空格会被立刻吃掉（`gcloud ` → `gcloud`，再敲 `a` 得 `gclouda`）。
 * 规范化留到提交时由 submitNormalize 做。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import type { ApiProfile } from '../../types';

const api = vi.hoisted(() => ({
  listProfiles: vi.fn(), getStatus: vi.fn(), addProfile: vi.fn(),
  updateProfile: vi.fn(), fetchModels: vi.fn(), testModel: vi.fn(),
}));
vi.mock('../../lib/tauri', () => ({ tauriApi: api }));

const saved = {
  id: 1, name: 'c', provider: 'openai', api_url: 'https://x/v1',
  api_key: 'sk-1', target_app: 'codex', created_at: 1, updated_at: 1,
} as unknown as ApiProfile;

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

/** 逐字符输入，模拟真实键入（每次 change 都经过受控 value 回写）。 */
function typeInto(label: string, text: string) {
  for (let i = 1; i <= text.length; i++) {
    const el = screen.getByLabelText(label) as HTMLInputElement;
    fireEvent.change(el, { target: { value: el.value + text[i - 1] } });
  }
  return (screen.getByLabelText(label) as HTMLInputElement).value;
}

describe('Codex Auth 命令字段允许输入空格', () => {
  it('Command / Args / 工作目录 逐字输入不丢空格', async () => {
    const { ProfileModal } = await import('./ProfileFormModal');
    render(React.createElement(ProfileModal, {
      profile: saved, initialTool: 'codex' as never, onClose: vi.fn(), onSave: vi.fn(),
    }));
    expect(typeInto('Command', 'gcloud auth')).toBe('gcloud auth');
    expect(typeInto('Args（空格分隔）', 'auth print-access-token')).toBe('auth print-access-token');
    expect(typeInto('工作目录', '/Users/me/My Dir')).toBe('/Users/me/My Dir');
  });
});
