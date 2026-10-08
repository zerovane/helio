import type { Dispatch, SetStateAction } from 'react';
import type {
  ApiProfile,
  FetchedModel,
  OpenCodeModelConfig,
  OpenCodeVariantConfig,
} from '../../types';
import { Button } from '../../components/common/Button';

export type OpenCodeModelEntry = {
  id: string;
  mounted: boolean;
  isDefault: boolean;
  config: OpenCodeModelConfig | undefined;
};

type Props = {
  form: ApiProfile;
  setForm: Dispatch<SetStateAction<ApiProfile>>;
  models: FetchedModel[];
  openCodeModels: OpenCodeModelEntry[];
  setOpenCodeModels: (entries: OpenCodeModelEntry[]) => void;
  patchOpenCodeModelConfig: (modelId: string, patch: Partial<OpenCodeModelConfig>) => void;
  removeOpenCodeModel: (modelId: string) => void;
  variantDrafts: Record<string, string>;
  setVariantDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  variantNameDrafts: Record<string, string>;
  setVariantNameDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  optionsDrafts: Record<string, string>;
  setOptionsDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  optionsErrors: Record<string, string>;
  setOptionsErrors: Dispatch<SetStateAction<Record<string, string>>>;
};

const EFFORT_LEVELS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export function OpenCodeFields({
  form,
  setForm,
  models,
  openCodeModels,
  setOpenCodeModels,
  patchOpenCodeModelConfig,
  removeOpenCodeModel,
  variantDrafts,
  setVariantDrafts,
  variantNameDrafts,
  setVariantNameDrafts,
  optionsDrafts,
  setOptionsDrafts,
  optionsErrors,
  setOptionsErrors,
}: Props) {
  return (
    <>
      {(models.length > 0 || openCodeModels.some((entry) => !models.some((model) => model.id === entry.id))) && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-ink-dim">
              provider 模型 <span className="font-normal text-ink-faint">（勾选挂载；取消勾选保留配置，下方卡片删除按钮可彻底移除）</span>
            </span>
            <span className="text-[11px] text-ink-faint">已选 {(form.models || []).length}</span>
          </div>
          <div className="max-h-40 overflow-y-auto rounded-md border border-line bg-card p-1.5">
            {[
              ...openCodeModels,
              ...models
                .filter((model) => !openCodeModels.some((entry) => entry.id === model.id))
                .map((model) => ({ id: model.id, mounted: false, isDefault: false, config: undefined }) as OpenCodeModelEntry),
            ].map((entry) => {
              const toggle = () => {
                if (entry.isDefault) return;
                if (openCodeModels.some((model) => model.id === entry.id)) {
                  setOpenCodeModels(openCodeModels.map((model) =>
                    model.id === entry.id ? { ...model, mounted: !model.mounted } : model,
                  ));
                } else {
                  // 拉取列表里尚未纳管的模型：勾选即纳入并挂载。
                  setOpenCodeModels([...openCodeModels, { ...entry, mounted: true }]);
                }
              };
              return (
                <label
                  key={entry.id}
                  title={entry.isDefault ? '默认模型不可取消挂载，可更改默认模型或用下方卡片删除按钮移除' : undefined}
                  className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-elevated/60"
                >
                  <input
                    type="checkbox"
                    checked={entry.mounted}
                    disabled={entry.isDefault}
                    onChange={toggle}
                    aria-label={`挂载模型 ${entry.id}`}
                  />
                  <span className="truncate font-mono text-[12px] text-ink">{entry.id}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-3 rounded-lg border border-line/80 bg-card/40 p-3">
        <div className="text-[12px] font-semibold text-ink-dim">OpenCode 模型配置</div>
        <div>
          <span className="mb-1.5 block text-[12px] font-medium text-ink-dim">协议模式</span>
          <div className="flex gap-1.5">
            {[
              { value: '', label: '默认' },
              { value: 'chat_completions', label: 'Chat Completions' },
              { value: 'responses', label: 'Responses' },
            ].map((mode) => (
              <button
                key={mode.value}
                type="button"
                onClick={() => setForm((form) => ({ ...form, opencode_api_mode: mode.value }))}
                aria-pressed={(form.opencode_api_mode || '') === mode.value}
                className={`flex-1 rounded-md border px-2 py-1.5 text-[12px] font-medium transition-all ${
                  (form.opencode_api_mode || '') === mode.value
                    ? 'border-accent bg-accent/8 text-accent'
                    : 'border-line text-ink-dim hover:border-line-strong'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
          <div className="mt-1 text-[11px] text-ink-faint">
            Chat 使用 <code className="font-mono">@ai-sdk/openai-compatible</code>；
            Responses 使用 <code className="font-mono">@ai-sdk/openai</code>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-[12px] font-medium text-ink-dim">
            模型行为 <span className="font-normal text-ink-faint">（默认模型、勾选模型和配置模型都会写入）</span>
          </div>
          {openCodeModels.length === 0 ? (
            <div className="rounded-md border border-dashed border-line px-3 py-2 text-[11px] text-ink-faint">
              先填写默认模型，或加载模型列表后勾选模型
            </div>
          ) : (
            openCodeModels.map((entry) => {
              const modelId = entry.id;
              const config: OpenCodeModelConfig = entry.config || {};
              const limit = config.limit || {};
              const variants = config.variants || {};
              const setConfig = (patch: Partial<OpenCodeModelConfig>) => {
                patchOpenCodeModelConfig(modelId, patch);
              };
              const setLimit = (key: 'context' | 'input' | 'output', value: string) => {
                const n = Number(value);
                const next = { ...limit };
                if (!value || !Number.isFinite(n) || n <= 0) delete next[key];
                else next[key] = Math.floor(n);
                setConfig({ limit: Object.keys(next).length > 0 ? next : undefined });
              };
              const updateVariant = (variantId: string, patch: Partial<OpenCodeVariantConfig>) => {
                setConfig({ variants: { ...variants, [variantId]: { ...variants[variantId], ...patch } } });
              };
              const renameVariant = (oldId: string, rawId: string) => {
                const nextId = rawId.trim();
                if (!nextId || nextId === oldId || variants[nextId]) return;
                const next = { ...variants, [nextId]: variants[oldId] };
                delete next[oldId];
                setConfig({ variants: next });
              };
              const addVariant = (variantId: string) => {
                const id = variantId.trim();
                if (!id || variants[id]) return;
                setConfig({ variants: { ...variants, [id]: {} } });
              };
              const setVariantReasoning = (variantId: string, value: string) => {
                const variant = { ...variants[variantId] };
                if (value) variant.reasoningEffort = value;
                else delete variant.reasoningEffort;
                updateVariant(variantId, variant);
              };
              return (
                <div key={modelId} className="space-y-2 rounded-md border border-line bg-card/50 p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink">{modelId}</span>
                    <button
                      type="button"
                      aria-label={`删除模型 ${modelId}`}
                      title="彻底移除该模型（挂载、配置与默认引用）"
                      onClick={() => removeOpenCodeModel(modelId)}
                      className="text-[11px] text-danger hover:underline"
                    >删除</button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-dim">
                    <span>限制</span>
                    <input type="number" min={1} value={limit.context ?? ''} onChange={(event) => setLimit('context', event.target.value)} placeholder="context" className="h-7 w-24 rounded border border-line bg-surface px-1.5 font-mono" />
                    <input type="number" min={1} value={limit.output ?? ''} onChange={(event) => setLimit('output', event.target.value)} placeholder="output" className="h-7 w-24 rounded border border-line bg-surface px-1.5 font-mono" />
                    <input type="number" min={1} value={limit.input ?? ''} onChange={(event) => setLimit('input', event.target.value)} placeholder="input" className="h-7 w-24 rounded border border-line bg-surface px-1.5 font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-ink-dim">
                      <span>Variants</span>
                      {EFFORT_LEVELS.map((variantId) => (
                        <button key={variantId} type="button" onClick={() => addVariant(variantId)} disabled={Boolean(variants[variantId])} className="rounded border border-line px-1.5 py-0.5 disabled:opacity-40">
                          + {variantId}
                        </button>
                      ))}
                    </div>
                    {Object.entries(variants).map(([variantId, variant]) => (
                      <div key={variantId} className="flex flex-wrap items-center gap-1.5">
                        <input
                          value={variantNameDrafts[`${modelId}:${variantId}`] ?? variantId}
                          onChange={(event) => setVariantNameDrafts({ ...variantNameDrafts, [`${modelId}:${variantId}`]: event.target.value })}
                          onBlur={(event) => {
                            const draftKey = `${modelId}:${variantId}`;
                            renameVariant(variantId, event.target.value);
                            setVariantNameDrafts((drafts) => {
                              const next = { ...drafts };
                              delete next[draftKey];
                              return next;
                            });
                          }}
                          className="h-7 w-20 rounded border border-line bg-surface px-1.5 font-mono text-[11px]"
                          aria-label={`Variant ${variantId} 名称`}
                        />
                        <select value={String(variant.reasoningEffort || '')} onChange={(event) => setVariantReasoning(variantId, event.target.value)} title="reasoningEffort：该 variant 的推理强度（官方自定义 variant 写法）" aria-label={`Variant ${variantId} 推理强度`} className="h-7 rounded border border-line bg-surface px-1.5 text-[11px]">
                          <option value="">effort 不设置</option>
                          {EFFORT_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                        </select>
                        <label className="flex items-center gap-1 text-[11px] text-ink-dim">
                          <input type="checkbox" checked={variant.disabled === true} onChange={(event) => updateVariant(variantId, { disabled: event.target.checked || undefined })} />
                          disabled
                        </label>
                        <button
                          type="button"
                          title="删除 Variant"
                          onClick={() => {
                            const next = { ...variants };
                            delete next[variantId];
                            setConfig({ variants: Object.keys(next).length > 0 ? next : undefined });
                            setVariantNameDrafts((drafts) => {
                              const nextDrafts = { ...drafts };
                              delete nextDrafts[`${modelId}:${variantId}`];
                              return nextDrafts;
                            });
                          }}
                          className="text-[11px] text-danger hover:underline"
                        >删除</button>
                      </div>
                    ))}
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-ink-dim">options 高级 JSON（temperature / thinking 等，留空不管）</div>
                      <textarea
                        value={optionsDrafts[modelId] ?? (config.options && Object.keys(config.options).length > 0 ? JSON.stringify(config.options, null, 2) : '')}
                        onChange={(event) => {
                          setOptionsDrafts({ ...optionsDrafts, [modelId]: event.target.value });
                          setOptionsErrors((errors) => {
                            const next = { ...errors };
                            delete next[modelId];
                            return next;
                          });
                        }}
                        onBlur={(event) => {
                          const raw = event.target.value.trim();
                          if (!raw) {
                            setConfig({ options: undefined });
                            setOptionsDrafts((drafts) => {
                              const next = { ...drafts };
                              delete next[modelId];
                              return next;
                            });
                            return;
                          }
                          try {
                            const parsed = JSON.parse(raw);
                            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad shape');
                            setConfig({ options: parsed });
                            setOptionsDrafts((drafts) => {
                              const next = { ...drafts };
                              delete next[modelId];
                              return next;
                            });
                          } catch {
                            setOptionsErrors({ ...optionsErrors, [modelId]: 'JSON 解析失败，未保存' });
                          }
                        }}
                        placeholder="如 temperature / thinking，须为 JSON 对象"
                        rows={2}
                        spellCheck={false}
                        className="w-full rounded border border-line bg-surface px-1.5 py-1 font-mono text-[11px]"
                      />
                      {optionsErrors[modelId] && <div className="text-[11px] text-danger">{optionsErrors[modelId]}</div>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input value={variantDrafts[modelId] || ''} onChange={(event) => setVariantDrafts({ ...variantDrafts, [modelId]: event.target.value })} placeholder="自定义 Variant 名称" className="h-7 w-40 rounded border border-line bg-surface px-1.5 text-[11px]" />
                      <Button type="button" variant="ghost" size="sm" onClick={() => {
                        addVariant(variantDrafts[modelId] || '');
                        setVariantDrafts({ ...variantDrafts, [modelId]: '' });
                      }}>添加</Button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
