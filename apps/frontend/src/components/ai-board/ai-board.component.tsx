'use client';

import { FC, FormEvent, KeyboardEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useDrag, useDrop } from 'react-dnd';
import { DNDProvider } from '@gitroom/frontend/components/launches/helpers/dnd.provider';
import { CardList } from '@gitroom/frontend/components/media-board/board.kanban';
import { Field, Fieldset, SEV_CLS, Sheet, btnCls, inputCls } from '@gitroom/frontend/components/media-board/ui';
import { McpConnectSheet } from '@gitroom/frontend/components/media-board/mcp.connect';
import { AI_TOPIC } from '@gitroom/frontend/components/media-board/mcp.guide';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { trackFeature } from '@gitroom/frontend/components/usage/usage.tracker';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import {
  AiConfig,
  AiProject,
  AiStage,
  STAGE_COLORS,
  addWeeks,
  checkAiLimit,
} from '@gitroom/helpers/utils/ai-board.logic';
import { useAiApi, useAiComments, useAiConfig, useAiProjects } from './ai-board.hooks';

// ============================================================================
//  Bảng dự án team AI — cùng khuôn giao diện với Bảng sản xuất Media
//  (đầu trang, chip tổng quan, cột Kanban, thẻ, khung sửa) cho đồng nhất.
// ============================================================================

const day = (d?: string) => (d ? d.split('-').reverse().join('/') : '');
const todayStr = () => new Date().toLocaleDateString('en-CA');
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
};
const href = (d: string) => (/^https?:\/\//.test(d) ? d : /^[\w-]+(\.[\w-]+)+/.test(d) ? `https://${d.split(' ')[0]}` : '');

type Sev = 'red' | 'amber' | '';
const sevOf = (p: AiProject, stage?: AiStage): Sev => {
  if (stage?.done || !p.requiredDate) return '';
  if (p.requiredDate < todayStr()) return 'red';
  return p.requiredDate <= inDays(7) ? 'amber' : '';
};

const DRAG = 'ai-project';
const VIEW_KEY = 'ai-view';
const COLLAPSE_KEY = 'ai-collapsed';
type View = 'board' | 'list';
const VIEWS: [View, string][] = [
  ['board', 'Kanban'],
  ['list', 'Danh sách'],
];

const Stat: FC<{ label: string; value: string; need?: boolean }> = ({ label, value, need }) => (
  <div className="flex flex-col min-w-0">
    <span className="text-[10.5px] text-textItemBlur truncate">{label}</span>
    <span
      className={clsx(
        'font-mono text-[12px] font-[600] tabular-nums truncate',
        !value && (need ? 'text-[#FF5A52]' : 'text-textItemBlur')
      )}
    >
      {value || (need ? 'chưa điền' : '—')}
    </span>
  </div>
);

// Menu "⋯" trên thẻ: mở thẻ + chuyển sang cột bất kỳ (thay kéo–thả trên điện thoại).
const CardMenu: FC<{ p: AiProject; stages: AiStage[]; onOpen: () => void; onMove: (status: string) => void }> = ({
  p,
  stages,
  onOpen,
  onMove,
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ right: number; top?: number; bottom?: number }>({ right: 0 });
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', away, true);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', away, true);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Thao tác dự án"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          const right = window.innerWidth - r.right;
          setPos(
            window.innerHeight - r.bottom < 280
              ? { right, bottom: window.innerHeight - r.top + 4 }
              : { right, top: r.bottom + 4 }
          );
          setOpen((v) => !v);
        }}
        className="bg-newBgColor text-textItemBlur hover:text-btnPrimary rounded-[5px] text-[12px] leading-none px-[7px] py-[4px]"
      >
        ⋯
      </button>
      {open && (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={pos}
          className="fixed z-[200] max-h-[270px] overflow-y-auto min-w-[200px] bg-newBgColorInner border border-newBgLineColor rounded-[8px] shadow-lg py-[4px] text-[12.5px]"
        >
          <button
            type="button"
            role="menuitem"
            className="w-full text-start px-[12px] py-[6px] hover:bg-newBgColor"
            onClick={() => {
              setOpen(false);
              onOpen();
            }}
          >
            Mở dự án
          </button>
          <div className="px-[12px] pt-[6px] pb-[2px] text-[11px] uppercase tracking-[.04em] text-textItemBlur">Chuyển sang</div>
          {stages
            .filter((s) => s.id !== p.status)
            .map((s) => (
              <button
                key={s.id}
                type="button"
                role="menuitem"
                className="w-full text-start px-[12px] py-[6px] hover:bg-newBgColor flex items-center gap-[8px]"
                onClick={() => {
                  setOpen(false);
                  onMove(s.id);
                }}
              >
                <span className="w-[8px] h-[8px] rounded-full shrink-0" style={{ background: s.color }} />
                {s.name}
              </button>
            ))}
        </div>
      )}
    </div>
  );
};

const Card: FC<{
  p: AiProject;
  stage: AiStage;
  stages: AiStage[];
  alt: boolean;
  onOpen: () => void;
  onMove: (status: string) => void;
}> = ({ p, stage, stages, alt, onOpen, onMove }) => {
  const ref = useRef<HTMLElement>(null);
  const [{ dragging }, drag] = useDrag(
    () => ({ type: DRAG, item: { id: p.id }, collect: (m) => ({ dragging: m.isDragging() }) }),
    [p.id]
  );
  drag(ref);
  const sev = sevOf(p, stage);
  const link = p.domain ? href(p.domain) : '';
  const idx = stages.findIndex((s) => s.id === stage.id);
  const next = idx >= 0 && idx < stages.length - 1 ? stages[idx + 1] : null;
  return (
    <article
      ref={ref}
      tabIndex={0}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button,[role=menu]')) return;
        onOpen();
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && onOpen()}
      className={clsx(
        'relative border border-newBgLineColor rounded-[8px] px-[11px] py-[10px] cursor-pointer flex flex-col gap-[6px] text-[13px] hover:border-btnPrimary focus-visible:outline focus-visible:outline-2 focus-visible:outline-btnPrimary transition-colors',
        alt ? 'bg-[color-mix(in_srgb,var(--new-btn-primary)_14%,var(--new-bgColorInner))]' : 'bg-newBgColorInner',
        sev === 'red' && 'border-s-[4px] border-s-[#FF5A52]',
        sev === 'amber' && 'border-s-[4px] border-s-[#E8A33D]',
        dragging && 'opacity-40'
      )}
    >
      <div className="absolute end-[8px] top-[7px] flex gap-[4px]">
        {next && (
          <button
            type="button"
            title={`Chuyển sang “${next.name}”`}
            aria-label={`Chuyển sang ${next.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onMove(next.id);
            }}
            className="bg-newBgColor text-textItemBlur hover:text-btnPrimary rounded-[5px] text-[12px] leading-none px-[7px] py-[4px]"
          >
            →
          </button>
        )}
        <CardMenu p={p} stages={stages} onOpen={onOpen} onMove={onMove} />
      </div>
      <div className="font-[600] leading-[1.35] pe-[58px] break-words">{p.name}</div>
      <div className="flex flex-wrap gap-x-[10px] gap-y-[4px] text-[12px] text-textItemBlur items-center min-w-0">
        <span
          className={clsx(
            'text-[11px] font-[600] px-[7px] py-[1px] rounded-[4px]',
            p.pic ? 'bg-btnPrimary/15 text-btnPrimary' : 'bg-[#E8A33D]/15 text-[#D08A22]'
          )}
        >
          {p.pic || 'Chưa gán'}
        </span>
        {!!p.domain &&
          (link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-btnPrimary truncate max-w-full hover:underline"
            >
              {p.domain}
            </a>
          ) : (
            <span className="truncate max-w-full">{p.domain}</span>
          ))}
      </div>
      <div className="grid grid-cols-3 gap-[6px] border-y border-newBgLineColor py-[4px]">
        <Stat label="Bắt đầu" value={day(p.startDate)} />
        <Stat label="Thời lượng" value={p.durationWeeks ? `${p.durationWeeks} tuần` : ''} />
        <Stat label="Hạn" value={day(p.requiredDate)} need={!stage.done} />
      </div>
      {!!p.value && <div className="text-[12px] text-textItemBlur break-words">Giá trị: {p.value}</div>}
      {sev && (
        <div className={clsx('text-[11.5px] font-[600] px-[7px] py-[3px] rounded-[4px]', SEV_CLS[sev])}>
          {sev === 'red' ? `Quá hạn từ ${day(p.requiredDate)}` : `Sắp đến hạn ${day(p.requiredDate)}`}
        </div>
      )}
      {!!p.lastComment && (
        <div className="text-[11.5px] text-textItemBlur line-clamp-2 break-words">
          💬 {p.commentCount} · <b className="text-textColor">{p.lastComment.author}:</b> {p.lastComment.content}
        </div>
      )}
    </article>
  );
};

// Thêm nhanh trong cột: tên + hạn. Bị chặn (vd chạm giới hạn) → mở khung đầy đủ.
const QuickAdd: FC<{
  preset: Partial<AiProject>;
  onAdd: (p: Partial<AiProject>) => Promise<boolean>;
  onFull: (p: Partial<AiProject>) => void;
  onDone: () => void;
}> = ({ preset, onAdd, onFull, onDone }) => {
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const data = () => ({ ...preset, name: name.trim(), requiredDate: date });
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      if (await onAdd(data())) {
        setName('');
        setDate('');
      } else onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={submit}
      onKeyDown={(e: KeyboardEvent) => e.key === 'Escape' && onDone()}
      className="flex flex-col gap-[6px] bg-newBgColorInner border border-btnPrimary rounded-[8px] p-[8px]"
    >
      <input
        autoFocus
        aria-label="Tên dự án"
        placeholder="Tên dự án…"
        className={inputCls}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <label className="flex items-center gap-[6px] text-[11.5px] text-textItemBlur">
        Hạn
        <input
          type="date"
          aria-label="Hạn"
          className={clsx(inputCls, 'h-[30px] flex-1')}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <div className="flex items-center gap-[6px]">
        <button type="submit" className={btnCls('primary', true)} disabled={busy || !name.trim()}>
          {busy ? 'Đang thêm…' : 'Thêm'}
        </button>
        <button
          type="button"
          className={btnCls('default', true)}
          onClick={() => {
            onFull(data());
            onDone();
          }}
        >
          Chi tiết…
        </button>
        <span className="flex-1" />
        <button type="button" aria-label="Đóng" className="text-textItemBlur hover:text-textColor text-[14px] px-[4px]" onClick={onDone}>
          ✕
        </button>
      </div>
    </form>
  );
};

const Column: FC<{
  index: number;
  stage: AiStage;
  items: AiProject[];
  config: AiConfig;
  projects: AiProject[];
  collapsed: boolean;
  preset: Partial<AiProject>;
  onToggle: () => void;
  onOpen: (p: Partial<AiProject>) => void;
  onMove: (id: string, status: string) => void;
  onAdd: (p: Partial<AiProject>) => Promise<boolean>;
}> = ({ index, stage, items, config, projects, collapsed, preset, onToggle, onOpen, onMove, onAdd }) => {
  const ref = useRef<HTMLElement>(null);
  const [adding, setAdding] = useState(false);
  const [{ over, blocked }, drop] = useDrop(
    () => ({
      accept: DRAG,
      drop: (item: { id: string }) => onMove(item.id, stage.id),
      collect: (m) => {
        const item = m.getItem() as { id: string } | null;
        const p = m.isOver() && item ? projects.find((x) => x.id === item.id) : undefined;
        return {
          over: m.isOver(),
          blocked: p && p.status !== stage.id ? checkAiLimit(config, projects, p, { ...p, status: stage.id }) : '',
        };
      },
    }),
    [config, projects, onMove, stage.id]
  );
  drop(ref);
  const late = items.filter((p) => sevOf(p, stage) === 'red').length;
  const hint = stage.limited
    ? `Tối đa ${config.limit} dự án cùng lúc${config.limitScope === 'team' ? ' cho cả team' : '/người'}`
    : stage.done
    ? 'Đã xong — không tính trễ hạn'
    : '';

  if (collapsed) {
    return (
      <section
        ref={ref}
        aria-label={stage.name}
        className={clsx(
          'bg-newBgColor rounded-[10px] w-[44px] shrink-0 flex flex-col items-center gap-[8px] py-[10px] cursor-pointer',
          over && 'outline outline-2 outline-dashed -outline-offset-2',
          over && (blocked ? 'outline-[#FF5A52]' : 'outline-btnPrimary')
        )}
        onClick={onToggle}
        title={`Mở cột “${stage.name}”`}
      >
        <span className="w-[8px] h-[8px] rounded-full" style={{ background: stage.color }} />
        <span className="font-mono text-[12px] text-textItemBlur">{items.length}</span>
        {late > 0 && <span className="text-[10.5px] font-[700] text-[#FF5A52]">{late}!</span>}
        <span className="[writing-mode:vertical-rl] rotate-180 text-[12px] font-[700] uppercase tracking-[.04em] whitespace-nowrap">
          {stage.name}
        </span>
      </section>
    );
  }

  return (
    <section
      ref={ref}
      aria-label={stage.name}
      className={clsx(
        'bg-newBgColor rounded-[10px] flex flex-col min-h-[220px] flex-[1_0_252px] min-w-[252px]',
        over && 'outline outline-2 outline-dashed -outline-offset-2',
        over && (blocked ? 'outline-[#FF5A52]' : 'outline-btnPrimary')
      )}
    >
      <div className="flex items-center gap-[8px] px-[12px] pt-[10px] pb-[6px]">
        <span className="w-[8px] h-[8px] rounded-full shrink-0" style={{ background: stage.color }} />
        <h2 className="m-0 text-[12.5px] font-[700] uppercase tracking-[.04em] truncate">{stage.name}</h2>
        <span className="font-mono text-[12px] text-textItemBlur shrink-0">{items.length}</span>
        {late > 0 && (
          <span title={`${late} dự án quá hạn`} className="text-[10.5px] font-[700] px-[6px] rounded-full bg-[#FF5A52]/15 text-[#FF5A52] shrink-0">
            {late} trễ
          </span>
        )}
        <span className="flex-1" />
        <button
          type="button"
          title="Thêm dự án vào cột này"
          aria-label={`Thêm dự án vào cột ${stage.name}`}
          onClick={() => setAdding(true)}
          className="text-textItemBlur hover:text-btnPrimary text-[16px] leading-none px-[4px]"
        >
          +
        </button>
        <button
          type="button"
          title="Thu gọn cột"
          aria-label={`Thu gọn cột ${stage.name}`}
          onClick={onToggle}
          className="text-textItemBlur hover:text-textColor text-[12px] leading-none px-[4px]"
        >
          ⇤
        </button>
      </div>
      <div className="text-[11.5px] text-textItemBlur px-[12px] pb-[8px] min-h-[8px]">{hint}</div>
      {over && blocked && (
        <div className="mx-[8px] mb-[8px] text-[11.5px] font-[600] px-[8px] py-[5px] rounded-[6px] bg-[#FF5A52]/15 text-[#FF5A52]">
          Chưa vào được: {blocked}
        </div>
      )}
      <div className="flex flex-col gap-[8px] px-[8px] pb-[10px] flex-1">
        {adding ? (
          <QuickAdd
            preset={{ ...preset, status: stage.id }}
            onAdd={onAdd}
            onFull={(p) => onOpen(p)}
            onDone={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="w-full text-start text-[12.5px] text-textItemBlur hover:text-btnPrimary hover:border-btnPrimary border border-dashed border-newBgLineColor rounded-[8px] px-[10px] py-[6px] transition-colors"
          >
            + Thêm dự án
          </button>
        )}
        {items.length ? (
          <CardList>
            {items.map((p, i) => (
              <Card
                key={p.id}
                p={p}
                stage={stage}
                stages={config.stages}
                alt={(index + i) % 2 === 1}
                onOpen={() => onOpen(p)}
                onMove={(s) => onMove(p.id, s)}
              />
            ))}
          </CardList>
        ) : (
          <div className="text-center text-textItemBlur text-[12px] py-[14px]">Trống</div>
        )}
      </div>
    </section>
  );
};

const cell = 'px-[9px] py-[7px] border-b border-newBgLineColor text-start align-top text-[12.5px]';
const mono = 'font-mono text-[11.5px] whitespace-nowrap tabular-nums';

const ListView: FC<{ config: AiConfig; list: AiProject[]; onOpen: (p: AiProject) => void }> = ({ config, list, onOpen }) => {
  const order = (p: AiProject) => config.stages.findIndex((s) => s.id === p.status);
  const rows = [...list].sort((a, b) => order(a) - order(b) || (a.requiredDate || '9999').localeCompare(b.requiredDate || '9999'));
  return (
    <div className="overflow-x-auto pt-[4px] pb-[32px]">
      {!rows.length ? (
        <div className="text-[12px] text-textItemBlur py-[12px] text-center">Không có dự án nào khớp bộ lọc.</div>
      ) : (
        <table className="border-collapse w-full min-w-[900px] bg-newBgColorInner border border-newBgLineColor">
          <thead>
            <tr>
              {['Dự án', 'Giai đoạn', 'Phụ trách', 'Bắt đầu', 'Thời lượng', 'Hạn', 'Giá trị', 'Bình luận'].map((h) => (
                <th
                  key={h}
                  className="px-[9px] py-[7px] border-b border-newBgLineColor text-start bg-newBgColor text-[11.5px] uppercase tracking-[.04em] whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const stage = config.stages.find((s) => s.id === p.status);
              const sev = sevOf(p, stage);
              return (
                <tr key={p.id} tabIndex={0} className="cursor-pointer hover:bg-newBgColor" onClick={() => onOpen(p)} onKeyDown={(e) => e.key === 'Enter' && onOpen(p)}>
                  <td className={clsx(cell, 'font-[600]')}>
                    {p.name}
                    {!!p.domain && <div className="font-[400] text-[11.5px] text-textItemBlur">{p.domain}</div>}
                  </td>
                  <td className={cell}>
                    <span className="inline-flex items-center gap-[6px] whitespace-nowrap">
                      <span className="w-[8px] h-[8px] rounded-full" style={{ background: stage?.color }} />
                      {stage?.name || p.status}
                    </span>
                  </td>
                  <td className={cell}>{p.pic || '—'}</td>
                  <td className={clsx(cell, mono)}>{day(p.startDate) || '—'}</td>
                  <td className={clsx(cell, mono)}>{p.durationWeeks ? `${p.durationWeeks} tuần` : '—'}</td>
                  <td className={clsx(cell, mono, sev === 'red' && 'text-[#FF5A52] font-[700]', sev === 'amber' && 'text-[#D08A22] font-[700]')}>
                    {day(p.requiredDate) || '—'}
                  </td>
                  <td className={cell}>{p.value || ''}</td>
                  <td className={clsx(cell, 'text-textItemBlur')}>
                    {p.lastComment ? `💬 ${p.commentCount} · ${p.lastComment.content}` : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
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
    <Fieldset legend={`Bình luận${data?.length ? ` · ${data.length}` : ''}`}>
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
    </Fieldset>
  );
};

const Editor: FC<{
  project: Partial<AiProject>;
  config: AiConfig;
  pics: string[];
  onClose: () => void;
  onSaved: () => void;
}> = ({ project, config, pics, onClose, onSaved }) => {
  const api = useAiApi();
  const toaster = useToaster();
  const [form, setForm] = useState<Partial<AiProject>>(project);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const id = project.id;
  const set = (k: keyof AiProject) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  // Đổi ngày bắt đầu / số tuần: hạn đang trống hoặc đang đúng bằng hạn tự tính thì tính lại.
  const setTiming = (k: 'startDate' | 'durationWeeks', v: string) => {
    const prevAuto = addWeeks(form.startDate, form.durationWeeks);
    const next = { ...form, [k]: v };
    const auto = addWeeks(next.startDate, next.durationWeeks);
    if (auto && (!form.requiredDate || form.requiredDate === prevAuto)) next.requiredDate = auto;
    setForm(next);
  };
  const auto = addWeeks(form.startDate, form.durationWeeks);
  const stage = config.stages.find((s) => s.id === form.status);
  const sev = sevOf(form as AiProject, stage);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const { name, pic, domain, startDate, requiredDate, durationWeeks, value, notes, status } = form;
      await api(id ? `/projects/${id}` : '/projects', id ? 'PATCH' : 'POST', {
        name,
        pic,
        domain,
        startDate,
        requiredDate,
        durationWeeks,
        value,
        notes,
        status,
      });
      trackFeature(id ? 'du-an-ai.sua' : 'du-an-ai.tao');
      toaster.show(id ? 'Đã lưu' : 'Đã tạo dự án', 'success');
      onSaved();
      onClose();
    } catch (er: any) {
      setErr(er.message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await deleteDialog(`Xoá dự án “${project.name}” cùng toàn bộ bình luận?`, 'Xoá', 'Xoá dự án', 'Huỷ'))) return;
    try {
      await api(`/projects/${id}`, 'DELETE');
      trackFeature('du-an-ai.xoa');
      toaster.show('Đã xoá dự án', 'success');
      onSaved();
      onClose();
    } catch (er: any) {
      toaster.show(er.message, 'warning');
    }
  };

  return (
    <Sheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-[14px]">
        <h2 className="m-0 text-[17px] font-[800]">{id ? 'Sửa dự án' : 'Thêm dự án'}</h2>
        {err && <div className="bg-[#FF5A52]/15 text-[#FF5A52] rounded-[6px] px-[11px] py-[9px] text-[13px] font-[600]">{err}</div>}

        <Fieldset legend="Dự án">
          <Field label="Tên dự án" htmlFor="ai-name">
            <input id="ai-name" autoFocus={!id} required className={inputCls} value={form.name || ''} onChange={set('name')} placeholder="VD: Chatbot tuyển sinh" />
          </Field>
          <div className="grid grid-cols-2 max-[520px]:grid-cols-1 gap-[12px]">
            <Field label="Người phụ trách (PIC)" htmlFor="ai-pic">
              <input id="ai-pic" list="ai-pics" className={inputCls} value={form.pic || ''} onChange={set('pic')} placeholder="VD: hung.nguyen" />
            </Field>
            <Field label="Giai đoạn" htmlFor="ai-status">
              <select id="ai-status" className={inputCls} value={form.status} onChange={set('status')}>
                {config.stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Domain / link" htmlFor="ai-domain">
              <input id="ai-domain" className={inputCls} value={form.domain || ''} onChange={set('domain')} placeholder="VD: bevui.truongvietanh.com" />
            </Field>
            <Field label="Giá trị" htmlFor="ai-value">
              <input id="ai-value" className={inputCls} value={form.value || ''} onChange={set('value')} placeholder="Lợi ích mang lại" />
            </Field>
          </div>
          <datalist id="ai-pics">
            {pics.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Fieldset>

        <Fieldset legend="Thời gian · hạn tự tính từ ngày bắt đầu + số tuần">
          <div className="grid grid-cols-3 max-[520px]:grid-cols-1 gap-[12px]">
            <Field label="Ngày bắt đầu" htmlFor="ai-start">
              <input id="ai-start" type="date" className={inputCls} value={form.startDate || ''} onChange={(e) => setTiming('startDate', e.target.value)} />
            </Field>
            <Field label="Thời lượng (tuần)" htmlFor="ai-weeks">
              <input
                id="ai-weeks"
                type="number"
                min="0"
                step="0.5"
                className={inputCls}
                value={form.durationWeeks || ''}
                onChange={(e) => setTiming('durationWeeks', e.target.value)}
              />
            </Field>
            <Field label="Hạn hoàn thành" htmlFor="ai-due">
              <input id="ai-due" type="date" className={inputCls} value={form.requiredDate || ''} onChange={set('requiredDate')} />
            </Field>
          </div>
          <div className="bg-btnPrimary/10 rounded-[6px] px-[11px] py-[9px] text-[12.5px]">
            {!auto ? (
              'Chọn ngày bắt đầu và số tuần để bảng tính hạn hoàn thành.'
            ) : (
              <>
                Bắt đầu <strong>{day(form.startDate)}</strong> · {form.durationWeeks} tuần → hạn <strong>{day(auto)}</strong>
                {form.requiredDate !== auto && (
                  <button
                    type="button"
                    className={clsx(btnCls('default', true), 'ms-[8px]')}
                    onClick={() => setForm({ ...form, requiredDate: auto })}
                  >
                    Điền hạn theo thời lượng
                  </button>
                )}
              </>
            )}
            {sev && (
              <div className={clsx('mt-[6px] font-[600]', sev === 'red' ? 'text-[#FF5A52]' : 'text-[#D08A22]')}>
                {sev === 'red' ? 'Đã quá hạn.' : 'Còn dưới 7 ngày đến hạn.'}
              </div>
            )}
          </div>
        </Fieldset>

        <Field label="Ghi chú" htmlFor="ai-notes">
          <textarea id="ai-notes" className={clsx(inputCls, 'h-[80px] py-[8px]')} value={form.notes || ''} onChange={set('notes')} />
        </Field>

        <div className="flex gap-[8px]">
          <button type="submit" className={btnCls('primary')} disabled={busy}>
            {busy ? 'Đang lưu…' : id ? 'Lưu' : 'Tạo dự án'}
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
      toaster.show('Đã lưu cài đặt', 'success');
      onSaved();
      onClose();
    } catch (err: any) {
      toaster.show(err.message, 'warning');
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      <h2 className="m-0 text-[17px] font-[800]">Cài đặt cột</h2>
      <Fieldset legend="Giới hạn chạy cùng lúc">
        <div className="grid grid-cols-2 gap-[12px]">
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
      </Fieldset>
      <Fieldset legend="Các cột giai đoạn">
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
            <input aria-label="Tên cột" className={clsx(inputCls, 'flex-1')} value={s.name} onChange={(e) => setStage(i, { name: e.target.value })} />
            <button type="button" className={btnCls('default', true)} disabled={i === 0} onClick={() => move(i, -1)}>
              ↑
            </button>
            <button type="button" className={btnCls('default', true)} disabled={i === draft.stages.length - 1} onClick={() => move(i, 1)}>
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
              <input type="checkbox" className="ms-[12px]" checked={!!s.done} onChange={(e) => setStage(i, { done: e.target.checked })} />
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
                stages: [...draft.stages, { id: `cot-${Date.now().toString(36)}-${nextId.current++}`, name: 'Cột mới', color: STAGE_COLORS[0] }],
              })
            }
          >
            + Thêm cột
          </button>
        </div>
      </Fieldset>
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

const Chip: FC<{ sev: string; label: string; n: number; pressed?: boolean; onClick?: () => void }> = ({ sev, label, n, pressed, onClick }) => {
  const cls = clsx(
    'inline-flex items-center gap-[6px] rounded-full px-[11px] py-[5px] text-[12.5px] font-[600] border',
    SEV_CLS[sev],
    pressed ? 'border-current' : 'border-transparent'
  );
  const body = (
    <>
      {label} <b className="font-mono font-[600] tabular-nums">{n}</b>
    </>
  );
  return onClick ? (
    <button type="button" className={cls} aria-pressed={!!pressed} onClick={onClick}>
      {body}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  );
};

const Select: FC<{ label: string; value: string; first: string; options: [string, string][]; onChange: (v: string) => void }> = ({
  label,
  value,
  first,
  options,
  onChange,
}) => (
  <select aria-label={label} className={clsx(inputCls, 'flex-[0_1_190px]')} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{first}</option>
    {options.map(([v, l]) => (
      <option key={v} value={v}>
        {l}
      </option>
    ))}
  </select>
);

type Af = '' | 'late' | 'soon' | 'nodate' | 'nopic';

export const AiBoardComponent: FC = () => {
  const { data: config, mutate: mutateConfig } = useAiConfig();
  const { data: projects, mutate } = useAiProjects();
  const api = useAiApi();
  const toaster = useToaster();
  const [view, setViewState] = useState<View>('board');
  const [pic, setPic] = useState('');
  const [fStage, setFStage] = useState('');
  const [query, setQuery] = useState('');
  const [af, setAf] = useState<Af>('');
  const [editing, setEditing] = useState<Partial<AiProject> | null>(null);
  const [settings, setSettings] = useState(false);
  const [mcp, setMcp] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [collapsed, setCollapsed] = useState<string[]>([]);

  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY) as View | null;
      if (v && VIEWS.some(([k]) => k === v)) setViewState(v);
      const c = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '[]');
      if (Array.isArray(c)) setCollapsed(c);
    } catch {
      /* trình duyệt chặn localStorage — giữ mặc định */
    }
  }, []);
  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* bỏ qua */
    }
  };
  const toggleCol = (id: string) =>
    setCollapsed((cur) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next));
      } catch {
        /* bỏ qua */
      }
      return next;
    });

  const stageOf = useCallback((p: AiProject) => config?.stages.find((s) => s.id === p.status), [config]);
  const all = projects || [];
  const pics = useMemo(() => Array.from(new Set(all.map((p) => p.pic || '').filter(Boolean))).sort(), [all]);
  const sum = useMemo(() => {
    const open = all.filter((p) => !stageOf(p)?.done);
    return {
      late: open.filter((p) => sevOf(p, stageOf(p)) === 'red').length,
      soon: open.filter((p) => sevOf(p, stageOf(p)) === 'amber').length,
      nodate: open.filter((p) => !p.requiredDate).length,
      nopic: all.filter((p) => !p.pic).length,
      running: all.filter((p) => stageOf(p)?.limited).length,
      done: all.filter((p) => stageOf(p)?.done).length,
    };
  }, [all, stageOf]);

  if (!config?.stages || !projects) {
    return <div className="p-[20px] text-textItemBlur">Đang tải…</div>;
  }

  const q = query.trim().toLowerCase();
  const shown = projects.filter((p) => {
    const st = stageOf(p);
    if (pic && p.pic !== pic) return false;
    if (fStage && p.status !== fStage) return false;
    if (q && !`${p.name} ${p.domain} ${p.notes} ${p.value}`.toLowerCase().includes(q)) return false;
    if (af === 'late') return sevOf(p, st) === 'red';
    if (af === 'soon') return sevOf(p, st) === 'amber';
    if (af === 'nodate') return !st?.done && !p.requiredDate;
    if (af === 'nopic') return !p.pic;
    return true;
  });
  const toggleAf = (k: Af) => setAf((v) => (v === k ? '' : k));
  const limited = config.stages.filter((s) => s.limited).map((s) => s.name);
  const preset: Partial<AiProject> = pic ? { pic } : {};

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
      toaster.show(`Đã chuyển sang “${config.stages.find((s) => s.id === status)?.name}”`, 'success');
    } catch (e: any) {
      toaster.show(e.message, 'warning');
    }
    mutate();
  };

  const quickAdd = async (p: Partial<AiProject>) => {
    const full = checkAiLimit(config, projects, null, p);
    if (full) {
      toaster.show(full, 'warning');
      setEditing(p);
      return false;
    }
    try {
      await api('/projects', 'POST', p);
      trackFeature('du-an-ai.tao');
      await mutate();
      toaster.show(`Đã tạo dự án “${p.name}”`, 'success');
      return true;
    } catch (e: any) {
      toaster.show(e.message, 'warning');
      setEditing(p);
      return false;
    }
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

  let content: ReactNode = null;
  if (view === 'board')
    content = (
      <DNDProvider>
        <div className="flex gap-[10px] overflow-x-auto items-start pb-[24px]">
          {config.stages.map((stage, index) => (
            <Column
              key={stage.id}
              index={index}
              stage={stage}
              config={config}
              projects={projects}
              collapsed={collapsed.includes(stage.id)}
              preset={preset}
              onToggle={() => toggleCol(stage.id)}
              items={shown
                .filter((p) => p.status === stage.id)
                .sort((a, b) => (a.requiredDate || '9999').localeCompare(b.requiredDate || '9999'))}
              onMove={moveTo}
              onOpen={setEditing}
              onAdd={quickAdd}
            />
          ))}
        </div>
      </DNDProvider>
    );
  if (view === 'list') content = <ListView config={config} list={shown} onOpen={setEditing} />;

  return (
    <div className="bg-newBgColorInner flex-1 flex flex-col min-w-0 text-[14px] leading-[1.45] text-textColor">
      <header className="border-b border-newBgLineColor px-[16px]">
        <div className="flex flex-wrap items-center gap-x-[16px] gap-y-[10px] py-[12px]">
          <h1 className="m-0 text-[18px] font-[800] tracking-[-.01em]">
            Dự án team AI
            <small className="block text-[12px] font-[500] text-textItemBlur tracking-normal">
              {config.stages.map((s) => s.name).join(' → ')} · Trường Việt Anh
            </small>
          </h1>
          <div className="flex-1" />
          <div className="flex flex-wrap bg-newBgColor rounded-[8px] p-[3px] gap-[2px]" role="group" aria-label="Chế độ xem">
            {VIEWS.map(([k, l]) => (
              <button
                key={k}
                type="button"
                aria-pressed={view === k}
                onClick={() => setView(k)}
                className={clsx(
                  'px-[12px] py-[6px] rounded-[6px] text-[13px] font-[600]',
                  view === k ? 'bg-newBgColorInner text-textColor shadow-sm' : 'text-textItemBlur hover:text-textColor'
                )}
              >
                {l}
              </button>
            ))}
          </div>
          <button type="button" className={btnCls()} onClick={() => setSettings(true)}>
            Cài đặt cột
          </button>
          {/* Lối vào kín đáo: kết nối agent AI qua MCP (tạo khoá + hướng dẫn + file tải) */}
          <button
            type="button"
            title="Kết nối agent AI (MCP)"
            aria-label="Kết nối agent AI (MCP)"
            onClick={() => setMcp(true)}
            className="h-[36px] w-[36px] inline-flex items-center justify-center rounded-[8px] text-textItemBlur hover:text-btnPrimary hover:bg-newBgColor transition-colors"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M9 7V3M15 7V3M6 7h12v4a6 6 0 0 1-12 0V7Zm6 10v4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button type="button" className={btnCls('primary')} onClick={() => setEditing({ status: config.stages[0].id, ...preset })}>
            + Thêm dự án
          </button>
        </div>
        <div className="flex flex-wrap gap-[8px] pb-[12px]">
          <input
            type="search"
            aria-label="Tìm kiếm"
            placeholder="Tìm tên dự án, domain, ghi chú…"
            className={clsx(inputCls, 'flex-[1_1_200px]')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Select label="Lọc theo người" value={pic} first="Tất cả người" options={pics.map((p) => [p, p])} onChange={setPic} />
          <Select
            label="Lọc theo giai đoạn"
            value={fStage}
            first="Mọi giai đoạn"
            options={config.stages.map((s) => [s.id, s.name])}
            onChange={setFStage}
          />
        </div>
      </header>

      <main className="px-[16px] min-w-0">
        <div className="flex flex-wrap gap-[8px] pt-[14px] pb-[4px]">
          <Chip sev={sum.late ? 'red' : 'green'} label="Quá hạn" n={sum.late} pressed={af === 'late'} onClick={() => toggleAf('late')} />
          <Chip sev={sum.soon ? 'amber' : 'green'} label="Đến hạn trong 7 ngày" n={sum.soon} pressed={af === 'soon'} onClick={() => toggleAf('soon')} />
          <Chip sev={sum.nodate ? 'amber' : 'green'} label="Chưa có hạn" n={sum.nodate} pressed={af === 'nodate'} onClick={() => toggleAf('nodate')} />
          <Chip sev={sum.nopic ? 'amber' : 'green'} label="Chưa gán người" n={sum.nopic} pressed={af === 'nopic'} onClick={() => toggleAf('nopic')} />
          <Chip sev="" label="Đang chạy" n={sum.running} />
          <Chip sev="green" label="Đã xong" n={sum.done} />
        </div>
        <div className="text-[12.5px] text-textItemBlur pt-[2px] pb-[10px]">
          Quy tắc:{' '}
          {limited.length ? (
            <>
              cột <strong className="text-textColor">{limited.join(', ')}</strong> nhận tối đa{' '}
              <strong className="text-textColor">
                {config.limit} dự án {config.limitScope === 'team' ? 'cho cả team' : 'mỗi người'}
              </strong>{' '}
              cùng lúc (dự án cũ đang vượt vẫn giữ, chỉ chặn đưa thêm vào);{' '}
            </>
          ) : (
            'chưa cột nào áp giới hạn; '
          )}
          hạn = <strong className="text-textColor">ngày bắt đầu + số tuần</strong>, quá hạn viền đỏ, còn dưới 7 ngày viền vàng; cột đã xong
          không tính trễ.
        </div>
        {!projects.length && (
          <div className="border border-newBgLineColor rounded-[8px] p-[14px] mb-[12px] flex flex-wrap items-center gap-[10px] text-[13px]">
            Bảng đang trống. Có thể nạp danh sách dự án từ sheet “AI Project tracking” (tuần 27/11).
            <button type="button" className={btnCls('primary', true)} disabled={seeding} onClick={seed}>
              {seeding ? 'Đang nạp…' : 'Nạp từ sheet'}
            </button>
          </div>
        )}
        {content}
      </main>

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
      {mcp && <McpConnectSheet topic={AI_TOPIC} boardPath="/ai-board" onClose={() => setMcp(false)} />}
    </div>
  );
};
