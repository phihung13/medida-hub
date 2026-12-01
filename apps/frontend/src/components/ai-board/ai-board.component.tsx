'use client';

import { FC, FormEvent, useRef, useState } from 'react';
import clsx from 'clsx';
import { useDrag, useDrop } from 'react-dnd';
import { DNDProvider } from '@gitroom/frontend/components/launches/helpers/dnd.provider';
import { CardList } from '@gitroom/frontend/components/media-board/board.kanban';
import { Field, Sheet, btnCls, inputCls } from '@gitroom/frontend/components/media-board/ui';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { trackFeature } from '@gitroom/frontend/components/usage/usage.tracker';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import {
  AiConfig,
  AiProject,
  AiStage,
  STAGE_COLORS,
  checkAiLimit,
} from '@gitroom/helpers/utils/ai-board.logic';
import { useAiApi, useAiComments, useAiConfig, useAiProjects } from './ai-board.hooks';

const day = (d?: string) => (d ? d.split('-').reverse().join('/') : '');
const todayStr = () => new Date().toLocaleDateString('en-CA');
const href = (d: string) => (/^https?:\/\//.test(d) ? d : /^[\w-]+(\.[\w-]+)+/.test(d) ? `https://${d.split(' ')[0]}` : '');

const DRAG = 'ai-project';

const Card: FC<{
  p: AiProject;
  stage: AiStage;
  alt: boolean;
  onOpen: () => void;
}> = ({ p, stage, alt, onOpen }) => {
  const [{ dragging }, drag] = useDrag(
    () => ({ type: DRAG, item: { id: p.id }, collect: (m) => ({ dragging: m.isDragging() }) }),
    [p.id]
  );
  const late = !stage.done && !!p.requiredDate && p.requiredDate < todayStr();
  const link = p.domain ? href(p.domain) : '';
  return (
    <article
      ref={(n) => {
        drag(n);
      }}
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && onOpen()}
      className={clsx(
        'border border-newBgLineColor rounded-[8px] px-[11px] py-[9px] flex flex-col gap-[5px] text-[13px] cursor-pointer hover:border-btnPrimary',
        alt ? 'bg-[color-mix(in_srgb,var(--new-btn-primary)_14%,var(--new-bgColorInner))]' : 'bg-newBgColorInner',
        late && 'border-s-[4px] border-s-[#FF5A52]',
        dragging && 'opacity-40'
      )}
    >
      <div className="font-[700] leading-[1.35] break-words">{p.name}</div>
      {!!p.domain &&
        (link ? (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-btnPrimary text-[12px] truncate hover:underline"
          >
            {p.domain}
          </a>
        ) : (
          <span className="text-textItemBlur text-[12px] truncate">{p.domain}</span>
        ))}
      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[2px] text-[12px]">
        <span className="font-[600]">{p.pic || 'Chưa gán'}</span>
        {!!p.requiredDate && (
          <span className={clsx(late ? 'text-[#FF5A52] font-[600]' : 'text-textItemBlur')}>Hạn {day(p.requiredDate)}</span>
        )}
        {!!p.durationWeeks && <span className="text-textItemBlur">{p.durationWeeks} tuần</span>}
        {!!p.commentCount && <span className="text-textItemBlur">💬 {p.commentCount}</span>}
      </div>
      {!!p.value && <div className="text-[12px] text-textItemBlur break-words">Giá trị: {p.value}</div>}
      {!!p.lastComment && (
        <div className="text-[11.5px] text-textItemBlur line-clamp-2 border-t border-newBgLineColor pt-[4px] break-words">
          <b>{p.lastComment.author}:</b> {p.lastComment.content}
        </div>
      )}
    </article>
  );
};

const Column: FC<{
  index: number;
  stage: AiStage;
  items: AiProject[];
  config: AiConfig;
  onDrop: (id: string) => void;
  onOpen: (p: AiProject) => void;
  onAdd: () => void;
}> = ({ index, stage, items, config, onDrop, onOpen, onAdd }) => {
  const [{ over }, drop] = useDrop(
    () => ({
      accept: DRAG,
      drop: (item: { id: string }) => onDrop(item.id),
      collect: (m) => ({ over: m.isOver() }),
    }),
    [onDrop]
  );
  return (
    <section
      ref={(n) => {
        drop(n);
      }}
      className={clsx(
        'bg-newBgColor rounded-[10px] flex flex-col min-h-[220px] flex-[1_0_252px] min-w-[252px] border',
        over ? 'border-btnPrimary' : 'border-transparent'
      )}
    >
      <header className="px-[10px] py-[9px] flex flex-col gap-[3px]">
        <div className="flex items-center gap-[7px]">
          <span className="w-[8px] h-[8px] rounded-full shrink-0" style={{ background: stage.color }} />
          <h2 className="m-0 text-[12.5px] font-[700] uppercase tracking-[.04em] truncate">{stage.name}</h2>
          <span className="font-mono text-[12px] text-textItemBlur">{items.length}</span>
          <span className="flex-1" />
          <button type="button" aria-label={`Thêm dự án vào ${stage.name}`} className="text-[16px] px-[4px]" onClick={onAdd}>
            +
          </button>
        </div>
        {stage.limited && (
          <div className="text-[11.5px] text-textItemBlur">
            Tối đa {config.limit} dự án cùng lúc{config.limitScope === 'team' ? ' cho cả team' : '/người'}
          </div>
        )}
      </header>
      <div className="px-[8px] pb-[10px]">
        <CardList>
          {items.map((p, i) => (
            <Card key={p.id} p={p} stage={stage} alt={(index + i) % 2 === 1} onOpen={() => onOpen(p)} />
          ))}
        </CardList>
        {!items.length && <div className="text-center text-textItemBlur text-[12px] py-[14px]">Trống</div>}
      </div>
    </section>
  );
};

const Comments: FC<{ projectId: string; onChange: () => void }> = ({ projectId, onChange }) => {
  const { data, mutate } = useAiComments(projectId);
  const api = useAiApi();
  const toaster = useToaster();
  const user = useUser();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      await mutate();
      onChange();
    } catch (e: any) {
      toaster.show(e.message, 'warning');
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-[8px] border-t border-newBgLineColor pt-[12px]">
      <h3 className="m-0 text-[13px] font-[700]">Bình luận {data?.length ? `(${data.length})` : ''}</h3>
      {data?.map((c) => (
        <div key={c.id} className="bg-newBgColor rounded-[8px] px-[10px] py-[8px] text-[13px]">
          <div className="flex items-center gap-[8px] text-[11.5px] text-textItemBlur">
            <b className="text-textColor">{c.author}</b>
            <span>{new Date(c.createdAt).toLocaleString('vi-VN')}</span>
            <span className="flex-1" />
            {c.userId === user?.id && (
              <button
                type="button"
                className="hover:text-[#FF5A52]"
                disabled={busy}
                onClick={async () => {
                  if (!(await deleteDialog('Xoá bình luận này?', 'Xoá', 'Xoá bình luận', 'Huỷ'))) return;
                  run(() => api(`/comments/${c.id}`, 'DELETE'));
                }}
              >
                Xoá
              </button>
            )}
          </div>
          <div className="whitespace-pre-wrap break-words">{c.content}</div>
        </div>
      ))}
      <textarea
        aria-label="Viết bình luận"
        placeholder="Viết bình luận, cập nhật tiến độ…"
        className={clsx(inputCls, 'h-[70px] py-[8px]')}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div>
        <button
          type="button"
          className={btnCls('primary', true)}
          disabled={busy || !text.trim()}
          onClick={() =>
            run(async () => {
              await api(`/projects/${projectId}/comments`, 'POST', { content: text });
              setText('');
              trackFeature('du-an-ai.binh-luan');
            })
          }
        >
          Gửi bình luận
        </button>
      </div>
    </div>
  );
};

const FIELDS: [keyof AiProject, string, string][] = [
  ['name', 'Tên dự án', 'text'],
  ['pic', 'Người phụ trách (PIC)', 'text'],
  ['domain', 'Domain / link', 'text'],
  ['requiredDate', 'Hạn', 'date'],
  ['durationWeeks', 'Thời lượng (tuần)', 'text'],
  ['value', 'Giá trị', 'text'],
];

const Editor: FC<{
  project: Partial<AiProject>;
  config: AiConfig;
  pics: string[];
  onClose: () => void;
  onSaved: () => void;
}> = ({ project, config, pics, onClose, onSaved }) => {
  const api = useAiApi();
  const toaster = useToaster();
  const [form, setForm] = useState<Record<string, any>>(project);
  const [busy, setBusy] = useState(false);
  const id = project.id;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { name, pic, domain, requiredDate, durationWeeks, value, notes, status } = form;
      await api(id ? `/projects/${id}` : '/projects', id ? 'PATCH' : 'POST', {
        name,
        pic,
        domain,
        requiredDate,
        durationWeeks,
        value,
        notes,
        status,
      });
      trackFeature(id ? 'du-an-ai.sua' : 'du-an-ai.tao');
      onSaved();
      onClose();
    } catch (err: any) {
      toaster.show(err.message, 'warning');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await deleteDialog(`Xoá dự án “${project.name}” cùng toàn bộ bình luận?`, 'Xoá', 'Xoá dự án', 'Huỷ'))) return;
    try {
      await api(`/projects/${id}`, 'DELETE');
      trackFeature('du-an-ai.xoa');
      onSaved();
      onClose();
    } catch (err: any) {
      toaster.show(err.message, 'warning');
    }
  };

  return (
    <Sheet onClose={onClose}>
      <h2 className="m-0 text-[17px] font-[700]">{id ? 'Sửa dự án' : 'Thêm dự án'}</h2>
      <form onSubmit={submit} className="flex flex-col gap-[12px]">
        {FIELDS.map(([key, label, type]) => (
          <Field key={key} label={label} htmlFor={`ai-${key}`}>
            <input
              id={`ai-${key}`}
              type={type}
              required={key === 'name'}
              list={key === 'pic' ? 'ai-pics' : undefined}
              className={inputCls}
              value={form[key] || ''}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </Field>
        ))}
        <datalist id="ai-pics">
          {pics.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <Field label="Giai đoạn" htmlFor="ai-status">
          <select
            id="ai-status"
            className={inputCls}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            {config.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ghi chú" htmlFor="ai-notes">
          <textarea
            id="ai-notes"
            className={clsx(inputCls, 'h-[80px] py-[8px]')}
            value={form.notes || ''}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </Field>
        <div className="flex gap-[8px]">
          <button type="submit" className={btnCls('primary')} disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu'}
          </button>
          <button type="button" className={btnCls()} onClick={onClose}>
            Đóng
          </button>
          <span className="flex-1" />
          {!!id && (
            <button type="button" className={btnCls('danger')} onClick={remove}>
              Xoá dự án
            </button>
          )}
        </div>
      </form>
      {!!id && <Comments projectId={id} onChange={onSaved} />}
    </Sheet>
  );
};

const Settings: FC<{ config: AiConfig; onClose: () => void; onSaved: () => void }> = ({ config, onClose, onSaved }) => {
  const api = useAiApi();
  const toaster = useToaster();
  const [draft, setDraft] = useState<AiConfig>(config);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);

  const setStage = (i: number, patch: Partial<AiStage>) =>
    setDraft({ ...draft, stages: draft.stages.map((s, j) => (i === j ? { ...s, ...patch } : s)) });
  const move = (i: number, by: number) => {
    const stages = [...draft.stages];
    const [s] = stages.splice(i, 1);
    stages.splice(i + by, 0, s);
    setDraft({ ...draft, stages });
  };

  const save = async () => {
    setBusy(true);
    try {
      await api('/config', 'PUT', draft);
      trackFeature('du-an-ai.cai-dat');
      onSaved();
      onClose();
    } catch (err: any) {
      toaster.show(err.message, 'warning');
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      <h2 className="m-0 text-[17px] font-[700]">Cài đặt bảng</h2>
      <div className="grid grid-cols-2 gap-[10px]">
        <Field label="Số dự án chạy cùng lúc" htmlFor="ai-limit">
          <input
            id="ai-limit"
            type="number"
            min={1}
            max={99}
            className={inputCls}
            value={draft.limit}
            onChange={(e) => setDraft({ ...draft, limit: Number(e.target.value) })}
          />
        </Field>
        <Field label="Tính theo" htmlFor="ai-scope">
          <select
            id="ai-scope"
            className={inputCls}
            value={draft.limitScope}
            onChange={(e) => setDraft({ ...draft, limitScope: e.target.value as AiConfig['limitScope'] })}
          >
            <option value="nguoi">Mỗi người</option>
            <option value="team">Cả team</option>
          </select>
        </Field>
      </div>
      <div className="flex flex-col gap-[8px]">
        <div className="text-[12px] font-[600] text-textItemBlur">Các cột giai đoạn</div>
        {draft.stages.map((s, i) => (
          <div key={s.id} className="flex flex-wrap items-center gap-[6px] border border-newBgLineColor rounded-[8px] p-[8px]">
            <select
              aria-label="Màu cột"
              className={clsx(inputCls, 'w-[54px]')}
              style={{ color: s.color }}
              value={s.color}
              onChange={(e) => setStage(i, { color: e.target.value })}
            >
              {STAGE_COLORS.map((c) => (
                <option key={c} value={c} style={{ color: c }}>
                  ●
                </option>
              ))}
            </select>
            <input
              aria-label="Tên cột"
              className={clsx(inputCls, 'flex-1')}
              value={s.name}
              onChange={(e) => setStage(i, { name: e.target.value })}
            />
            <button type="button" className={btnCls('default', true)} disabled={i === 0} onClick={() => move(i, -1)}>
              ↑
            </button>
            <button
              type="button"
              className={btnCls('default', true)}
              disabled={i === draft.stages.length - 1}
              onClick={() => move(i, 1)}
            >
              ↓
            </button>
            <button
              type="button"
              className={btnCls('danger', true)}
              disabled={draft.stages.length === 1}
              onClick={() => setDraft({ ...draft, stages: draft.stages.filter((_, j) => j !== i) })}
            >
              Xoá
            </button>
            <label className="flex items-center gap-[5px] text-[12px] w-full">
              <input type="checkbox" checked={!!s.limited} onChange={(e) => setStage(i, { limited: e.target.checked })} />
              Áp giới hạn
              <input
                type="checkbox"
                className="ms-[12px]"
                checked={!!s.done}
                onChange={(e) => setStage(i, { done: e.target.checked })}
              />
              Cột đã xong (không tính trễ hạn)
            </label>
          </div>
        ))}
        <div>
          <button
            type="button"
            className={btnCls('default', true)}
            onClick={() =>
              setDraft({
                ...draft,
                stages: [
                  ...draft.stages,
                  { id: `cot-${Date.now().toString(36)}-${nextId.current++}`, name: 'Cột mới', color: STAGE_COLORS[0] },
                ],
              })
            }
          >
            + Thêm cột
          </button>
        </div>
      </div>
      <div className="flex gap-[8px]">
        <button type="button" className={btnCls('primary')} disabled={busy} onClick={save}>
          {busy ? 'Đang lưu…' : 'Lưu'}
        </button>
        <button type="button" className={btnCls()} onClick={onClose}>
          Đóng
        </button>
      </div>
    </Sheet>
  );
};

export const AiBoardComponent: FC = () => {
  const { data: config, mutate: mutateConfig } = useAiConfig();
  const { data: projects, mutate } = useAiProjects();
  const api = useAiApi();
  const toaster = useToaster();
  const [pic, setPic] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Partial<AiProject> | null>(null);
  const [settings, setSettings] = useState(false);
  const [seeding, setSeeding] = useState(false);

  if (!config?.stages || !projects) {
    return <div className="p-[20px] text-textItemBlur">Đang tải…</div>;
  }

  const pics = Array.from(new Set(projects.map((p) => p.pic || '').filter(Boolean))).sort();
  const q = query.trim().toLowerCase();
  const shown = projects.filter(
    (p) => (!pic || p.pic === pic) && (!q || `${p.name} ${p.domain} ${p.notes}`.toLowerCase().includes(q))
  );

  const moveTo = async (id: string, status: string) => {
    const p = projects.find((x) => x.id === id);
    if (!p || p.status === status) return;
    const full = checkAiLimit(config, projects, p, { ...p, status });
    if (full) {
      toaster.show(full, 'warning');
      return;
    }
    mutate(projects.map((x) => (x.id === id ? { ...x, status } : x)), false);
    try {
      await api(`/projects/${id}`, 'PATCH', { status });
      trackFeature('du-an-ai.chuyen-cot');
    } catch (e: any) {
      toaster.show(e.message, 'warning');
    }
    mutate();
  };

  const seed = async () => {
    setSeeding(true);
    try {
      await api('/seed', 'POST');
      await mutate();
    } catch (e: any) {
      toaster.show(e.message, 'warning');
    }
    setSeeding(false);
  };

  return (
    <div className="bg-newBgColorInner flex-1 p-[16px] flex flex-col gap-[12px] min-w-0 text-textColor">
      <div className="flex flex-wrap items-center gap-[8px]">
        <div className="me-auto">
          <div className="text-[16px] font-[700]">Dự án team AI</div>
          <div className="text-[12px] text-textItemBlur">Kéo thẻ để chuyển giai đoạn, bấm thẻ để sửa và bình luận</div>
        </div>
        <input
          aria-label="Tìm dự án"
          placeholder="Tìm dự án…"
          className={inputCls}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select aria-label="Lọc theo người" className={inputCls} value={pic} onChange={(e) => setPic(e.target.value)}>
          <option value="">Tất cả người</option>
          {pics.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <button type="button" className={btnCls()} onClick={() => setSettings(true)}>
          Cài đặt cột
        </button>
        <button type="button" className={btnCls('primary')} onClick={() => setEditing({ status: config.stages[0].id, pic })}>
          + Thêm dự án
        </button>
      </div>
      {!projects.length && (
        <div className="border border-newBgLineColor rounded-[8px] p-[14px] flex flex-wrap items-center gap-[10px] text-[13px]">
          Bảng đang trống. Có thể nạp danh sách dự án từ sheet “AI Project tracking” (tuần 27/11).
          <button type="button" className={btnCls('primary', true)} disabled={seeding} onClick={seed}>
            {seeding ? 'Đang nạp…' : 'Nạp từ sheet'}
          </button>
        </div>
      )}
      <DNDProvider>
        <div className="flex gap-[10px] overflow-x-auto items-start pb-[8px]">
          {config.stages.map((stage, index) => (
            <Column
              key={stage.id}
              index={index}
              stage={stage}
              config={config}
              items={shown
                .filter((p) => p.status === stage.id)
                .sort((a, b) => (a.requiredDate || '9999').localeCompare(b.requiredDate || '9999'))}
              onDrop={(id) => moveTo(id, stage.id)}
              onOpen={setEditing}
              onAdd={() => setEditing({ status: stage.id, pic })}
            />
          ))}
        </div>
      </DNDProvider>
      {editing && (
        <Editor
          key={editing.id || 'new'}
          project={editing}
          config={config}
          pics={pics}
          onClose={() => setEditing(null)}
          onSaved={() => mutate()}
        />
      )}
      {settings && <Settings config={config} onClose={() => setSettings(false)} onSaved={() => mutateConfig()} />}
    </div>
  );
};
