'use client';

import { FC, FormEvent, useId, useRef, useState } from 'react';
import { Field, Fieldset, Sheet, btnCls, inputCls } from '@gitroom/frontend/components/media-board/ui';
import { AiConfig, AiStage, STAGE_COLORS } from '@gitroom/helpers/utils/ai-board.logic';

// Cài đặt cột & giới hạn — CHÉP NGUYÊN khung media-board/settings.tsx
// (Sheet rộng, Fieldset từng dòng, Huỷ / Lưu cài đặt).

export const AiSettingsSheet: FC<{
  config: AiConfig;
  onClose: () => void;
  onSave: (next: AiConfig) => Promise<void>;
}> = ({ config, onClose, onSave }) => {
  const uid = useId();
  const [rows, setRows] = useState<AiStage[]>(() => config.stages.map((x) => ({ ...x })));
  const [rules, setRules] = useState({ limit: String(config.limit), scope: config.limitScope });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const nextId = useRef(0);

  const setRow = (i: number, patch: Partial<AiStage>) => setRows((p) => p.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, by: number) =>
    setRows((p) => {
      const n = [...p];
      const [r] = n.splice(i, 1);
      n.splice(i + by, 0, r);
      return n;
    });
  const add = () =>
    setRows((p) => [...p, { id: `cot-${Date.now().toString(36)}-${nextId.current++}`, name: 'Cột mới', color: STAGE_COLORS[0] }]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const stages = rows.map((r) => ({ ...r, name: r.name.trim() })).filter((r) => r.name);
    if (!stages.length) return setErr('Cần ít nhất một cột.');
    setSaving(true);
    try {
      await onSave({ stages, limit: Number(rules.limit) || 1, limitScope: rules.scope === 'team' ? 'team' : 'nguoi' });
    } catch (er: any) {
      setSaving(false);
      setErr(er?.message || 'Chưa lưu được cài đặt, thử lại sau ít giây.');
    }
  };

  return (
    <Sheet onClose={onClose} wide>
      <form onSubmit={submit} noValidate className="flex flex-col gap-[14px]">
        <h2 className="m-0 text-[17px] font-[800]">Cài đặt cột &amp; giới hạn</h2>
        <Fieldset legend="Cột giai đoạn">
          <div className="flex flex-col gap-[10px]">
            {rows.map((r, i) => (
              <div key={r.id} className="border border-newBgLineColor rounded-[8px] p-[10px] flex flex-col gap-[8px]">
                <div className="flex gap-[8px] items-center">
                  <select
                    aria-label="Màu cột"
                    className={`${inputCls} w-[58px]`}
                    style={{ color: r.color }}
                    value={r.color}
                    onChange={(e) => setRow(i, { color: e.target.value })}
                  >
                    {STAGE_COLORS.map((c) => (
                      <option key={c} value={c} style={{ color: c }}>
                        ●
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Tên cột"
                    className={`${inputCls} flex-1`}
                    value={r.name}
                    placeholder="Tên cột"
                    onChange={(e) => setRow(i, { name: e.target.value })}
                  />
                  <button type="button" className={btnCls()} aria-label="Đưa cột lên trước" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button type="button" className={btnCls()} aria-label="Đưa cột ra sau" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                  <button
                    type="button"
                    className={btnCls()}
                    aria-label="Xoá cột"
                    disabled={rows.length === 1}
                    onClick={() => setRows((p) => p.filter((_, j) => j !== i))}
                  >
                    Xoá
                  </button>
                </div>
                <div className="flex flex-wrap gap-x-[18px] gap-y-[6px] text-[12.5px]">
                  <label className="flex items-center gap-[6px] cursor-pointer">
                    <input type="checkbox" checked={!!r.limited} onChange={(e) => setRow(i, { limited: e.target.checked })} />
                    Áp giới hạn chạy cùng lúc
                  </label>
                  <label className="flex items-center gap-[6px] cursor-pointer">
                    <input type="checkbox" checked={!!r.done} onChange={(e) => setRow(i, { done: e.target.checked })} />
                    Cột đã xong (không tính trễ hạn)
                  </label>
                </div>
              </div>
            ))}
          </div>
          <div>
            <button type="button" className={btnCls()} onClick={add}>
              + Thêm cột
            </button>
          </div>
        </Fieldset>

        <Fieldset legend="Quy tắc">
          <div className="grid grid-cols-2 max-[520px]:grid-cols-1 gap-[12px]">
            <Field label="Tối đa dự án chạy cùng lúc" htmlFor={`${uid}-limit`}>
              <input
                id={`${uid}-limit`}
                type="number"
                min="1"
                max="99"
                className={inputCls}
                value={rules.limit}
                onChange={(e) => setRules((p) => ({ ...p, limit: e.target.value }))}
              />
            </Field>
            <Field label="Giới hạn tính cho" htmlFor={`${uid}-scope`}>
              <select
                id={`${uid}-scope`}
                className={inputCls}
                value={rules.scope}
                onChange={(e) => setRules((p) => ({ ...p, scope: e.target.value as AiConfig['limitScope'] }))}
              >
                <option value="nguoi">Mỗi người</option>
                <option value="team">Cả team AI</option>
              </select>
            </Field>
          </div>
        </Fieldset>

        {err && <div className="bg-[#FF5A52]/15 text-[#FF5A52] rounded-[6px] px-[11px] py-[9px] text-[13px] font-[600]">{err}</div>}
        <div className="flex flex-wrap gap-[8px] justify-end">
          <button type="button" className={btnCls()} onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" className={btnCls('primary')} disabled={saving}>
            Lưu cài đặt
          </button>
        </div>
      </form>
    </Sheet>
  );
};
