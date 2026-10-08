// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import type { ApiProfile } from '../../types';

const api = vi.hoisted(() => ({
  fetchModels: vi.fn(), testModel: vi.fn(),
}));
vi.mock('../../lib/tauri', () => ({ tauriApi: api }));

const base: ApiProfile = {
  id: 9, name: 'saved-name', provider: 'openai',
  api_url: 'https://api.example/v1', api_key: 'sk-AAA', model: 'm1',
  target_app: 'codex',
  api_keys: [
    { id: 'k1', label: 'a', key: 'sk-AAA', is_active: true },
    { id: 'k2', label: 'b', key: 'sk-BBB', is_active: false },
  ],
} as unknown as ApiProfile;

beforeEach(() => {
  vi.resetAllMocks();
});

describe('ProfileModal — persisted Failover is kept outside the draft editor', () => {
  it('does not expose the database-backed operation in the edit modal', async () => {
    const { ProfileModal } = await import('./ProfileFormModal');
    render(React.createElement(ProfileModal, {
      profile: base, initialTool: 'codex' as any,
      onClose: () => {}, onSave: async () => {},
    }));
    expect(await screen.findByLabelText('API URL')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Failover' })).toBeNull();
    cleanup();
  });
});
