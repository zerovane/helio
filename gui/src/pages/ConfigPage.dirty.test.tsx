// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import React from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

const api = vi.hoisted(() => ({
  getLocalConfigInfo: vi.fn(), listConfigBackups: vi.fn(),
  updateCodexFields: vi.fn(), readCodexConfigRaw: vi.fn(),
}));
vi.mock('../lib/tauri', () => ({ tauriApi: api }));

beforeEach(() => {
  vi.resetAllMocks();
  api.getLocalConfigInfo.mockResolvedValue({
    mcp_servers: {}, skills: [], hooks: {}, permissions: {}, other: { approval_policy: 'untrusted' },
  });
  api.listConfigBackups.mockResolvedValue([]);
});

describe('fix D: codex behavior keeps dirty edits across refresh', () => {
  it('preserves unsaved select after background reload', async () => {
    const { useStore } = await import('../store');
    useStore.setState({ selectedTool: 'codex' as any });
    const { default: ConfigPage } = await import('./ConfigPage');
    const router = createMemoryRouter([
      { path: '/config', element: React.createElement(ConfigPage) },
      { path: '/status', element: React.createElement('div', null, 'StatusPage') },
    ], { initialEntries: ['/config'] });
    render(React.createElement(RouterProvider, { router }));
    const sel = (await screen.findByLabelText('approval_policy')) as HTMLSelectElement;
    await waitFor(() => expect(sel.value).toBe('untrusted'));
    fireEvent.change(sel, { target: { value: 'never' } });
    expect(sel.value).toBe('never');
    // trigger background reload with same server values (header refresh is first)
    const refreshBtns = screen.getAllByRole('button', { name: /刷新/ });
    fireEvent.click(refreshBtns[0]);
    await waitFor(() => expect(api.getLocalConfigInfo).toHaveBeenCalledTimes(2));
    // dirty edit must survive (old code would reset to untrusted)
    await waitFor(() => expect((screen.getByLabelText('approval_policy') as HTMLSelectElement).value).toBe('never'));
    cleanup();
  });

  it('blocks route navigation with unsaved edits and keeps the draft until confirmed', async () => {
    const { useStore } = await import('../store');
    useStore.setState({ selectedTool: 'codex' as any });
    const { default: ConfigPage } = await import('./ConfigPage');
    const router = createMemoryRouter([
      { path: '/config', element: React.createElement(ConfigPage) },
      { path: '/status', element: React.createElement('div', null, 'StatusPage') },
    ], { initialEntries: ['/config'] });
    render(React.createElement(RouterProvider, { router }));

    const policy = (await screen.findByLabelText('approval_policy')) as HTMLSelectElement;
    fireEvent.change(policy, { target: { value: 'never' } });
    await act(async () => { await router.navigate('/status'); });

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('未保存');
    expect(screen.queryByText('StatusPage')).toBeNull();
    expect((screen.getByLabelText('approval_policy') as HTMLSelectElement).value).toBe('never');

    fireEvent.click(Array.from(dialog.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('留在当前页'),
    )!);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByLabelText('approval_policy')).toBeTruthy();

    await act(async () => { await router.navigate('/status'); });
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(Array.from(confirm.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('放弃修改并离开'),
    )!);
    expect(await screen.findByText('StatusPage')).toBeTruthy();
    cleanup();
  });

  it('blocks route navigation away from an edited config.toml and preserves its text', async () => {
    const { useStore } = await import('../store');
    useStore.setState({ selectedTool: 'codex' as any });
    const { default: ConfigPage } = await import('./ConfigPage');
    const router = createMemoryRouter([
      { path: '/config', element: React.createElement(ConfigPage) },
      { path: '/status', element: React.createElement('div', null, 'StatusPage') },
    ], { initialEntries: ['/config'] });
    render(React.createElement(RouterProvider, { router }));

    await screen.findByText('编辑 config.toml');
    fireEvent.click(screen.getByRole('button', { name: '编辑' }));
    const editor = await screen.findByRole('textbox') as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: '# unsaved TOML\nmodel = "draft"' } });
    await act(async () => { await router.navigate('/status'); });

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('未保存');
    expect(screen.queryByText('StatusPage')).toBeNull();
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toContain('model = "draft"');
    cleanup();
  });
});
