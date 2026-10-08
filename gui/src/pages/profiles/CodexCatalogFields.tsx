import type { Dispatch, SetStateAction } from 'react';
import type { ApiProfile, FetchedModel } from '../../types';
import { CODEX_CATALOG_LEVELS } from '../../lib/presets';
import { Button } from '../../components/common/Button';

export function CodexCatalogFields({
  form,
  setForm,
  models,
}: {
  form: ApiProfile;
  setForm: Dispatch<SetStateAction<ApiProfile>>;
  models: FetchedModel[];
}) {
  return (
    <div className="space-y-2">
      <div className="text-[12px] font-medium text-ink-dim">
        模型目录 <span className="font-normal text-ink-faint">（生成 model_catalog.json，供 Codex /model 显示；slug 原样保存）</span>
      </div>
      <div className="space-y-1.5">
        {(form.catalog_models || []).map((entry, idx) => (
          <div key={idx} className="space-y-1.5 rounded-md border border-line bg-card/50 p-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={entry.slug}
                onChange={(event) => {
                  const value = event.target.value;
                  setForm((current) => {
                    const next = [...(current.catalog_models || [])];
                    next[idx] = { ...next[idx], slug: value };
                    return { ...current, catalog_models: next };
                  });
                }}
                placeholder="slug（必填）"
                className="h-8 min-w-0 flex-1 rounded-md border border-line bg-card px-2 font-mono text-[12px] text-ink outline-none focus:border-accent/50"
              />
              <input
                value={entry.display_name || ''}
                onChange={(event) => {
                  const value = event.target.value || undefined;
                  setForm((current) => {
                    const next = [...(current.catalog_models || [])];
                    next[idx] = { ...next[idx], display_name: value };
                    return { ...current, catalog_models: next };
                  });
                }}
                placeholder="显示名"
                className="h-8 w-28 shrink-0 rounded-md border border-line bg-card px-2 text-[12px] text-ink outline-none focus:border-accent/50"
              />
              <button
                type="button"
                title="上移"
                disabled={idx === 0}
                onClick={() => {
                  if (idx === 0) return;
                  setForm((current) => {
                    const next = [...(current.catalog_models || [])];
                    if (idx >= next.length) return current;
                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                    return { ...current, catalog_models: next };
                  });
                }}
                className="h-8 w-8 shrink-0 rounded-md border border-line text-[11px] text-ink-dim disabled:opacity-40"
              >↑</button>
              <button
                type="button"
                title="下移"
                disabled={idx >= (form.catalog_models || []).length - 1}
                onClick={() => {
                  setForm((current) => {
                    const list = current.catalog_models || [];
                    if (idx >= list.length - 1) return current;
                    const next = [...list];
                    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                    return { ...current, catalog_models: next };
                  });
                }}
                className="h-8 w-8 shrink-0 rounded-md border border-line text-[11px] text-ink-dim disabled:opacity-40"
              >↓</button>
              <button
                type="button"
                title="删除"
                onClick={() => {
                  setForm((current) => {
                    const next = (current.catalog_models || []).filter((_, i) => i !== idx);
                    return { ...current, catalog_models: next.length ? next : undefined };
                  });
                }}
                className="h-8 w-8 shrink-0 rounded-md border border-line text-[11px] text-danger"
              >×</button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-dim">
              <input
                type="number"
                min={1}
                value={entry.context_window || ''}
                onChange={(event) => {
                  const value = event.target.value ? Number(event.target.value) : undefined;
                  setForm((current) => {
                    const next = [...(current.catalog_models || [])];
                    next[idx] = { ...next[idx], context_window: value };
                    return { ...current, catalog_models: next };
                  });
                }}
                placeholder="上下文窗口"
                className="h-7 w-28 rounded border border-line bg-surface px-1.5 font-mono text-[11px]"
              />
              {[
                ['supports_images', '图片'],
                ['supports_tool_calls', '工具调用'],
                ['supports_web_search', '联网搜索'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={Boolean(entry[key as keyof typeof entry])}
                    onChange={(event) => {
                      const value = event.target.checked || undefined;
                      setForm((current) => {
                        const next = [...(current.catalog_models || [])];
                        next[idx] = { ...next[idx], [key]: value };
                        return { ...current, catalog_models: next };
                      });
                    }}
                  />
                  {key === 'supports_web_search' ? `${label}（需 Provider 支持）` : label}
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-dim">
              <span>推理等级</span>
              {CODEX_CATALOG_LEVELS.map((level) => {
                const levels = entry.reasoning_levels
                  ?? (entry.supports_reasoning ? ['minimal', 'low', 'medium', 'high', 'xhigh'] : []);
                return (
                  <label key={level} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={levels.includes(level)}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setForm((current) => {
                          const next = [...(current.catalog_models || [])];
                          const model = next[idx];
                          const currentLevels = model?.reasoning_levels
                            ?? (model?.supports_reasoning ? ['minimal', 'low', 'medium', 'high', 'xhigh'] : []);
                          const updated = checked
                            ? [...currentLevels, level]
                            : currentLevels.filter((item) => item !== level);
                          next[idx] = {
                            ...next[idx],
                            reasoning_levels: Array.from(new Set(updated)),
                            supports_reasoning: undefined,
                          };
                          return { ...current, catalog_models: next };
                        });
                      }}
                    />
                    {level}
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => setForm((current) => ({
          ...current,
          catalog_models: [...(current.catalog_models || []), { slug: '' }],
        }))}>
          添加模型
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => {
          const model = form.model?.trim();
          if (!model) return;
          setForm((current) => {
            const existing = current.catalog_models || [];
            if (existing.some((entry) => entry.slug === model)) return current;
            return { ...current, catalog_models: [{ slug: model }, ...existing] };
          });
        }}>
          将默认模型加入目录
        </Button>
        {models.length > 0 && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setForm((current) => {
            const existing = current.catalog_models || [];
            const have = new Set(existing.map((entry) => entry.slug));
            const add = models.filter((model) => !have.has(model.id)).map((model) => ({ slug: model.id }));
            if (!add.length) return current;
            return { ...current, catalog_models: [...existing, ...add] };
          })}>
            从已加载列表全部加入
          </Button>
        )}
      </div>
      <div className="text-[11px] text-ink-faint">
        切换档案时整表覆盖 ~/.codex/model_catalog.json 并设置 model_catalog_json；未配置则不改本机 catalog。修改后需重启 Codex 才能刷新 /model。
      </div>
    </div>
  );
}
