'use client';

import { FC, Fragment, useState } from 'react';
import { fmt, sevOf } from '@gitroom/frontend/components/media-board/logic';
import { ExtLink, Pill, btnCls } from '@gitroom/frontend/components/media-board/ui';
import { useBoard } from './board.context';
import { BOARDS, AiConfig, AiProject, RECENT, commentWindowName, commentsIn, prdKind, prdLinks } from '@gitroom/helpers/utils/ai-board.logic';
import { aiAlerts, projectUrl } from './ai.kanban';

// Danh sách dự án — CHÉP NGUYÊN khung media-board/list.tsx (nhóm, sắp xếp theo
// cột, Tải CSV), nhóm theo giai đoạn thay cho luồng.

const listCols = (meta: (typeof BOARDS)['ai']): [string, string][] => [
  ['name', 'Dự án'],
  ['domain', meta.linkLabel],
  ['prd', meta.docLabel],
  ['pic', 'Phụ trách'],
  ['startDate', 'Bắt đầu'],
  ['durationWeeks', 'Thời lượng'],
  ['requiredDate', 'Hạn'],
  ['value', meta.valueLabel],
  ['status', 'Giai đoạn'],
  ['comments', 'Bình luận'],
];

const cell = 'px-[9px] py-[7px] border-b border-newBgLineColor text-start align-top text-[12.5px]';
const mono = 'font-mono text-[11.5px] whitespace-nowrap tabular-nums';

export const AiListView: FC<{
  config: AiConfig;
  list: AiProject[];
  loaded: boolean;
  onOpen: (id: string) => void;
  onCsv: () => void;
  cmtWindow?: string;
}> = ({ config, list, loaded, onOpen, onCsv, cmtWindow = RECENT }) => {
  const { meta } = useBoard();
  const LIST_COLS = listCols(meta);
  const [showDone, setShowDone] = useState(false);
  const [sortKey, setSortKey] = useState('requiredDate');
  const [sortDir, setSortDir] = useState(1);
  const stageOf = (p: AiProject) => config.stages.find((s) => s.id === p.status);

  const rows = list.filter((p) => showDone || !stageOf(p)?.done);
  // Cột Bình luận xếp theo số bình luận mới (khung đang xem) trước, rồi tổng số.
  const val = (p: AiProject, k: string) =>
    k === 'comments'
      ? String(commentsIn(p, cmtWindow)).padStart(4, '0') + String(p.commentCount || 0).padStart(4, '0')
      : String((p as any)[k] || '');
  rows.sort(
    (a, b) =>
      (val(a, sortKey) || '~').localeCompare(val(b, sortKey) || '~', 'vi', { numeric: true }) * sortDir || a.name.localeCompare(b.name, 'vi')
  );
  const groups = new Map<string, AiProject[]>();
  rows.forEach((p) => {
    if (!groups.has(p.status)) groups.set(p.status, []);
    groups.get(p.status)!.push(p);
  });
  const order = [...config.stages.map((s) => s.id), ...[...groups.keys()].filter((k) => !config.stages.some((s) => s.id === k))];
  const sortBy = (k: string) => {
    if (sortKey === k) setSortDir((d) => d * -1);
    else {
      setSortKey(k);
      setSortDir(1);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-[8px] items-center py-[8px]">
        <label className="text-[12px] text-textItemBlur flex items-center gap-[6px]">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Hiện cả dự án đã xong
        </label>
        <span className="flex-1" />
        <button type="button" className={btnCls()} onClick={onCsv}>
          Tải CSV
        </button>
      </div>
      <div className="overflow-x-auto pt-[4px] pb-[32px]">
        {!rows.length ? (
          <div className="text-[12px] text-textItemBlur py-[12px] text-center">
            {loaded ? 'Không có dự án nào khớp bộ lọc.' : 'Đang tải…'}
          </div>
        ) : (
          <table className="border-collapse w-full min-w-[980px] bg-newBgColorInner border border-newBgLineColor">
            <thead>
              <tr>
                {LIST_COLS.map(([k, l]) => (
                  <th
                    key={k}
                    onClick={() => sortBy(k)}
                    className="px-[9px] py-[7px] border-b border-newBgLineColor text-start bg-newBgColor text-[11.5px] uppercase tracking-[.04em] cursor-pointer whitespace-nowrap select-none"
                  >
                    {l}
                    {sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {order.map((g) => {
                const items = groups.get(g);
                if (!items) return null;
                const st = config.stages.find((s) => s.id === g);
                return (
                  <Fragment key={g}>
                    <tr>
                      <td colSpan={LIST_COLS.length} className={`${cell} bg-btnPrimary/10 font-[700] text-[13px]`}>
                        {st?.name || g} — {items.length} dự án
                      </td>
                    </tr>
                    {items.map((p) => {
                      const sv = sevOf(aiAlerts(p, st));
                      const url = projectUrl(p.domain);
                      const fresh = commentsIn(p, cmtWindow);
                      return (
                        <tr
                          key={p.id}
                          className="cursor-pointer hover:bg-newBgColor"
                          onClick={(e) => {
                            if ((e.target as HTMLElement).closest('a')) return;
                            onOpen(p.id);
                          }}
                        >
                          <td className={cell}>{p.name}</td>
                          <td className={cell}>{url ? <ExtLink href={url}>{p.domain}</ExtLink> : p.domain || ''}</td>
                          <td className={cell}>
                            {prdLinks(p.prd).map((l, i) => (projectUrl(l) ? <span key={i} className="mr-[6px]"><ExtLink href={projectUrl(l) as string}>{prdKind(l)}</ExtLink></span> : null))}
                          </td>
                          <td className={cell}>
                            {p.pic || '—'}
                            {!!p.members && <div className="text-textItemBlur">+ {p.members}</div>}
                          </td>
                          <td className={`${cell} ${mono}`}>{fmt(p.startDate)}</td>
                          <td className={`${cell} ${mono}`}>{p.durationWeeks ? p.durationWeeks + ' tuần' : '—'}</td>
                          <td className={`${cell} ${mono}`}>{fmt(p.requiredDate)}</td>
                          <td className={cell}>{p.value || ''}</td>
                          <td className={cell}>
                            <Pill sev={sv || (st?.done ? 'green' : '')}>{st?.name || p.status}</Pill>
                          </td>
                          <td className={`${cell} text-textItemBlur`}>
                            {fresh > 0 && (
                              <span
                                title={`${fresh} bình luận trong ${commentWindowName(cmtWindow).toLowerCase()}`}
                                className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-[4px] me-[6px] rounded-full bg-[#FF5A52] text-white text-[10.5px] font-[700] tabular-nums"
                              >
                                {fresh}
                              </span>
                            )}
                            {p.lastComment ? `${p.commentCount} · ${p.lastComment.author}: ${p.lastComment.content}` : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
};
