'use client';

import { FC, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { trackFeature } from '@gitroom/frontend/components/usage/usage.tracker';
import { sevOf, today } from '@gitroom/frontend/components/media-board/logic';
import { SEV_CLS, btnCls, inputCls } from '@gitroom/frontend/components/media-board/ui';
import { McpConnectSheet } from '@gitroom/frontend/components/media-board/mcp.connect';
import { AI_TOPIC } from '@gitroom/frontend/components/media-board/mcp.guide';
import {
  AiConfig,
  AiProject,
  BoardId,
  RECENT,
  checkAiLimit,
  commentWindowName,
  commentsIn,
  durationLabel,
  mergeAiConfig,
  weekOf,
} from '@gitroom/helpers/utils/ai-board.logic';
import { membersOf } from '@gitroom/helpers/utils/members';
import { useAiApi, useAiConfig, useAiProjects, useAiSheetComments } from './ai-board.hooks';
import { AiKanbanView, QuickAddResult, aiAlerts } from './ai.kanban';
import { AiListView } from './ai.list';
import { AiEditorSheet } from './ai.editor';
import { AiSettingsSheet } from './ai.settings';
import { BoardContext, useBoard } from './board.context';

// ============================================================================
//  Bảng dự án team AI — CHÉP NGUYÊN khung media-board.component.tsx (đầu trang,
//  chế độ xem, bộ lọc, dải chip, dòng quy tắc, các sheet) cho đồng nhất với
//  Bảng sản xuất Media; dữ liệu qua API /ai-board, SWR + mutate() sau mỗi lần ghi.
// ============================================================================

type View = 'board' | 'list';
const VIEWS: [View, string][] = [
  ['board', 'Kanban'],
  ['list', 'Danh sách dự án'],
];
const VIEW_KEY = 'ai-view';

type SheetState =
  | { kind: 'editor'; key: number; id: string | null; preset?: Partial<AiProject>; errMsg?: string }
  | { kind: 'settings' }
  | { kind: 'mcp' }
  | null;

type Af = '' | 'red' | 'soon' | 'nodate' | 'nopic';

const Chip: FC<{
  sev: string;
  label: string;
  n: number;
  extra?: string;
  pressed?: boolean;
  onClick?: () => void;
}> = ({ sev, label, n, extra = '', pressed, onClick }) => {
  const cls = clsx(
    'inline-flex items-center gap-[6px] rounded-full px-[11px] py-[5px] text-[12.5px] font-[600] border',
    SEV_CLS[sev],
    pressed ? 'border-current' : 'border-transparent'
  );
  const body = (
    <>
      {label} <b className="font-mono font-[600] tabular-nums">{n}</b>
      {extra}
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

const Select: FC<{
  label: string;
  value: string;
  first: string;
  options: string[] | [string, string][];
  onChange: (v: string) => void;
  wide?: boolean;
}> = ({ label, value, first, options, onChange, wide }) => (
  <select
    aria-label={label}
    className={clsx(inputCls, wide ? 'flex-[0_1_260px]' : 'flex-[0_1_190px]')}
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    <option value="">{first}</option>
    {options.map((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      return (
        <option key={v} value={v}>
          {l}
        </option>
      );
    })}
  </select>
);

const csvCell = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const AiBoardComponent: FC<{ board?: BoardId }> = ({ board = 'ai' }) => (
  <BoardContext.Provider value={board}>
    <Board />
  </BoardContext.Provider>
);

const Board: FC = () => {
  const { id: board, meta } = useBoard();
  const toaster = useToaster();
  const toast = useCallback((m: string, ok = true) => toaster.show(m, ok ? 'success' : 'warning'), [toaster]);
  const cfg = useAiConfig();
  const prj = useAiProjects();
  const api = useAiApi();

  const [view, setViewState] = useState<View>('board');
  const [q, setQ] = useState('');
  const [fPerson, setFPerson] = useState('');
  const [fStage, setFStage] = useState('');
  const [alertFilter, setAlertFilter] = useState<Af>('');
  const [fCmt, setFCmt] = useState(''); // '' | '7d' | mốc tuần (thứ 2)
  const [sheet, setSheet] = useState<SheetState>(null);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY) as View | null;
      if (v && VIEWS.some(([k]) => k === v)) setViewState(v);
    } catch {
      /* trình duyệt chặn localStorage — giữ Kanban */
    }
  }, []);
  const setView = useCallback((v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* bỏ qua */
    }
  }, []);

  const loaded = prj.data !== undefined || !!prj.error;
  const projects = useMemo(() => prj.data || [], [prj.data]);
  const oldCmt = useAiSheetComments(board === 'ai' && loaded && projects.length > 0);
  const config: AiConfig = useMemo(() => mergeAiConfig(cfg.data, board), [cfg.data, board]);
  const stageOf = useCallback((p: AiProject) => config.stages.find((s) => s.id === p.status), [config]);

  /* ---------- bộ lọc ---------- */
  const people = useMemo(() => [...new Set(projects.flatMap((p) => [p.pic || '', ...membersOf(p.members)]).filter(Boolean))].sort(), [projects]);
  const fp = people.includes(fPerson) ? fPerson : '';
  const fs = config.stages.some((s) => s.id === fStage) ? fStage : '';

  // Lọc bình luận: 7 ngày qua, tuần này, tuần trước + các tuần cũ có bình luận.
  // Nhãn kèm số dự án có bình luận trong khung đó.
  const cmtOptions = useMemo(() => {
    const now = Date.now();
    const weeks = new Set([weekOf(now), weekOf(now - 7 * 86400e3)]);
    projects.forEach((p) => (p.commentDates || []).forEach((d) => weeks.add(weekOf(d))));
    return [RECENT, ...[...weeks].sort().reverse()].map((w) => {
      const n = projects.filter((p) => commentsIn(p, w, now) > 0).length;
      return [w, `${commentWindowName(w, now)} · ${n} dự án`] as [string, string];
    });
  }, [projects]);
  const fc = cmtOptions.some(([k]) => k === fCmt) ? fCmt : '';
  const cw = fc || RECENT; // khung đếm chấm đỏ trên thẻ
  const cmtSum = useMemo(() => {
    const hit = projects.filter((p) => commentsIn(p, cw) > 0);
    return { projects: hit.length, comments: hit.reduce((n, p) => n + commentsIn(p, cw), 0) };
  }, [projects, cw]);

  const visible = useMemo(() => {
    const k = q.trim().toLowerCase();
    return projects.filter((p) => {
      const st = stageOf(p);
      const a = aiAlerts(p, st);
      if (fp && p.pic !== fp && !membersOf(p.members).includes(fp)) return false;
      if (fs && p.status !== fs) return false;
      if (fc && !commentsIn(p, fc)) return false;
      if (k && !`${p.name} ${p.domain} ${p.prd || ''} ${p.lastComment?.content || ''} ${p.value} ${p.pic} ${p.members || ''}`.toLowerCase().includes(k)) return false;
      if (alertFilter === 'red') return sevOf(a) === 'red';
      if (alertFilter === 'soon') return !!p.requiredDate && a.some((x) => /đến hạn/.test(x[1]));
      if (alertFilter === 'nodate') return !st?.done && !p.requiredDate;
      if (alertFilter === 'nopic') return !p.pic;
      return true;
    });
  }, [projects, stageOf, q, fp, fs, fc, alertFilter]);

  /* ---------- tổng hợp ---------- */
  const sum = useMemo(() => {
    const open = projects.filter((p) => !stageOf(p)?.done);
    return {
      red: open.filter((p) => sevOf(aiAlerts(p, stageOf(p))) === 'red').length,
      soon: open.filter((p) => !!p.requiredDate && aiAlerts(p, stageOf(p)).some((x) => /đến hạn/.test(x[1]))).length,
      nodate: open.filter((p) => !p.requiredDate).length,
      nopic: projects.filter((p) => !p.pic).length,
      running: projects.filter((p) => stageOf(p)?.limited).length,
      done: projects.filter((p) => stageOf(p)?.done).length,
    };
  }, [projects, stageOf]);
  const toggleAf = (k: Af) => setAlertFilter((v) => (v === k ? '' : k));
  const limited = config.stages.filter((s) => s.limited).map((s) => s.name);

  /* ---------- ghi ---------- */
  const openEditor = useCallback((id: string | null, preset: Partial<AiProject> = {}, errMsg = '') => {
    setSheet({ kind: 'editor', key: Date.now(), id, preset, errMsg });
  }, []);
  const close = useCallback(() => setSheet(null), []);

  const move = useCallback(
    async (p: AiProject, status: string) => {
      const full = checkAiLimit(config, projects, p, { ...p, status });
      if (full) {
        toast(full, false);
        return;
      }
      try {
        await prj.mutate(
          async () => {
            await api(`/projects/${p.id}`, 'PATCH', { status });
            return undefined;
          },
          {
            optimisticData: (cur?: AiProject[]) => (cur || []).map((x) => (x.id === p.id ? { ...x, status } : x)),
            populateCache: false,
            revalidate: true,
            rollbackOnError: true,
          }
        );
        trackFeature('du-an-ai.chuyen-cot');
        toast('Đã chuyển sang “' + (config.stages.find((s) => s.id === status)?.name || status) + '”');
      } catch (e: any) {
        toast(e?.message || 'Chưa lưu được, thử lại sau ít giây.', false);
      }
    },
    [api, config, prj, projects, toast]
  );

  const onCreate = useCallback(
    async (body: Partial<AiProject>) => {
      await api('/projects', 'POST', body);
      trackFeature('du-an-ai.tao');
      await prj.mutate();
      close();
      toast('Đã tạo dự án');
    },
    [api, close, prj, toast]
  );
  const onSet = useCallback(
    async (id: string, body: Partial<AiProject>) => {
      await api(`/projects/${id}`, 'PATCH', body);
      trackFeature('du-an-ai.sua');
      await prj.mutate();
      close();
      toast('Đã lưu');
    },
    [api, close, prj, toast]
  );
  const onDelete = useCallback(
    async (id: string) => {
      try {
        await api(`/projects/${id}`, 'DELETE');
        trackFeature('du-an-ai.xoa');
        await prj.mutate();
        close();
        toast('Đã xoá dự án');
      } catch {
        toast('Chưa xoá được.', false);
      }
    },
    [api, close, prj, toast]
  );
  const onSaveConfig = useCallback(
    async (next: AiConfig) => {
      await api('/config', 'PUT', next);
      trackFeature('du-an-ai.cai-dat');
      await cfg.mutate();
      close();
      toast('Đã lưu cài đặt');
    },
    [api, cfg, close, toast]
  );

  const exportCsv = useCallback(() => {
    const head = [
      'Dự án',
      meta.linkLabel,
      meta.docLabel,
      'Phụ trách',
      'Người cùng làm',
      'Giai đoạn',
      'Bắt đầu',
      'Thời lượng',
      'Hạn',
      meta.valueLabel,
      'Bình luận mới nhất',
      'Số bình luận',
      `Bình luận ${commentWindowName(cw)}`,
    ];
    const lines = visible.map((p) =>
      [
        p.name,
        p.domain,
        p.prd,
        p.pic,
        p.members,
        stageOf(p)?.name || p.status,
        p.startDate,
        durationLabel(p),
        p.requiredDate,
        p.value,
        p.lastComment ? `${p.lastComment.author}: ${p.lastComment.content}` : '',
        p.commentCount || 0,
        commentsIn(p, cw),
      ]
        .map(csvCell)
        .join(',')
    );
    const blob = new Blob(['﻿' + [head.map(csvCell).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = `du-an-team-${board}-${today()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
  }, [visible, stageOf, cw, board, meta]);

  const addProject = () => openEditor(null, fp ? { pic: fp } : {});

  // Thêm nhanh trong cột Kanban: mặc định theo bộ lọc người đang chọn và làn;
  // chạy đúng luật giới hạn. Bị chặn → mở khung sửa đầy đủ kèm lời nhắc.
  const basePreset = useMemo(() => (fp ? { pic: fp } : {}), [fp]);
  const quickAdd = useCallback(
    async (preset: Partial<AiProject>): Promise<QuickAddResult> => {
      const full = checkAiLimit(config, projects, null, preset);
      if (full) {
        openEditor(null, preset, full);
        return 'editor';
      }
      try {
        await api('/projects', 'POST', preset);
        trackFeature('du-an-ai.tao');
        await prj.mutate();
        toast('Đã tạo dự án “' + preset.name + '”');
        return 'ok';
      } catch (e: any) {
        toast(e?.message || 'Chưa lưu được, thử lại sau ít giây.', false);
        return 'fail';
      }
    },
    [api, config, openEditor, prj, projects, toast]
  );

  const seed = async () => {
    setSeeding(true);
    try {
      await api('/seed', 'POST');
      await prj.mutate();
    } catch (e: any) {
      toast(e?.message || 'Chưa nạp được.', false);
    }
    setSeeding(false);
  };

  const seedComments = async () => {
    setSeeding(true);
    try {
      const r = await api('/seed-comments', 'POST');
      await Promise.all([prj.mutate(), oldCmt.mutate()]);
      toast(`Đã nạp ${r?.added || 0} bình luận cũ từ sheet`);
    } catch (e: any) {
      toast(e?.message || 'Chưa nạp được.', false);
    }
    setSeeding(false);
  };

  let content: ReactNode = null;
  if (view === 'board')
    content = (
      <AiKanbanView
        config={config}
        projects={projects}
        list={visible}
        loaded={loaded}
        basePreset={basePreset}
        cmtWindow={cw}
        onOpen={(id) => openEditor(id)}
        onMove={move}
        onAdd={quickAdd}
        onFull={(p) => openEditor(null, p)}
      />
    );
  if (view === 'list')
    content = (
      <AiListView config={config} list={visible} loaded={loaded} cmtWindow={cw} onOpen={(id) => openEditor(id)} onCsv={exportCsv} />
    );

  return (
    <div className="bg-newBgColorInner flex-1 flex flex-col min-w-0 text-[14px] leading-[1.45]">
      <header className="border-b border-newBgLineColor px-[16px]">
        <div className="flex flex-wrap items-center gap-x-[16px] gap-y-[10px] py-[12px]">
          <h1 className="m-0 text-[18px] font-[800] tracking-[-.01em]">
            {meta.title}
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
          <button type="button" className={btnCls()} onClick={() => setSheet({ kind: 'settings' })}>
            Cài đặt cột
          </button>
          {/* Lối vào kín đáo: kết nối agent AI qua MCP (tạo khoá + hướng dẫn + file tải) */}
          {board === 'ai' && (
          <button
            type="button"
            title="Kết nối agent AI (MCP)"
            aria-label="Kết nối agent AI (MCP)"
            onClick={() => setSheet({ kind: 'mcp' })}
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
          )}
          <button type="button" className={btnCls('primary')} onClick={addProject}>
            + Thêm dự án
          </button>
        </div>
        <div className="flex flex-wrap gap-[8px] pb-[12px]">
          <input
            type="search"
            aria-label="Tìm kiếm"
            placeholder="Tìm tên dự án, domain, ghi chú…"
            className={clsx(inputCls, 'flex-[1_1_200px]')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Select label="Lọc theo người" value={fp} first="Tất cả người" options={people} onChange={setFPerson} />
          <Select
            label="Lọc theo giai đoạn"
            value={fs}
            first="Mọi giai đoạn"
            options={config.stages.map((s) => [s.id, s.name] as [string, string])}
            onChange={setFStage}
          />
          <Select label="Lọc theo bình luận" value={fc} first="Mọi bình luận" options={cmtOptions} onChange={setFCmt} wide />
        </div>
      </header>

      <main className="px-[16px] min-w-0">
        <div className="flex flex-wrap gap-[8px] pt-[14px] pb-[4px]">
          <Chip sev={sum.red ? 'red' : 'green'} label="Đỏ: quá hạn / còn ≤1 ngày" n={sum.red} pressed={alertFilter === 'red'} onClick={() => toggleAf('red')} />
          <Chip sev={sum.soon ? 'amber' : 'green'} label="Đến hạn trong 3 ngày" n={sum.soon} pressed={alertFilter === 'soon'} onClick={() => toggleAf('soon')} />
          <Chip sev={sum.nodate ? 'amber' : 'green'} label="Chưa có hạn" n={sum.nodate} pressed={alertFilter === 'nodate'} onClick={() => toggleAf('nodate')} />
          <Chip sev={sum.nopic ? 'amber' : 'green'} label="Chưa gán người" n={sum.nopic} pressed={alertFilter === 'nopic'} onClick={() => toggleAf('nopic')} />
          <Chip
            sev={cmtSum.projects ? 'red' : 'green'}
            label={`Có bình luận ${commentWindowName(cw).toLowerCase()}`}
            n={cmtSum.projects}
            extra={cmtSum.comments ? ` dự án · ${cmtSum.comments} bình luận` : ' dự án'}
            pressed={!!fc}
            onClick={() => setFCmt(fc ? '' : RECENT)}
          />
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
              chạy cùng lúc (dự án cũ đang vượt vẫn giữ, chỉ chặn đưa thêm vào);{' '}
            </>
          ) : (
            'chưa cột nào áp giới hạn; '
          )}
          hạn hoàn thành = <strong className="text-textColor">ngày bắt đầu + số tuần</strong>; còn{' '}
          <strong className="text-textColor">3 ngày</strong> viền vàng, còn <strong className="text-textColor">1 ngày</strong> hoặc quá hạn viền đỏ; cột đã xong không tính trễ;{' '}
          <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-[4px] rounded-full bg-[#FF5A52] text-white text-[10px] font-[700] align-middle">
            2
          </span>{' '}
          trên thẻ = số bình luận trong <strong className="text-textColor">{commentWindowName(cw).toLowerCase()}</strong> (tuần tính
          thứ 2 → chủ nhật).
        </div>
        {fc && (
          <div className="bg-[#FF5A52]/10 px-[12px] py-[8px] rounded-[8px] text-[13px] mb-[8px] flex flex-wrap items-center gap-[10px]">
            <span>
              <strong>{commentWindowName(fc)}</strong>: {cmtSum.projects}/{projects.length} dự án có bình luận ({cmtSum.comments}{' '}
              bình luận). Bảng đang chỉ hiện các dự án này.
            </span>
            <button type="button" className="text-btnPrimary font-[600] hover:underline" onClick={() => setFCmt('')}>
              Bỏ lọc
            </button>
          </div>
        )}
        {(prj.error || cfg.error) && (
          <div className="bg-[#E8A33D]/15 text-[#D08A22] px-[12px] py-[10px] rounded-[8px] text-[13px] mt-[12px]">
            Không tải được dữ liệu bảng dự án. Tải lại trang để tiếp tục.
          </div>
        )}
        {board === 'ai' && loaded && !projects.length && !prj.error && (
          <div className="bg-btnPrimary/10 px-[12px] py-[10px] rounded-[8px] text-[13px] mt-[4px] mb-[6px] flex flex-wrap items-center gap-[10px]">
            Bảng đang trống. Có thể nạp danh sách dự án từ sheet “AI Project tracking” (tuần 27/11).
            <button type="button" className={btnCls('primary', true)} disabled={seeding} onClick={seed}>
              {seeding ? 'Đang nạp…' : 'Nạp từ sheet'}
            </button>
          </div>
        )}
        {!!oldCmt.data?.pending && (
          <div className="bg-btnPrimary/10 px-[12px] py-[10px] rounded-[8px] text-[13px] mt-[4px] mb-[6px] flex flex-wrap items-center gap-[10px]">
            Còn {oldCmt.data.pending} bình luận cũ trên sheet “AI Project tracking” chưa nạp vào các dự án (giữ tên người viết và
            ngày gốc).
            <button type="button" className={btnCls('primary', true)} disabled={seeding} onClick={seedComments}>
              {seeding ? 'Đang nạp…' : 'Nạp bình luận cũ'}
            </button>
          </div>
        )}
        {content}
      </main>

      {sheet?.kind === 'editor' && (
        <AiEditorSheet
          key={sheet.key}
          config={config}
          projects={projects}
          id={sheet.id}
          preset={sheet.preset}
          errMsg={sheet.errMsg}
          onClose={close}
          onCreate={onCreate}
          onSet={onSet}
          onDelete={onDelete}
          onComment={() => prj.mutate()}
          cmtWindow={cw}
        />
      )}
      {sheet?.kind === 'settings' && <AiSettingsSheet config={config} onClose={close} onSave={onSaveConfig} />}
      {sheet?.kind === 'mcp' && <McpConnectSheet topic={AI_TOPIC} boardPath="/ai-board" onClose={close} />}
    </div>
  );
};
