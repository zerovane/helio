import type { Dispatch, SetStateAction } from 'react';
import type { ApiProfile, TargetApp } from '../../types';
import { Field } from '../../components/common/Modal';
import { REASONING_LEVELS, SERVICE_TIERS, REASONING_SUMMARIES, VERBOSITY_LEVELS } from '../../lib/presets';
import { contextModeFromBool, contextModeToBool, contextPreviewLine, type ContextMode } from '../../lib/contextWindow';
import { ApiModeSelector } from './helpers';

type Props = {
  tool: TargetApp;
  form: ApiProfile;
  setForm: Dispatch<SetStateAction<ApiProfile>>;
  isBedrock: boolean;
  usesAuthCommand: boolean;
  authArgsDraft: string;
  setAuthArgsDraft: Dispatch<SetStateAction<string>>;
};

export function ToolModelFields({
  tool, form, setForm, isBedrock, usesAuthCommand, authArgsDraft, setAuthArgsDraft,
}: Props) {
  return (
    <>
              {tool === 'codex' && (
                <div className="space-y-2">
                  <span className="block mb-1.5 text-[12px] font-medium text-ink-dim">推理强度</span>
                  <div className="flex gap-1.5">
                    {REASONING_LEVELS.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, reasoning_effort: r.value || undefined }))}
                        aria-pressed={(form.reasoning_effort || '') === r.value}
                        className={`flex-1 rounded-md px-2 py-1.5 text-[12px] font-medium border transition-all ${
                          (form.reasoning_effort || '') === r.value
                            ? 'border-accent text-accent bg-accent/8'
                            : 'border-line text-ink-dim hover:border-line-strong'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <span className="block mb-1.5 text-[12px] font-medium text-ink-dim">推理摘要（model_reasoning_summary）</span>
                  <div className="flex gap-1.5">
                    {REASONING_SUMMARIES.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, reasoning_summary: r.value || undefined }))}
                        aria-pressed={(form.reasoning_summary || '') === r.value}
                        className={`flex-1 rounded-md px-2 py-1.5 text-[12px] font-medium border transition-all ${
                          (form.reasoning_summary || '') === r.value
                            ? 'border-accent text-accent bg-accent/8'
                            : 'border-line text-ink-dim hover:border-line-strong'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <span className="block mb-1.5 text-[12px] font-medium text-ink-dim">Verbosity（model_verbosity）</span>
                  <div className="flex gap-1.5">
                    {VERBOSITY_LEVELS.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, verbosity: r.value || undefined }))}
                        aria-pressed={(form.verbosity || '') === r.value}
                        className={`flex-1 rounded-md px-2 py-1.5 text-[12px] font-medium border transition-all ${
                          (form.verbosity || '') === r.value
                            ? 'border-accent text-accent bg-accent/8'
                            : 'border-line text-ink-dim hover:border-line-strong'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Hermes-only model params ── */}
              {tool === 'hermes' && (
                <div className="space-y-3 rounded-lg border border-line/80 bg-card/40 p-3">
                  <div className="text-[12px] font-semibold text-ink-dim">Hermes 模型参数</div>
                  <div>
                    <span className="mb-1.5 block text-[12px] font-medium text-ink-dim">协议模式 (api_mode)</span>
                    <ApiModeSelector
                      value={form.api_mode}
                      onChange={(api_mode) => setForm((f) => ({ ...f, api_mode }))}
                    />
                    <div className="mt-1 text-[11px] text-ink-faint">
                      写入 <code className="font-mono">model.api_mode</code> 与{' '}
                      <code className="font-mono">custom_providers[].api_mode</code>
                      。Provider 填 custom 名（如 freemodel / cpa）→{' '}
                      <code className="font-mono">model.provider=custom:&lt;name&gt;</code>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[13px] font-medium text-ink">上下文窗口 (context_length)</div>
                    <div className="mb-2 flex gap-1.5">
                      {([
                        { mode: '1m' as ContextMode, label: '1M' },
                        { mode: 'standard' as ContextMode, label: '标准' },
                        { mode: 'unset' as ContextMode, label: '不修改' },
                      ]).map((opt) => {
                        const cur = contextModeFromBool(form.context_1m);
                        return (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, context_1m: contextModeToBool(opt.mode) }))}
                            aria-pressed={cur === opt.mode}
                            className={`flex-1 rounded-md border px-2 py-1.5 text-[12px] font-medium transition-all ${
                              cur === opt.mode
                                ? 'border-accent bg-accent/8 text-accent'
                                : 'border-line text-ink-dim hover:border-line-strong'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-[11px] text-ink-faint">
                      标准：Grok <code className="font-mono">500000</code> / 其它 <code className="font-mono">200000</code>
                      ；1M → <code className="font-mono">1000000</code>
                      。{contextPreviewLine(form.context_1m, form.model, 'hermes')}
                    </div>
                  </div>
                </div>
              )}

              {/* ── OpenClaw-only model params ── */}
              {tool === 'openclaw' && (
                <div className="space-y-3 rounded-lg border border-line/80 bg-card/40 p-3">
                  <div className="text-[12px] font-semibold text-ink-dim">OpenClaw 模型参数</div>
                  <div>
                    <span className="mb-1.5 block text-[12px] font-medium text-ink-dim">协议模式 (api)</span>
                    <ApiModeSelector
                      value={form.api_mode}
                      onChange={(api_mode) => setForm((f) => ({ ...f, api_mode }))}
                    />
                    <div className="mt-1 text-[11px] text-ink-faint">
                      写入 <code className="font-mono">models.providers.&lt;id&gt;.api</code>
                      。Provider 填 provider id（如 cpa）；primary ={' '}
                      <code className="font-mono">provider/model</code>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[13px] font-medium text-ink">上下文窗口 (contextWindow)</div>
                    <div className="mb-2 flex gap-1.5">
                      {([
                        { mode: '1m' as ContextMode, label: '1M' },
                        { mode: 'standard' as ContextMode, label: '标准' },
                        { mode: 'unset' as ContextMode, label: '不修改' },
                      ]).map((opt) => {
                        const cur = contextModeFromBool(form.context_1m);
                        return (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, context_1m: contextModeToBool(opt.mode) }))}
                            aria-pressed={cur === opt.mode}
                            className={`flex-1 rounded-md border px-2 py-1.5 text-[12px] font-medium transition-all ${
                              cur === opt.mode
                                ? 'border-accent bg-accent/8 text-accent'
                                : 'border-line text-ink-dim hover:border-line-strong'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-[11px] text-ink-faint">
                      写入 models[].contextWindow 与 agents.defaults.contextTokens。
                      {contextPreviewLine(form.context_1m, form.model, 'openclaw')}
                    </div>
                  </div>
                  <Field
                    label="Max Tokens (maxTokens)"
                    value={form.max_tokens != null ? String(form.max_tokens) : ''}
                    mono
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      if (!v) {
                        setForm((f) => ({ ...f, max_tokens: undefined }));
                        return;
                      }
                      const n = Number(v);
                      const next = Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
                      setForm((f) => ({ ...f, max_tokens: next }));
                    }}
                    placeholder="默认 128000 → models.providers.<id>.models[].maxTokens"
                  />
                </div>
              )}

              {tool === 'codex' && !isBedrock && (
                <label className="flex cursor-pointer items-center justify-between">
                  <div>
                    <div className="text-[13px] font-medium text-ink">Provider 独立联网搜索</div>
                    <div className="text-[11px] text-ink-faint">supports_standalone_web_search；模型目录也需启用联网搜索</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.supports_standalone_web_search === true}
                    onChange={(e) => {
                      const v = e.target.checked || undefined;
                      setForm((f) => ({ ...f, supports_standalone_web_search: v }));
                    }}
                  />
                </label>
              )}

              {tool === 'codex' && !isBedrock && !usesAuthCommand && (
                <Field label="API Key 环境变量" value={form.env_key || ''} mono
                       onChange={(e) => setForm((f) => ({ ...f, env_key: e.target.value.trim() || undefined }))}
                       placeholder="留空则由 Helio 安全写入 auth.json；例如 OPENAI_API_KEY" />
              )}

              {tool === 'codex' && !isBedrock && !usesAuthCommand && (
                <Field label="Bearer Token" type="password" value={form.experimental_bearer_token || ''} mono
                       onChange={(e) => setForm((f) => ({ ...f, experimental_bearer_token: e.target.value.trim() || undefined }))}
                       placeholder="写入 provider 的 experimental_bearer_token（不推荐，能用环境变量就用环境变量）" />
              )}

              {tool === 'codex' && !isBedrock && !usesAuthCommand && (
                <div>
                  <span className="block mb-1.5 text-[12px] font-medium text-ink-dim">OpenAI 鉴权（requires_openai_auth）</span>
                  <div className="flex gap-1.5">
                    {[
                      { value: undefined as boolean | undefined, label: '默认' },
                      { value: true as boolean | undefined, label: '是' },
                      { value: false as boolean | undefined, label: '否' },
                    ].map((o) => (
                      <button
                        key={o.label}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, requires_openai_auth: o.value }))}
                        aria-pressed={form.requires_openai_auth === o.value}
                        className={`flex-1 rounded-md px-2 py-1.5 text-[12px] font-medium border transition-all ${
                          form.requires_openai_auth === o.value
                            ? 'border-accent text-accent bg-accent/8'
                            : 'border-line text-ink-dim hover:border-line-strong'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1 text-[11px] text-ink-faint">
                    默认 = 自动推导：环境变量 / Bearer 模式为否，auth.json 写 key 模式为是。
                  </div>
                </div>
              )}

              {tool === 'codex' && !isBedrock && (
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-ink-dim">
                    Auth 命令 <span className="font-normal text-ink-faint">（命令式 token，写入 [model_providers] auth 块；与环境变量 / API Key 互斥；Helio 不执行该命令）</span>
                  </div>
                  <Field label="Command" value={form.auth_command || ''} mono
                         onChange={(e) => setForm((f) => ({ ...f, auth_command: e.target.value || undefined }))}
                         placeholder="例如 gcloud auth print-access-token" />
                  {usesAuthCommand && (
                    <>
                      <Field label="Args（空格分隔）" value={authArgsDraft} mono
                             onChange={(e) => {
                               // 显示原文，否则敲下的空格会被拆分/重拼吃掉。
                               setAuthArgsDraft(e.target.value);
                               const args = e.target.value.split(/\s+/).filter(Boolean);
                               setForm((f) => ({ ...f, auth_args: args.length ? args : undefined }));
                             }}
                             placeholder="例如 auth print-access-token" />
                      <div className="grid grid-cols-3 gap-2">
                        <Field label="超时 ms" value={form.auth_timeout_ms != null ? String(form.auth_timeout_ms) : ''} mono
                               onChange={(e) => {
                                 const n = Number(e.target.value.trim());
                                 setForm((f) => ({ ...f, auth_timeout_ms: e.target.value.trim() && Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined }));
                               }}
                               placeholder="5000" />
                        <Field label="刷新间隔 ms" value={form.auth_refresh_interval_ms != null ? String(form.auth_refresh_interval_ms) : ''} mono
                               onChange={(e) => {
                                 const n = Number(e.target.value.trim());
                                 setForm((f) => ({ ...f, auth_refresh_interval_ms: e.target.value.trim() && Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined }));
                               }}
                               placeholder="300000" />
                        <Field label="工作目录" value={form.auth_cwd || ''} mono
                               onChange={(e) => setForm((f) => ({ ...f, auth_cwd: e.target.value || undefined }))}
                               placeholder="可选" />
                      </div>
                    </>
                  )}
                </div>
              )}

              {tool === 'codex' && (
                <div>
                  <span className="block mb-1.5 text-[12px] font-medium text-ink-dim">Service Tier</span>
                  <div className="flex gap-1.5">
                    {SERVICE_TIERS.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, service_tier: r.value || undefined }))}
                        aria-pressed={(form.service_tier || '') === r.value}
                        className={`flex-1 rounded-md px-2 py-1.5 text-[12px] font-medium border transition-all ${
                          (form.service_tier || '') === r.value
                            ? 'border-accent text-accent bg-accent/8'
                            : 'border-line text-ink-dim hover:border-line-strong'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Claude Code / Codex only — not shared with Hermes/OpenClaw */}
              {(tool === 'claude-code' || tool === 'codex' || tool === 'zcode') && (
                <div>
                  <div className="mb-1.5 text-[13px] font-medium text-ink">1M 上下文窗口</div>
                  <div className="mb-1 flex gap-1.5">
                    {([
                      { mode: '1m' as ContextMode, label: '开启 1M' },
                      { mode: 'standard' as ContextMode, label: '关闭' },
                      { mode: 'unset' as ContextMode, label: '不修改' },
                    ]).map((opt) => {
                      const cur = contextModeFromBool(form.context_1m);
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, context_1m: contextModeToBool(opt.mode) }))}
                          aria-pressed={cur === opt.mode}
                          className={`flex-1 rounded-md border px-2 py-1.5 text-[12px] font-medium transition-all ${
                            cur === opt.mode
                              ? 'border-accent bg-accent/8 text-accent'
                              : 'border-line text-ink-dim hover:border-line-strong'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11px] text-ink-faint">
                    {tool === 'zcode'
                      ? 'provider.models.*.limit.context · '
                      : tool === 'claude-code'
                        ? 'Claude env [1M] 后缀 · '
                        : 'model_context_window · '}
                    {contextPreviewLine(form.context_1m, form.model, tool)}
                  </div>
                </div>
              )}
    </>
  );
}
