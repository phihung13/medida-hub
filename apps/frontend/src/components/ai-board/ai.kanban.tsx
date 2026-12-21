'use client';

import { FC, FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useDrag, useDrop } from 'react-dnd';
import { DNDProvider } from '@gitroom/frontend/components/launches/helpers/dnd.provider';
import { Alert, diffDays, fmt, safeUrl, sevOf, today } from '@gitroom/frontend/components/media-board/logic';
import { CardList } from '@gitroom/frontend/components/media-board/board.kanban';
import { AlertList, ExtLink, btnCls, inputCls } from '@gitroom/frontend/components/media-board/ui';
import {
  AiConfig,
  AiProject,
  AiStage,
  RECENT,
  addWeeks,
  weeksBetween,
  prdKind,
  prdLinks,
  checkAiLimit,
  commentWindowName,
  commentsIn,
} from '@gitroom/helpers/utils/ai-board.logic';
import { useBoard } from './board.context';

// ============================================================================
//  Kanban Bảng dự án team AI — CHÉP NGUYÊN khung media-board/board.kanban.tsx
//  (thanh "Nhóm theo", thẻ gọn, thu gọn cột, thêm nhanh, thẻ, menu ⋯), chỉ đổi
//  dữ liệu: video → dự án, STATUSES → config.stages, luật dựng → luật giới hạn.
//  Sửa giao diện bên Media thì sửa cả bên này cho đồng nhất.
// ============================================================================

const DND_TYPE = 'ai-board-card';
type GroupBy = 'none' | 'person';

// Tuỳ chọn hiển thị Kanban của từng người xem (không phải dữ liệu chung).
const PREFS_KEY = 'ai-kanban';
type Prefs = { group: GroupBy; compact: boolean; collapsed: string[] };
const DEFAULT_PREFS: Prefs = { group: 'none', compact: false, collapsed: [] };
const loadPrefs = (): Prefs => {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return DEFAULT_PREFS;
  }
};

const NO_PERSON = '(chưa gán)';

// Ô "Domain / link" có thể là URL đầy đủ, tên miền trần, hoặc ghi chú → link bấm được nếu có.
export const projectUrl = (d?: string) => {
  const s = String(d || '');
  const m = s.match(/https?:\/\/\S+/);
  if (m) return safeUrl(m[0]);
  const host = s.split(/\s/)[0];
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(host) ? safeUrl('https://' + host) : '';
};

// Cảnh báo của một dự án (như alertsFor bên Media). Cột "đã xong" không cảnh báo.
export const aiAlerts = (p: AiProject, stage?: AiStage, t = today()): Alert[] => {
  if (stage?.done) return [];
  const a: Alert[] = [];
  if (p.requiredDate) {
    const d = diffDays(t, p.requiredDate);
    if (d < 0) a.push(['red', `Quá hạn ${-d} ngày (hạn ${fmt(p.requiredDate)})`]);
    else if (d <= 3) a.push([d <= 1 ? 'red' : 'amber', d === 0 ? 'Đến hạn hôm nay' : `Còn ${d} ngày đến hạn`]);
  } else if (stage?.limited) a.push(['amber', 'Đang chạy nhưng chưa có hạn hoàn thành']);
  if (!p.pic) a.push(['amber', 'Chưa gán người phụ trách']);
  return a;
};

const Stat: FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex flex-col min-w-0">
    <span className="text-[10.5px] text-textItemBlur truncate">{label}</span>
    <span className={clsx('font-mono text-[12px] font-[600] tabular-nums truncate', !value && 'text-[#FF5A52]')}>
      {value || 'chưa điền'}
    </span>
  </div>
);

const LinkOr: FC<{ url?: string; label: string }> = ({ url, label }) =>
  url ? <ExtLink href={url}>{label}</ExtLink> : <span className="text-textItemBlur">{label}: —</span>;

// Menu "⋯" trên thẻ: chuyển sang cột bất kỳ (thay kéo–thả trên điện thoại /
// bàn phím) + mở thẻ.
const CardMenu: FC<{ p: AiProject; stages: AiStage[]; onOpen: (id: string) => void; onMove: (p: AiProject, s: string) => void }> = ({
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
    const scrolled = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', scrolled, true);
    return () => {
      window.removeEventListener('scroll', scrolled, true);
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Thao tác thẻ"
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
              onOpen(p.id);
            }}
          >
            Mở thẻ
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
                  onMove(p, s.id);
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
  compact: boolean;
  alt: boolean;
  cw: string;
  onOpen: (id: string) => void;
  onMove: (p: AiProject, status: string) => void;
}> = ({ p, stage, stages, compact, alt, cw, onOpen, onMove }) => {
  const ref = useRef<HTMLElement>(null);
  const [{ dragging }, drag] = useDrag(
    () => ({
      type: DND_TYPE,
      item: { id: p.id },
      collect: (m) => ({ dragging: m.isDragging() }),
    }),
    [p.id]
  );
  drag(ref);
  const { meta } = useBoard();
  const a = aiAlerts(p, stage),
    sev = sevOf(a);
  const idx = stages.findIndex((s) => s.id === stage.id);
  const next = idx >= 0 && idx < stages.length - 1 ? stages[idx + 1] : null;
  const reds = a.filter((x) => x[0] === 'red').length;
  const url = projectUrl(p.domain);
  const auto = addWeeks(p.startDate, p.durationWeeks);
  const fresh = commentsIn(p, cw);
  return (
    <article
      ref={ref}
      tabIndex={0}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button,[role=menu]')) return;
        onOpen(p.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(p.id);
      }}
      className={clsx(
        'relative border border-newBgLineColor rounded-[8px] px-[11px] cursor-pointer flex flex-col text-[13px] hover:border-btnPrimary focus-visible:outline focus-visible:outline-2 focus-visible:outline-btnPrimary transition-colors',
        compact ? 'py-[7px] gap-[4px]' : 'py-[10px] gap-[6px]',
        // so le kiểu bàn cờ để phân biệt các thẻ cạnh nhau
        alt ? 'bg-[color-mix(in_srgb,var(--new-btn-primary)_14%,var(--new-bgColorInner))]' : 'bg-newBgColorInner',
        sev === 'red' && 'border-s-[4px] border-s-[#FF5A52]',
        sev === 'amber' && 'border-s-[4px] border-s-[#E8A33D]',
        dragging && 'opacity-40'
      )}
    >
      {fresh > 0 && (
        <span
          title={`${fresh} bình luận trong ${commentWindowName(cw).toLowerCase()}`}
          aria-label={`${fresh} bình luận mới`}
          className="absolute -top-[7px] -start-[7px] z-[1] min-w-[20px] h-[20px] px-[5px] rounded-full bg-[#FF5A52] text-white text-[11px] font-[700] leading-none inline-flex items-center justify-center shadow-sm tabular-nums"
        >
          {fresh}
        </span>
      )}
      <div className="absolute end-[8px] top-[7px] flex gap-[4px]">
        {next && (
          <button
            type="button"
            title="Chuyển sang bước tiếp theo"
            aria-label="Chuyển sang bước tiếp theo"
            onClick={(e) => {
              e.stopPropagation();
              onMove(p, next.id);
            }}
            className="bg-newBgColor text-textItemBlur hover:text-btnPrimary rounded-[5px] text-[12px] leading-none px-[7px] py-[4px]"
          >
            →
          </button>
        )}
        <CardMenu p={p} stages={stages} onOpen={onOpen} onMove={onMove} />
      </div>
      <div className={clsx('font-[600] leading-[1.35] pe-[58px]', compact && 'line-clamp-2')}>{p.name || '(chưa đặt tên)'}</div>
      <div className="flex flex-wrap gap-x-[10px] gap-y-[4px] text-[12px] text-textItemBlur items-center">
        <span
          className={clsx(
            'text-[11px] font-[600] px-[7px] py-[1px] rounded-[4px]',
            p.pic ? 'bg-btnPrimary/15 text-btnPrimary' : 'bg-newBgColor text-textColor'
          )}
        >
          {p.pic || NO_PERSON}
        </span>
        {compact ? (
          a.length > 0 && (
            <span
              title={a.map((x) => x[1]).join('\n')}
              className={clsx(
                'text-[11px] font-[700] px-[6px] rounded-full',
                reds ? 'bg-[#FF5A52]/15 text-[#FF5A52]' : 'bg-[#E8A33D]/15 text-[#D08A22]'
              )}
            >
              ⚠ {a.length}
            </span>
          )
        ) : (
          <span className="break-all">{p.domain || 'Chưa có link'}</span>
        )}
      </div>
      {prdLinks(p.prd).some((l) => projectUrl(l)) && (
        <div className="flex flex-wrap items-center gap-x-[8px] gap-y-[2px] text-[12px]">
          <span className="font-[700] text-textItemBlur">{meta.docLabel}:</span>
          {prdLinks(p.prd).map((l, i) =>
            projectUrl(l) ? (
              <a key={i} href={projectUrl(l)} target="_blank" rel="noopener noreferrer" className="text-btnPrimary underline" onClick={(e) => e.stopPropagation()}>
                {prdKind(l)}
                {prdLinks(p.prd).length > 1 ? ` ${i + 1}` : ''}
              </a>
            ) : null
          )}
        </div>
      )}
      <div className="grid grid-cols-3 gap-[6px] border-y border-newBgLineColor py-[4px]">
        <Stat label="Thời lượng" value={p.durationWeeks ? p.durationWeeks + ' tuần' : ''} />
        <Stat label="Bắt đầu" value={p.startDate ? fmt(p.startDate) : ''} />
        <Stat label="Hạn" value={p.requiredDate ? fmt(p.requiredDate) : ''} />
      </div>
      {!compact && (
        <>
          <div className="flex flex-wrap gap-x-[10px] gap-y-[4px] text-[12px] text-textItemBlur">
            <span>Phụ trách: {p.pic || '—'}</span>
            {!!p.members && <span>Cùng làm: {p.members}</span>}
            <span>
              Bình luận: {p.commentCount || 0}
              {fresh > 0 && <b className="text-[#FF5A52] font-[700]"> · {fresh} mới</b>}
            </span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-[8px] gap-y-[1px] text-[12px] m-0">
            <dt className="text-textItemBlur">Bắt đầu</dt>
            <dd className="m-0 font-mono text-[11.5px] tabular-nums">
              {fmt(p.startDate)}
              {p.durationWeeks ? ' · ' + p.durationWeeks + ' tuần' : ''}
            </dd>
            <dt className="text-textItemBlur">Hạn</dt>
            <dd className="m-0 font-mono text-[11.5px] tabular-nums">
              {fmt(p.requiredDate)}
              {auto && auto !== p.requiredDate ? <span className="text-textItemBlur"> (theo thời lượng {fmt(auto)})</span> : null}
            </dd>
            <dt className="text-textItemBlur">Giai đoạn</dt>
            <dd className="m-0 text-[11.5px]">{stage.name}</dd>
          </dl>
          {p.value && <div className="text-[12px] text-textItemBlur">{meta.valueLabel}: {p.value}</div>}
          {p.lastComment && (
            <div className="text-[12px] text-textItemBlur line-clamp-2 break-words">
              💬 <b className="text-textColor">{p.lastComment.author}:</b> {p.lastComment.content}
            </div>
          )}
          <div className="flex flex-wrap gap-x-[10px] gap-y-[4px] text-[12px]">
            <LinkOr url={url} label="Mở sản phẩm" />
          </div>
          <AlertList alerts={a} />
        </>
      )}
    </article>
  );
};

// Kết quả thêm nhanh: ok = đã tạo (giữ form để gõ thẻ kế), editor = bị chặn
// nên đã mở khung sửa đầy đủ (đóng form), fail = lỗi mạng (giữ nguyên).
export type QuickAddResult = 'ok' | 'editor' | 'fail';

// Thêm nhanh ngay trong cột: tên + hạn. Bị chặn (vd chạm giới hạn) thì mở
// khung sửa đầy đủ kèm lời nhắc.
const QuickAdd: FC<{
  stage: AiStage;
  preset: Partial<AiProject>;
  onAdd: (preset: Partial<AiProject>) => Promise<QuickAddResult>;
  onFull: (preset: Partial<AiProject>) => void;
  onDone: () => void;
}> = ({ stage, preset, onAdd, onFull, onDone }) => {
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const data = () => ({ ...preset, name: name.trim(), requiredDate: date, status: stage.id });
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const r = await onAdd(data());
      if (r === 'ok') {
        setName('');
        setDate('');
      } else if (r === 'editor') onDone();
    } finally {
      setBusy(false);
    }
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onDone();
  };
  return (
    <form
      onSubmit={submit}
      onKeyDown={keys}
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
          aria-label="Hạn hoàn thành"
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
  empty: string;
  config: AiConfig;
  projects: AiProject[];
  compact: boolean;
  collapsed: boolean;
  preset: Partial<AiProject>;
  cw: string;
  onToggle: () => void;
  onOpen: (id: string) => void;
  onMove: (p: AiProject, status: string) => void;
  onAdd: (preset: Partial<AiProject>) => Promise<QuickAddResult>;
  onFull: (preset: Partial<AiProject>) => void;
}> = ({ index, stage, items, empty, config, projects, compact, collapsed, preset, cw, onToggle, onOpen, onMove, onAdd, onFull }) => {
  const ref = useRef<HTMLElement>(null);
  const [adding, setAdding] = useState(false);
  const [{ over, blocked }, drop] = useDrop(
    () => ({
      accept: DND_TYPE,
      drop: (item: { id: string }) => {
        const p = projects.find((x) => x.id === item.id);
        if (p && p.status !== stage.id) onMove(p, stage.id);
      },
      // Kéo qua cột giới hạn đã đầy → báo trước lý do.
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
  const reds = items.filter((p) => sevOf(aiAlerts(p, stage)) === 'red').length;
  const freshCards = items.filter((p) => commentsIn(p, cw) > 0).length;
  const freshTitle = `${freshCards} dự án có bình luận trong ${commentWindowName(cw).toLowerCase()}`;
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
        {reds > 0 && <span className="text-[10.5px] font-[700] text-[#FF5A52]">{reds}!</span>}
        {freshCards > 0 && (
          <span title={freshTitle} className="min-w-[18px] h-[18px] px-[4px] rounded-full bg-[#FF5A52] text-white text-[10.5px] font-[700] inline-flex items-center justify-center">
            {freshCards}
          </span>
        )}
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
        {reds > 0 && (
          <span title={`${reds} thẻ có cảnh báo đỏ`} className="text-[10.5px] font-[700] px-[6px] rounded-full bg-[#FF5A52]/15 text-[#FF5A52] shrink-0">
            {reds} đỏ
          </span>
        )}
        {freshCards > 0 && (
          <span title={freshTitle} className="text-[10.5px] font-[700] px-[6px] rounded-full bg-[#FF5A52] text-white shrink-0">
            💬 {freshCards}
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
      <div className="text-[11.5px] text-textItemBlur px-[12px] pb-[8px]">{hint}</div>
      {over && blocked && (
        <div className="mx-[8px] mb-[8px] text-[11.5px] font-[600] px-[8px] py-[5px] rounded-[6px] bg-[#FF5A52]/15 text-[#FF5A52]">
          Chưa vào được: {blocked}
        </div>
      )}
      <div className="flex flex-col gap-[8px] px-[8px] pb-[10px] flex-1">
        {adding ? (
          <QuickAdd stage={stage} preset={preset} onAdd={onAdd} onFull={onFull} onDone={() => setAdding(false)} />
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
          <CardList all>
            {items.map((p, i) => (
              <Card
                key={p.id}
                p={p}
                stage={stage}
                stages={config.stages}
                compact={compact}
                alt={(index + i) % 2 === 1}
                cw={cw}
                onOpen={onOpen}
                onMove={onMove}
              />
            ))}
          </CardList>
        ) : (
          <div className="text-[12px] text-textItemBlur py-[12px] px-[6px] text-center">{empty}</div>
        )}
      </div>
    </section>
  );
};

export const AiKanbanView: FC<{
  config: AiConfig;
  projects: AiProject[];
  list: AiProject[];
  loaded: boolean;
  basePreset: Partial<AiProject>;
  cmtWindow?: string; // khung đếm chấm đỏ bình luận: '7d' hoặc mốc tuần
  onOpen: (id: string) => void;
  onMove: (p: AiProject, status: string) => void;
  onAdd: (preset: Partial<AiProject>) => Promise<QuickAddResult>;
  onFull: (preset: Partial<AiProject>) => void;
}> = ({ config, projects, list, loaded, basePreset, cmtWindow = RECENT, onOpen, onMove, onAdd, onFull }) => {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  useEffect(() => setPrefs(loadPrefs()), []);
  const update = (p: Partial<Prefs>) =>
    setPrefs((cur) => {
      const next = { ...cur, ...p };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* trình duyệt chặn localStorage — chỉ nhớ trong phiên */
      }
      return next;
    });
  const toggleCol = (id: string) =>
    update({ collapsed: prefs.collapsed.includes(id) ? prefs.collapsed.filter((x) => x !== id) : [...prefs.collapsed, id] });

  // Ưu tiên theo hạn hoàn thành (dự án chưa có hạn xuống cuối), rồi theo tên.
  const sorted = [...list].sort(
    (x, y) => (x.requiredDate || '9999').localeCompare(y.requiredDate || '9999') || x.name.localeCompare(y.name, 'vi')
  );

  // Làn (swimlane): theo người phụ trách; "none" = 1 làn.
  const laneOf = (p: AiProject) => (prefs.group === 'person' ? p.pic || NO_PERSON : '');
  const lanes: string[] = (() => {
    if (prefs.group === 'none') return [''];
    const seen = [...new Set(sorted.map(laneOf))];
    return seen.sort((a, b) => (a === NO_PERSON ? 1 : b === NO_PERSON ? -1 : a.localeCompare(b, 'vi')));
  })();
  const lanePreset = (lane: string): Partial<AiProject> =>
    prefs.group === 'person' ? { ...basePreset, pic: lane === NO_PERSON ? '' : lane } : basePreset;

  const renderRow = (lane: string) => {
    const mine = prefs.group === 'none' ? sorted : sorted.filter((p) => laneOf(p) === lane);
    return (
      <div className="flex gap-[12px] min-w-min">
        {config.stages.map((s, index) => {
          const items = mine.filter((p) => p.status === s.id);
          const empty = !loaded
            ? 'Đang tải…'
            : index === 0 && !projects.length
            ? 'Chưa có dự án nào. Bấm “+ Thêm dự án” để tạo thẻ đầu tiên.'
            : 'Trống';
          return (
            <Column
              key={s.id}
              index={index}
              stage={s}
              items={items}
              empty={empty}
              config={config}
              projects={projects}
              compact={prefs.compact}
              collapsed={prefs.collapsed.includes(s.id)}
              preset={lanePreset(lane)}
              cw={cmtWindow}
              onToggle={() => toggleCol(s.id)}
              onOpen={onOpen}
              onMove={onMove}
              onAdd={onAdd}
              onFull={onFull}
            />
          );
        })}
      </div>
    );
  };

  const seg = (on: boolean) =>
    clsx(
      'px-[10px] py-[4px] rounded-[6px] text-[12px] font-[600]',
      on ? 'bg-newBgColorInner text-textColor shadow-sm' : 'text-textItemBlur hover:text-textColor'
    );

  return (
    <DNDProvider>
      <div className="flex flex-wrap items-center gap-[8px] pt-[6px] text-[12px] text-textItemBlur">
        <span>Nhóm theo</span>
        <div role="group" aria-label="Nhóm thẻ theo" className="flex bg-newBgColor rounded-[8px] p-[3px] gap-[2px]">
          {(
            [
              ['none', 'Không'],
              ['person', 'Người phụ trách'],
            ] as [GroupBy, string][]
          ).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={prefs.group === k} className={seg(prefs.group === k)} onClick={() => update({ group: k })}>
              {l}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-[6px] ms-[8px] cursor-pointer">
          <input type="checkbox" checked={prefs.compact} onChange={(e) => update({ compact: e.target.checked })} />
          Thẻ gọn
        </label>
        {prefs.collapsed.length > 0 && (
          <button type="button" className="ms-[8px] text-btnPrimary font-[600] hover:underline" onClick={() => update({ collapsed: [] })}>
            Mở lại {prefs.collapsed.length} cột đã thu gọn
          </button>
        )}
      </div>
      <div className="overflow-x-auto pt-[8px] pb-[32px] flex flex-col gap-[16px]">
        {lanes.map((lane) => {
          const n = prefs.group === 'none' ? 0 : sorted.filter((p) => laneOf(p) === lane).length;
          return (
            <div key={lane || 'all'} className="flex flex-col gap-[8px] min-w-min">
              {prefs.group !== 'none' && (
                <div className="sticky start-0 flex items-center gap-[8px] text-[13px] font-[700]">
                  <span className="w-[4px] h-[16px] rounded-full bg-btnPrimary" />
                  {lane}
                  <span className="font-mono text-[12px] font-[500] text-textItemBlur">{n} thẻ</span>
                </div>
              )}
              {renderRow(lane)}
            </div>
          );
        })}
      </div>
    </DNDProvider>
  );
};
