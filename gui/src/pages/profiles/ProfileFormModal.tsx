import { useMemo, useRef, useState } from 'react';
import { Alert } from '@/components/common/Alert';
import type {
  ApiKeyEntry,
  ApiProfile,
  FetchedModel,
  OpenCodeModelConfig,
  TargetApp,
} from '../../types';
import { SUPPORTED_TOOLS } from '../../types';
import { Button } from '../../components/common/Button';
import { Modal, Field, ConfirmDialog } from '../../components/common/Modal';
import { PROVIDER_PRESETS } from '../../lib/presets';
import { cn, maskApiKey, humanizeError } from '../../lib/utils';
import { tauriApi } from '../../lib/tauri';
import { emptyProfileForTool } from './helpers';
import { CodexCatalogFields } from './CodexCatalogFields';
import { OpenCodeFields, type OpenCodeModelEntry } from './OpenCodeFields';
import { ToolModelFields } from './ToolModelFields';
import {
  ensureKeyPool,
  newKeyId,
  normalizeSubmit,
  withActiveKey,
} from './submitNormalize';

export function ProfileModal({
  profile, initialTool, seedFrom, onClose, onSave,
}: {
  profile: ApiProfile | null;
  initialTool: TargetApp;
  seedFrom?: ApiProfile;
  onClose: () => void;
  onSave: (p: ApiProfile) => Promise<void>;
}) {
  const initialProfile = profile;
  const initialModalTool = initialProfile?.target_app ?? initialTool;
  const [tool, setTool] = useState<TargetApp>(initialModalTool);
  // 初始值只算一次，同时留作「未保存修改」的比对基准。不能每次渲染重算：
  // `ensureKeyPool` 里的 `newKeyId()` 用 `Math.random()`，重算必然不同，
  // 于是表单会永远被判定为「有改动」——守卫就成了每次都弹的噪音。
  const [initialForm] = useState<ApiProfile>(() => {
    const base = initialProfile || emptyProfileForTool(initialModalTool, seedFrom);
    return withActiveKey(base, ensureKeyPool(base));
  });
  const [form, setForm] = useState<ApiProfile>(initialForm);
  const [authArgsDraft, setAuthArgsDraft] = useState(() => (initialForm.auth_args || []).join(' '));
  const [models, setModels] = useState<FetchedModel[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [checkingApi, setCheckingApi] = useState(false);
  const [apiHealth, setApiHealth] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [modelErr, setModelErr] = useState('');
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [multiKeyMode, setMultiKeyMode] = useState(
    () => (initialProfile?.api_keys?.length ?? 0) > 1,
  );
  const [variantDrafts, setVariantDrafts] = useState<Record<string, string>>({});
  const [variantNameDrafts, setVariantNameDrafts] = useState<Record<string, string>>({});
  const [optionsDrafts, setOptionsDrafts] = useState<Record<string, string>>({});
  const [optionsErrors, setOptionsErrors] = useState<Record<string, string>>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  /** 待切换的目标工具（有未保存内容时需先确认）。 */
  const [pendingTool, setPendingTool] = useState<TargetApp | null>(null);

  const keys = form.api_keys && form.api_keys.length > 0 ? form.api_keys : ensureKeyPool(form);
  const activeKey =
    keys.find((k) => k.is_active)?.key?.trim() || form.api_key.trim();
  const isBedrock = tool === 'codex' && form.provider.trim().toLowerCase() === 'amazon-bedrock';
  const usesAuthCommand = tool === 'codex' && Boolean(form.auth_command?.trim());

  const setKeys = (next: ApiKeyEntry[]) => {
    setForm((f) => withActiveKey(f, next));
    setApiHealth(null);
  };

  const loadModels = async () => {
    if (isBedrock) {
      setModelErr('Amazon Bedrock 使用 Codex 内置 AWS 认证，Helio 无法加载其模型列表');
      return;
    }
    const hasDiscoveryCredential =
      Boolean(activeKey)
      || (tool === 'codex' && Boolean(form.env_key?.trim()))
      || (tool === 'codex' && Boolean(form.experimental_bearer_token?.trim()))
      || (tool === 'codex' && Boolean(form.auth_command?.trim()));
    if (!form.api_url.trim() || !hasDiscoveryCredential) {
      setModelErr('先填 API URL 和 API Key、环境变量名、Bearer Token 或 Auth 命令');
      return;
    }
    setLoadingModels(true);
    setModelErr('');
    try {
      const list = await tauriApi.fetchModels({
        targetApp: tool,
        provider: form.provider,
        apiUrl: form.api_url,
        apiKey: activeKey,
        envKey: form.env_key,
        apiMode: tool === 'opencode' ? form.opencode_api_mode : form.api_mode,
        experimentalBearerToken: form.experimental_bearer_token,
        awsProfile: form.aws_profile,
        awsRegion: form.aws_region,
        hasCommandAuth: usesAuthCommand || undefined,
      });
      setModels(list);
      if (list.length === 0) setModelErr('该端点没有返回模型');
    } catch (e) {
      setModelErr(humanizeError(e));
      setModels([]);
    } finally {
      setLoadingModels(false);
    }
  };

  const runProbe = async (apiKey: string, keyLabel?: string) => {
    const model = form.model?.trim() || form.models?.[0]?.trim() || '';
    if (isBedrock) {
      throw new Error('Amazon Bedrock 使用 Codex 内置 AWS 认证，Helio 无法执行 HTTP 模型探活');
    }
    // Bearer 模式：活跃 key 为空时用 bearer token 探活。
    const effectiveKey = apiKey.trim()
      || (tool === 'codex' ? form.experimental_bearer_token?.trim() || '' : '');
    if (!form.api_url.trim() || !effectiveKey) {
      if (tool === 'codex' && form.auth_command?.trim()) {
        throw new Error('该档案使用 auth 命令获取 token，Helio 不执行外部命令，无法探活');
      }
      throw new Error('先填 API URL 和 API Key');
    }
    if (!model) {
      throw new Error('先选择或填写模型');
    }
    return tauriApi.testModel({
      targetApp: tool,
      apiUrl: form.api_url,
      apiKey: effectiveKey,
      model,
      envKey: form.env_key,
      wireApi: form.wire_api,
      apiMode: tool === 'opencode' ? form.opencode_api_mode : form.api_mode,
      experimentalBearerToken: form.experimental_bearer_token,
      keyLabel,
      hasCommandAuth: usesAuthCommand || undefined,
    });
  };

  const testConnection = async () => {
    setCheckingApi(true);
    setApiHealth(null);
    setModelErr('');
    try {
      const result = await runProbe(activeKey);
      const proto = result.protocol ? ` · ${result.protocol}` : '';
      setApiHealth({
        kind: 'success',
        text: `模型 ${result.model} 可用${proto}`,
      });
    } catch (error) {
      setApiHealth({ kind: 'error', text: humanizeError(error) });
    } finally {
      setCheckingApi(false);
    }
  };

  const testAllKeys = async () => {
    setCheckingApi(true);
    setApiHealth(null);
    const pool = keys.filter((k) => k.key.trim());
    if (pool.length === 0) {
      setApiHealth({ kind: 'error', text: '没有可测试的 Key' });
      setCheckingApi(false);
      return;
    }
    const lines: string[] = [];
    let anyFail = false;
    let activeFailed = false;
    const activeId = keys.find((k) => k.is_active)?.id;
    for (const k of pool) {
      try {
        const r = await runProbe(k.key, k.label || k.id);
        lines.push(`✓ ${k.label || k.id} · ${r.protocol || 'ok'}`);
      } catch (e) {
        anyFail = true;
        if (k.id === activeId) activeFailed = true;
        const msg = humanizeError(e);
        lines.push(`✗ ${k.label || k.id} · ${msg.slice(0, 80)}`);
      }
    }
    setApiHealth({
      kind: anyFail ? 'error' : 'success',
      text: lines.join('；') + (activeFailed ? ' · 保存后可在档案卡片运行 Failover' : ''),
    });
    setCheckingApi(false);
  };

  const presets = PROVIDER_PRESETS[tool];
  // OpenCode 模型的单一读写口：三片存储（默认模型 / 挂载列表 / 逐模型配置）在渲染时
  // 归一为条目列表，结构性修改（挂载、打补丁、删除）只走 setOpenCodeModels 写回。
  // 默认模型输入框仍直写 form.model（单字段、无结构分叉，归一时自动纳入）。
  const openCodeModels: OpenCodeModelEntry[] = Array.from(new Set([
    ...(form.models || []),
    form.model?.trim() || '',
    ...Object.keys(form.model_configs || {}),
  ].filter(Boolean))).map((id) => ({
    id,
    mounted: (form.models || []).includes(id),
    isDefault: (form.model || '').trim() === id,
    config: form.model_configs?.[id],
  }));

  const setOpenCodeModels = (entries: OpenCodeModelEntry[]) => {
    const nextConfigs: Record<string, OpenCodeModelConfig> = {};
    for (const e of entries) {
      if (e.config) nextConfigs[e.id] = e.config;
    }
    const nextModel = entries.find((e) => e.isDefault)?.id ?? '';
    const nextModels = entries.filter((e) => e.mounted).map((e) => e.id);
    const nextModelConfigs = Object.keys(nextConfigs).length > 0 ? nextConfigs : undefined;
    setForm((f) => ({
      ...f,
      model: nextModel,
      models: nextModels,
      model_configs: nextModelConfigs,
    }));
  };

  const patchOpenCodeModelConfig = (modelId: string, patch: Partial<OpenCodeModelConfig>) => {
    // 函数式写回：直接基于最新 form 合并，避免用渲染时刻 openCodeModels 覆盖并发编辑。
    setForm((f) => {
      const prev = f.model_configs?.[modelId] || {};
      const merged = { ...prev, ...patch };
      return {
        ...f,
        model_configs: { ...(f.model_configs || {}), [modelId]: merged },
      };
    });
  };

  // 彻底移除一个 OpenCode 模型：同时清理 models 挂载、model_configs 卡片和默认引用。
  // 若删的是默认模型，自动把剩余并集里的第一个提升为默认，避免顶层 model 悬空。
  const removeOpenCodeModel = (modelId: string) => {
    const rest = openCodeModels.filter((e) => e.id !== modelId);
    if (rest.length > 0 && !rest.some((e) => e.isDefault)) {
      rest[0] = { ...rest[0], isDefault: true };
    }
    setOpenCodeModels(rest);
    setVariantDrafts((drafts) => {
      const next = { ...drafts };
      delete next[modelId];
      return next;
    });
    setVariantNameDrafts((drafts) => {
      const next = { ...drafts };
      for (const key of Object.keys(next)) {
        if (key === modelId || key.startsWith(`${modelId}:`)) delete next[key];
      }
      return next;
    });
  };

  const applyPreset = (p: typeof presets[number]) => {
    setForm((f) => ({
      ...f,
      provider: p.provider,
      api_url: p.api_url || f.api_url,
      model: p.model ?? f.model,
    }));
  };

  /**
   * 表单是否偏离了初始值。
   *
   * 用 `JSON.stringify` 逐字段比对而不是逐个 `!==`：`ApiProfile` 有 30+ 字段，
   * 漏掉一个就会让「改了那个字段却没提示」——而这种遗漏不会有任何报错。
   * 表单值都是 JSON 可序列化的普通数据，顺序由对象字面量决定、稳定可比。
   */
  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(initialForm),
    [form, initialForm],
  );

  /** 关闭前的守卫：有未保存修改时先问一句。 */
  const requestClose = () => {
    if (saving) return;
    if (!isDirty) {
      onClose();
      return;
    }
    setConfirmDiscard(true);
  };

  /** 切到另一个目标工具（仅新建时可选）。 */
  const applyToolChange = (next: TargetApp) => {
    setTool(next);
    const base = emptyProfileForTool(next, seedFrom);
    const keyPoolChanged = form.api_key !== initialForm.api_key
      || JSON.stringify(form.api_keys) !== JSON.stringify(initialForm.api_keys);
    const nextForm: ApiProfile = {
      ...base,
      name: form.name !== initialForm.name ? form.name : base.name,
      provider: form.provider !== initialForm.provider ? form.provider : base.provider,
      api_url: form.api_url !== initialForm.api_url ? form.api_url : base.api_url,
      model: form.model !== initialForm.model ? form.model : base.model,
      ...(keyPoolChanged ? { api_key: form.api_key, api_keys: form.api_keys } : {}),
    };
    setForm(withActiveKey(nextForm, ensureKeyPool(nextForm)));
    setModels([]);
    setModelErr('');
    setApiHealth(null);
    setMultiKeyMode(false);
  };

  /**
   * 切换目标工具会**整体重置表单**（各工具字段集不同，没法保留）。
   * 已经填过东西时先问一句——否则用户填完 URL/Key/模型后点错工具，
   * 输入无声消失。
   */
  const requestToolChange = (next: TargetApp) => {
    if (next === tool) return;
    if (!isDirty) {
      applyToolChange(next);
      return;
    }
    setPendingTool(next);
  };

  const submit = async () => {
    if (savingRef.current) return;

    // 字段归一与互斥清洗已抽到 `submitNormalize`（纯函数、有表驱动单测）——
    // 这段逻辑此前埋在这里，是全应用最难测也最容易出错的部分。
    const result = normalizeSubmit(form, tool);
    if (!result.ok) {
      setFormErr(result.error);
      return;
    }
    setFormErr('');

    savingRef.current = true;
    setSaving(true);
    try {
      await onSave(result.value);
    } catch (error) {
      setFormErr(humanizeError(error));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      title={profile ? '编辑配置档案' : '新建配置档案'}
      onClose={requestClose}
      busy={saving}
      size="xl"
      footer={
        <>
          <Button type="button" variant="ghost" disabled={saving} onClick={requestClose}>取消</Button>
          <Button type="button" disabled={saving} className="min-w-20" onClick={submit}>{saving ? '保存中…' : profile ? '保存' : '创建'}</Button>
        </>
      }
    >
      <form
        id="helio-profile-form"
        onSubmit={(e) => { e.preventDefault(); void submit(); }}
      >
        <fieldset disabled={saving} className="min-w-0 space-y-4">
          {formErr && (
            <Alert tone="error">{formErr}</Alert>
          )}
          {!initialProfile && (
            <div>
              <span className="block mb-1.5 text-[12px] font-medium text-ink-dim">目标工具</span>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_TOOLS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={loadingModels || checkingApi}
                    onClick={() => requestToolChange(t.id)}
                    aria-pressed={tool === t.id}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-[12.5px] font-medium border transition-all ${
                      tool === t.id ? 'border-accent text-accent bg-accent/8' : 'border-line text-ink-dim hover:border-line-strong'
                    }`}
                  >
                    {t.displayName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!initialProfile && (
            <div>
              <span className="block mb-1.5 text-[12px] font-medium text-ink-dim">Provider 预设</span>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="whitespace-nowrap rounded-md border border-line px-3 py-1.5 text-[12.5px] text-ink-dim transition-all hover:border-accent hover:text-accent"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <Field label="名称" value={form.name} required
                 onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="my-proxy" />
          <Field label="Provider" value={form.provider} required
                 onChange={(e) => setForm((f) => ({ ...f, provider: e.target.value }))} placeholder="anthropic / openai / google" />
          {isBedrock ? (
            <div className="space-y-3 rounded-md border border-line bg-surface/60 p-3">
              <div className="text-[12px] text-ink-dim">
                Amazon Bedrock 使用 Codex 内置 AWS 认证，不写入 API URL 或 API Key。
              </div>
              <Field label="AWS Profile（可选）" value={form.aws_profile || ''} mono
                     onChange={(e) => setForm((f) => ({ ...f, aws_profile: e.target.value.trim() || undefined }))} />
              <Field label="AWS Region（可选）" value={form.aws_region || ''} mono
                     onChange={(e) => setForm((f) => ({ ...f, aws_region: e.target.value.trim() || undefined }))} />
            </div>
          ) : (
            <Field label="API URL" type="url" value={form.api_url} required mono
                   onChange={(e) => { setForm((f) => ({ ...f, api_url: e.target.value })); setApiHealth(null); }} />
          )}

          {!isBedrock && !multiKeyMode ? (
            <div className="space-y-1.5">
              <Field
                label="API Key"
                type="password"
                value={activeKey}
                required={tool !== 'codex' || (!form.env_key?.trim() && !form.auth_command?.trim() && !form.experimental_bearer_token?.trim())}
                mono
                onChange={(e) => {
                  const v = e.target.value;
                  const next = keys.map((k) =>
                    k.is_active ? { ...k, key: v } : k,
                  );
                  if (!next.some((k) => k.is_active) && next[0]) {
                    next[0] = { ...next[0], key: v, is_active: true };
                  }
                  setKeys(next.length ? next : [{ id: newKeyId(), label: 'default', key: v, is_active: true }]);
                }}
                placeholder="sk-..."
              />
              <button
                type="button"
                className="text-[11px] text-accent hover:underline"
                onClick={() => setMultiKeyMode(true)}
              >
                同一 API 配置多把 Key…
              </button>
            </div>
          ) : !isBedrock ? (
            <div className="space-y-2 rounded-lg border border-line bg-surface/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-ink-dim">
                  API Keys <span className="font-normal text-ink-faint">（仅活跃 key 会在 switch 时写入）</span>
                </span>
                <button
                  type="button"
                  className="text-[11px] text-ink-faint hover:text-ink"
                  onClick={() => setMultiKeyMode(false)}
                >
                  折叠为单 Key
                </button>
              </div>
              <div className="space-y-2">
                {keys.map((k) => (
                  <div key={k.id} className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-card px-2 py-1.5">
                    <button
                      type="button"
                      title="设为活跃"
                      onClick={() =>
                        setKeys(keys.map((x) => ({ ...x, is_active: x.id === k.id })))
                      }
                      className={cn(
                        'h-4 w-4 shrink-0 rounded-full border',
                        k.is_active ? 'border-accent bg-accent' : 'border-line-strong',
                      )}
                    />
                    <input
                      value={k.label}
                      onChange={(e) =>
                        setKeys(keys.map((x) => (x.id === k.id ? { ...x, label: e.target.value } : x)))
                      }
                      placeholder="备注"
                      className="h-7 w-20 shrink-0 rounded border border-line bg-surface px-1.5 text-[12px] text-ink outline-none focus:border-accent/50"
                    />
                    <input
                      type="password"
                      value={k.key}
                      onChange={(e) =>
                        setKeys(keys.map((x) => (x.id === k.id ? { ...x, key: e.target.value } : x)))
                      }
                      placeholder="sk-..."
                      className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-1.5 font-mono text-[12px] text-ink outline-none focus:border-accent/50"
                    />
                    <span className="hidden font-mono text-[10px] text-ink-faint md:inline">
                      {k.key ? maskApiKey(k.key) : ''}
                    </span>
                    <button
                      type="button"
                      className="text-[11px] text-danger hover:underline disabled:opacity-40"
                      disabled={keys.length <= 1}
                      onClick={() => {
                        if (keys.length <= 1) return;
                        let next = keys.filter((x) => x.id !== k.id);
                        if (!next.some((x) => x.is_active) && next[0]) {
                          next = next.map((x, i) => ({ ...x, is_active: i === 0 }));
                        }
                        setKeys(next);
                      }}
                    >
                      删
                    </button>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setKeys([
                    ...keys,
                    {
                      id: newKeyId(),
                      label: `key-${keys.length + 1}`,
                      key: '',
                      is_active: false,
                    },
                  ])
                }
              >
                + 添加 Key
              </Button>
            </div>
          ) : null}

          {usesAuthCommand && !isBedrock && (
            <div className="text-[11px] text-ink-faint">
              Auth 命令模式下 API Key 不会被写入配置，仅保留为备注。
            </div>
          )}

          {!isBedrock && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={testConnection} disabled={checkingApi} title="使用当前表单里的 URL、Key 和模型发起一次模型请求">
              {checkingApi ? '测试中…' : multiKeyMode ? '测试活跃模型' : '测试模型'}
            </Button>
            {multiKeyMode && (
              <Button type="button" variant="ghost" size="sm" onClick={testAllKeys} disabled={checkingApi} title="使用当前表单里的模型逐一测试所有 Key；不会保存表单">
                测试全部 Key
              </Button>
            )}
            {apiHealth && (
              <span className={cn(
                'text-[12px]',
                apiHealth.kind === 'success' ? 'text-ok' : 'text-danger',
              )}>
                {apiHealth.text}
              </span>
            )}
          </div>
          )}

          {(
            <div className="rounded-lg border border-line bg-surface/60 p-3.5 space-y-3.5">
              <div className="text-[12px] font-medium text-ink-dim">模型参数</div>
              <Field label="默认模型" value={form.model || ''} mono
                     onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))} placeholder="gpt-5.5 / claude-opus-4" />
              <div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={loadModels} disabled={loadingModels || isBedrock}>
                    {loadingModels ? '加载中…' : '加载模型列表'}
                  </Button>
                  {models.length > 0 && (
                    <select
                      value={form.model || ''}
                      onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                      className="h-8 flex-1 rounded-md border border-line bg-card px-2 text-[12.5px] text-ink outline-none focus:border-accent/50"
                    >
                      <option value="">（选择模型）</option>
                      {models.map((m) => (
                        <option key={m.id} value={m.id}>{m.id}</option>
                      ))}
                    </select>
                  )}
                </div>
                {modelErr && <div className="mt-1 text-[11px] text-danger">{modelErr}</div>}
                {models.length > 0 && <div className="mt-1 text-[11px] text-ink-faint">已加载 {models.length} 个模型；也可在上方输入框自定义</div>}
              </div>

              {tool === 'opencode' && (
                <OpenCodeFields
                  form={form}
                  setForm={setForm}
                  models={models}
                  openCodeModels={openCodeModels}
                  setOpenCodeModels={setOpenCodeModels}
                  patchOpenCodeModelConfig={patchOpenCodeModelConfig}
                  removeOpenCodeModel={removeOpenCodeModel}
                  variantDrafts={variantDrafts}
                  setVariantDrafts={setVariantDrafts}
                  variantNameDrafts={variantNameDrafts}
                  setVariantNameDrafts={setVariantNameDrafts}
                  optionsDrafts={optionsDrafts}
                  setOptionsDrafts={setOptionsDrafts}
                  optionsErrors={optionsErrors}
                  setOptionsErrors={setOptionsErrors}
                />
              )}
              {tool === 'codex' && (
                <CodexCatalogFields form={form} setForm={setForm} models={models} />
              )}
              {(tool === 'claude-code' || tool === 'zcode') && (
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-ink-dim">
                    模型角色映射 <span className="font-normal text-ink-faint">（Sonnet/Opus/Fable/Haiku → 实际模型；Claude Code 写 env，ZCode 写入 provider.models）</span>
                  </div>
                  {(['sonnet', 'opus', 'fable', 'haiku'] as const).map((role) => {
                    const labels: Record<string, string> = { sonnet: 'Sonnet', opus: 'Opus', fable: 'Fable', haiku: 'Haiku' };
                    const mm = form.model_mapping || {};
                    const setMM = (k: string, v: string) => setForm((f) => ({ ...f, model_mapping: { ...(f.model_mapping || {}), [k]: v } }));
                    return (
                      <div key={role} className="flex flex-wrap items-center gap-2">
                        <span className="w-14 shrink-0 text-[12px] font-medium text-ink">{labels[role]}</span>
                        <input
                          list={`helio-models-${role}`}
                          value={mm[`${role}_model`] || ''}
                          onChange={(e) => setMM(`${role}_model`, e.target.value)}
                          placeholder="实际模型"
                          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-card px-2 font-mono text-[12px] text-ink outline-none focus:border-accent/50"
                        />
                        <input
                          value={mm[`${role}_name`] || ''}
                          onChange={(e) => setMM(`${role}_name`, e.target.value)}
                          placeholder="显示名"
                          className="h-8 w-24 shrink-0 rounded-md border border-line bg-card px-2 text-[12px] text-ink outline-none focus:border-accent/50"
                        />
                        <label className="flex shrink-0 items-center gap-1 text-[11px] text-ink-dim">
                          <input
                            type="checkbox"
                            checked={mm[`${role}_one_m`] === 'true'}
                            onChange={(e) => setMM(`${role}_one_m`, e.target.checked ? 'true' : '')}
                          />
                          1M
                        </label>
                        <datalist id={`helio-models-${role}`}>
                          {models.map((m) => <option key={m.id} value={m.id} />)}
                        </datalist>
                      </div>
                    );
                  })}
                </div>
              )}

              <ToolModelFields
                tool={tool}
                form={form}
                setForm={setForm}
                isBedrock={isBedrock}
                usesAuthCommand={usesAuthCommand}
                authArgsDraft={authArgsDraft}
                setAuthArgsDraft={setAuthArgsDraft}
              />
            </div>
          )}
        </fieldset>
      </form>

      {pendingTool && (
        <ConfirmDialog
          title="切换目标工具？"
          message={
            `各工具专属设置不同，切到 ${SUPPORTED_TOOLS.find((t) => t.id === pendingTool)?.displayName ?? pendingTool} 会清空这些设置；已修改的名称、Provider、API URL、模型和 Key 池会保留。`
          }
          confirmText="切换并保留通用字段"
          cancelText="留在当前工具"
          danger
          onCancel={() => setPendingTool(null)}
          onConfirm={() => {
            const next = pendingTool;
            setPendingTool(null);
            if (next) applyToolChange(next);
          }}
        />
      )}

      {confirmDiscard && (
        <ConfirmDialog
          title="放弃未保存的修改？"
          message={
            profile
              ? `「${profile.name}」的修改尚未保存，关闭后会丢失。`
              : '新建的档案尚未保存，关闭后会丢失。'
          }
          confirmText="放弃修改"
          cancelText="继续编辑"
          danger
          onCancel={() => setConfirmDiscard(false)}
          onConfirm={() => {
            setConfirmDiscard(false);
            onClose();
          }}
        />
      )}
    </Modal>
  );
}
