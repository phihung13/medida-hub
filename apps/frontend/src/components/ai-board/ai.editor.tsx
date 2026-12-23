'use client';

import { FC, FormEvent, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { fmt, today } from '@gitroom/frontend/components/media-board/logic';
import { Field, Fieldset, Sheet, btnCls, inputCls } from '@gitroom/frontend/components/media-board/ui';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { trackFeature } from '@gitroom/frontend/components/usage/usage.tracker';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import {
  AiConfig,
  AiProject,
  RECENT,
  addDays,
  daysBetween,
  daysOf,
  daysOfWeeks,
  durationLabel,
  weeksOfDays,
  checkAiLimit,
  prdKind,
  prdLinks,
  commentWindowName,
  inCommentWindow,
  weekOf,
} from '@gitroom/helpers/utils/ai-board.logic';
import { useAiApi, useAiComments } from './ai-board.hooks';
import { useBoard } from './board.context';
import { PeoplePicker } from '@gitroom/frontend/components/media-board/people.picker';
import { joinMembers, membersOf } from '@gitroom/helpers/utils/members';

// ============================================================================
//  Khung sửa dự án — CHÉP NGUYÊN khung media-board/editor.sheet.tsx (nhóm
//  Fieldset, ô hộp gợi ý tính hạn, nút xoá bấm 2 lần, Huỷ / Lưu thay đổi),
//  thêm phần Bình luận ở đầu (mới nhất trên cùng). Ô Ghi chú cũ đã gộp vào
//  bình luận: mỗi cập nhật là một bình luận có người viết + ngày.
// ============================================================================

type Form = {
  name: string;
  domain: string;
  prd: string;
  pic: string;
  members: string;
  value: string;
  startDate: string;
  durationWeeks: string;
  durationDays: string;
  requiredDate: string;
  status: string;
  notes: string;
};

const s = (v: any) => (v === undefined || v === null ? '' : String(v));

// Bình luận mới nhất trên cùng, mỗi cái ghi tên tuần; cái nằm trong khung đang
// xem (mặc định 7 ngày qua) được tô đỏ + nhãn "mới". Ô viết nằm trên danh sách;
// bấm "Lưu thay đổi" khi còn chữ trong ô thì bình luận cũng được gửi.
const Comments: FC<{
  projectId: string;
  cw: string;
  text: string;
  setText: (v: string) => void;
  onChange: () => void;
}> = ({ projectId, cw: w, text, setText, onChange }) => {
  const { data, mutate } = useAiComments(projectId);
  const api = useAiApi();
  const toaster = useToaster();
  const user = useUser();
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

  const list = [...(data || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const fresh = list.filter((c) => inCommentWindow(c.createdAt, w)).length;
  return (
    <Fieldset
      legend={`Bình luận${list.length ? ` · ${list.length}` : ''}${
        fresh ? ` (${fresh} trong ${commentWindowName(w).toLowerCase()})` : ''
      }`}
    >
      <textarea
        aria-label="Viết bình luận"
        rows={3}
        placeholder="Cập nhật tiến độ tuần này, việc cần làm, vướng mắc…"
        className={clsx(inputCls, 'h-auto py-[7px]')}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex justify-end">
        <button
          type="button"
          className={btnCls('primary')}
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
      {!list.length && <div className="text-[12px] text-textItemBlur">Chưa có bình luận.</div>}
      {list.map((c) => {
        const isNew = inCommentWindow(c.createdAt, w);
        return (
          <div
            key={c.id}
            className={clsx(
              'bg-newBgColor rounded-[8px] px-[10px] py-[8px] text-[13px]',
              isNew && 'border-s-[3px] border-s-[#FF5A52]'
            )}
          >
            <div className="flex flex-wrap items-center gap-x-[8px] text-[11.5px] text-textItemBlur">
              {isNew && (
                <span className="text-[10.5px] font-[700] px-[6px] rounded-full bg-[#FF5A52] text-white">mới</span>
              )}
              <b className="text-textColor">{c.author}</b>
              <span>{new Date(c.createdAt).toLocaleString('vi-VN')}</span>
              <span>· {commentWindowName(weekOf(c.createdAt))}</span>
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
        );
      })}
    </Fieldset>
  );
};

export const AiEditorSheet: FC<{
  config: AiConfig;
  projects: AiProject[];
  id: string | null;
  preset?: Partial<AiProject>;
  errMsg?: string;
  onClose: () => void;
  onCreate: (body: Partial<AiProject>) => Promise<void>;
  onSet: (id: string, body: Partial<AiProject>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onComment: () => void;
  cmtWindow?: string;
}> = ({ config, projects, id, preset = {}, errMsg = '', onClose, onCreate, onSet, onDelete, onComment, cmtWindow = RECENT }) => {
  const uid = useId();
  const { meta } = useBoard();
  const base = id ? projects.find((p) => p.id === id) || null : null;
  // Khởi tạo form đúng 1 lần khi mở sheet (sheet được mount lại cho mỗi thẻ).
  const [f, setF] = useState<Form>(() => {
    const c: Partial<AiProject> = { status: config.stages[0]?.id, ...(base || {}), ...preset };
    return {
      name: s(c.name),
      domain: s(c.domain),
      prd: s(c.prd),
      pic: s(c.pic),
      members: s(c.members),
      value: s(c.value),
      startDate: s(c.startDate),
      durationWeeks: s(c.durationWeeks) || weeksOfDays(daysOf(c) || daysBetween(c.startDate, c.requiredDate)),
      durationDays: daysOf(c) || daysBetween(c.startDate, c.requiredDate),
      requiredDate: s(c.requiredDate),
      status: s(c.status),
      notes: '',
    };
  });
  const [err, setErr] = useState(errMsg);
  const [saving, setSaving] = useState(false);
  const [armed, setArmed] = useState(false);
  const api = useAiApi();
  const errRef = useRef<HTMLDivElement>(null);
  const toaster = useToaster();
  const doFetch = useFetch();
  const [upl, setUpl] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Không có link: tải file lên Hub, link của file được thêm vào ô PRD.
  const uploadPrd = async (files: FileList | null) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    setUpl(true);
    const added: string[] = [];
    for (const file of list) {
      try {
        const fd = new FormData();
        fd.append('file', file, file.name);
        const res = await doFetch('/media/upload-doc', { method: 'POST', body: fd });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.path) throw new Error(data?.message || '');
        added.push(data.path);
      } catch (e: any) {
        toaster.show(`${file.name}: ${e?.message || 'chưa tải lên được'}`, 'warning');
      }
    }
    if (added.length) setF((p) => ({ ...p, prd: [p.prd.trim(), ...added].filter(Boolean).join('\n') }));
    setUpl(false);
    if (fileRef.current) fileRef.current.value = '';
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  const read = (): Partial<AiProject> => ({
    ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])),
  });
  const fail = (m: string) => {
    setErr(m);
    setTimeout(() => errRef.current?.scrollIntoView({ block: 'nearest' }), 0);
  };

  /* ---- gợi ý tính trực tiếp từ dữ liệu đang nhập ---- */
  const d = read();
  const stage = config.stages.find((x) => x.id === d.status);
  const auto = addDays(d.startDate, d.durationDays);
  const t = today();
  const dlWarn: string[] = [];
  if (!stage?.done) {
    if (d.requiredDate && d.requiredDate < t) dlWarn.push('hạn hoàn thành đã qua');
    if (d.startDate && d.requiredDate && d.startDate > d.requiredDate) dlWarn.push('ngày bắt đầu đang muộn hơn hạn');
    if (auto && d.requiredDate && d.requiredDate < auto) dlWarn.push('hạn đang sớm hơn thời lượng đã khai');
  }
  const limitErr = checkAiLimit(config, projects, base, d);
  const team = config.limitScope === 'team';
  const capHint =
    stage?.limited && !limitErr
      ? `${team ? 'Cả team' : d.pic || 'Người chưa gán'} đang có ${
          projects.filter((p) => p.status === stage.id && p.id !== base?.id && (team || (p.pic || '') === (d.pic || ''))).length
        }/${config.limit} dự án ở “${stage.name}”.`
      : '';
  const fillDue = () => {
    if (auto) setF((p) => ({ ...p, requiredDate: auto }));
  };
  // Đã tự chọn hạn → đổi ngày bắt đầu thì giữ hạn, tính lại số tuần.
  const dueTyped = useRef(false);
  const setDue = (e: { target: { value: string } }) => {
    dueTyped.current = !!e.target.value;
    setF((p) => {
      const n = { ...p, requiredDate: e.target.value };
      if (n.startDate && n.requiredDate) {
        n.durationDays = daysBetween(n.startDate, n.requiredDate);
        n.durationWeeks = weeksOfDays(n.durationDays);
      }
      return n;
    });
  };
  // Đổi ngày bắt đầu / số tuần: hạn đang trống hoặc đang đúng bằng hạn tự tính thì tính lại.
  const setTiming = (k: 'startDate' | 'durationWeeks' | 'durationDays') => (e: { target: { value: string } }) =>
    setF((p) => {
      const v = e.target.value;
      const prevAuto = addDays(p.startDate, p.durationDays);
      const n = { ...p, [k]: v };
      if (k === 'durationWeeks') n.durationDays = daysOfWeeks(v);
      if (k === 'durationDays') n.durationWeeks = weeksOfDays(v);
      // Chỉ nhập thời lượng mà chưa có ngày bắt đầu: mặc định bắt đầu hôm nay rồi tự tính hạn.
      if (k !== 'startDate' && !n.startDate && parseInt(n.durationDays, 10) > 0) n.startDate = today();
      const a = addDays(n.startDate, n.durationDays);
      const keepDue = k === 'startDate' && p.requiredDate && (dueTyped.current || p.requiredDate !== prevAuto);
      if (keepDue) {
        n.durationDays = daysBetween(n.startDate, n.requiredDate);
        n.durationWeeks = weeksOfDays(n.durationDays);
      } else if (a && (k !== 'startDate' || !p.requiredDate || p.requiredDate === prevAuto)) {
        n.requiredDate = a;
        if (k !== 'startDate') dueTyped.current = false;
      }
      return n;
    });

  /* ---- sự kiện ---- */
  const remove = async () => {
    if (!base) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    await onDelete(base.id);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!d.name) return fail('Dự án cần có tên.');
    if (d.startDate && d.requiredDate && d.startDate > d.requiredDate) return fail('Ngày bắt đầu đang muộn hơn hạn hoàn thành.');
    if (limitErr) return fail(limitErr);
    setSaving(true);
    try {
      if (base) {
        // Chữ còn trong ô bình luận thì gửi luôn, không để mất khi bấm Lưu.
        if (f.notes.trim()) {
          await api(`/projects/${base.id}/comments`, 'POST', { content: f.notes });
          setF((p) => ({ ...p, notes: '' }));
          onComment();
        }
        const rest = { ...d };
        delete rest.notes;
        await onSet(base.id, rest);
      } else await onCreate(d);
    } catch (er: any) {
      setSaving(false);
      fail(er?.message || 'Chưa lưu được, thử lại sau ít giây.');
    }
  };

  /* ---- datalist ---- */
  const L = { people: `${uid}-people` };
  const people = [...new Set(projects.flatMap((p) => [p.pic || '', ...membersOf(p.members)]).filter(Boolean))].sort();
  const fid = (k: string) => `${uid}-${k}`;

  return (
    <Sheet onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-[14px]">
        <h2 className="m-0 text-[17px] font-[800]">{base ? 'Sửa dự án' : 'Thêm dự án'}</h2>
        <div ref={errRef}>
          {err && <div className="bg-[#FF5A52]/15 text-[#FF5A52] rounded-[6px] px-[11px] py-[9px] text-[13px] font-[600]">{err}</div>}
        </div>

        {base && (
          <Comments
            projectId={base.id}
            cw={cmtWindow}
            text={f.notes}
            setText={(v) => setF((p) => ({ ...p, notes: v }))}
            onChange={onComment}
          />
        )}

        <Fieldset legend="Dự án">
          <Field label="Tên dự án" htmlFor={fid('name')}>
            <input id={fid('name')} autoFocus required className={inputCls} value={f.name} onChange={set('name')} placeholder="VD: Chatbot tuyển sinh" />
          </Field>
          <Field label={meta.linkLabel} htmlFor={fid('domain')} help={meta.linkHelp}>
            <input id={fid('domain')} className={inputCls} value={f.domain} onChange={set('domain')} placeholder="VD: bevui.truongvietanh.com" />
          </Field>
          <Field
            label={`${meta.docLabel}${prdLinks(f.prd).length ? ` · ${prdLinks(f.prd).length > 1 ? prdLinks(f.prd).length + ' link' : prdKind(f.prd)}` : ''}`}
            htmlFor={fid('prd')}
            help="Dán link tài liệu yêu cầu sản phẩm: Google Drive / Docs / Sheets, artifact Claude, hoặc link file html, word, excel (để file trên Drive rồi dán link chia sẻ). Nhiều file thì mỗi dòng một link."
          >
            <textarea id={fid('prd')} rows={Math.min(5, Math.max(2, prdLinks(f.prd).length + 1))} className={clsx(inputCls, 'h-auto py-[7px]')} value={f.prd} onChange={set('prd')} placeholder={'VD: https://docs.google.com/document/d/…\nMỗi file một dòng'} />
            <div className="mt-[6px] flex items-center gap-[8px]">
              <input ref={fileRef} type="file" multiple hidden accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.html,.htm,.rtf,.odt,.ods,.zip,.png,.jpg,.jpeg,.webp,.gif" onChange={(e) => uploadPrd(e.target.files)} />
              <button type="button" disabled={upl} className={btnCls('default', true)} onClick={() => fileRef.current?.click()}>
                {upl ? 'Đang tải lên…' : 'Tải file lên'}
              </button>
              <span className="text-[11px] text-textItemBlur">Khi không có link · tối đa 50 MB/file</span>
            </div>
          </Field>
        </Fieldset>

        <Fieldset legend="Thời gian · điền trước để tính hạn">
          <div className="grid grid-cols-[1fr_1.7fr_1fr] max-[520px]:grid-cols-1 gap-[12px]">
            <Field label="Ngày bắt đầu" htmlFor={fid('start')}>
              <input id={fid('start')} type="date" className={inputCls} value={f.startDate} onChange={setTiming('startDate')} />
            </Field>
            <Field label="Thời lượng" htmlFor={fid('weeks')}>
              <div className="flex items-center gap-[6px]">
                <input id={fid('weeks')} aria-label="Số tuần" type="number" min="0" step="any" className={inputCls} value={f.durationWeeks} onChange={setTiming('durationWeeks')} />
                <span className="text-[12px] text-textItemBlur">tuần</span>
                <input aria-label="Số ngày" type="number" min="0" step="1" className={inputCls} value={f.durationDays} onChange={setTiming('durationDays')} />
                <span className="text-[12px] text-textItemBlur">ngày</span>
              </div>
            </Field>
            <Field label="Hạn hoàn thành" htmlFor={fid('due')}>
              <input id={fid('due')} type="date" className={inputCls} value={f.requiredDate} onChange={setDue} />
            </Field>
          </div>
          <div className="bg-btnPrimary/10 rounded-[6px] px-[11px] py-[9px] text-[12.5px]">
            {!auto ? (
              'Chọn ngày bắt đầu + hạn → tự tính thời lượng; hoặc nhập số tuần / số ngày → tự tính hạn (ngày bắt đầu mặc định hôm nay).'
            ) : (
              <>
                Bắt đầu: <strong>{fmt(d.startDate)}</strong> · Thời lượng: <strong>{durationLabel(d)}</strong> · Hạn theo thời lượng:{' '}
                <strong>{fmt(auto)}</strong>{' '}
                {d.requiredDate !== auto && (
                  <button type="button" className={clsx(btnCls('default', true), 'ms-[6px]')} onClick={fillDue}>
                    Điền hạn theo thời lượng
                  </button>
                )}
              </>
            )}
            {dlWarn.length > 0 && (
              <>
                <br />
                <span className="text-[#FF5A52] font-[600]">{dlWarn.join('; ')}</span>
              </>
            )}
          </div>
        </Fieldset>

        <Fieldset legend="Người & giá trị">
          <div className="grid grid-cols-2 max-[520px]:grid-cols-1 gap-[12px]">
            <Field label="Người phụ trách (PIC)" htmlFor={fid('pic')}>
              <input id={fid('pic')} list={L.people} className={inputCls} value={f.pic} onChange={set('pic')} placeholder="VD: hung.nguyen" />
            </Field>
            <Field label="Người cùng làm" htmlFor={fid('members')}>
              <PeoplePicker id={fid('members')} value={f.members} options={people} exclude={f.pic.trim()} onChange={(v) => setF((p) => ({ ...p, members: v }))} />
            </Field>
            <Field label={meta.valueLabel} htmlFor={fid('value')}>
              <input id={fid('value')} className={inputCls} value={f.value} onChange={set('value')} placeholder={meta.valueHint} />
            </Field>
          </div>
        </Fieldset>

        <div className="grid grid-cols-2 max-[520px]:grid-cols-1 gap-[12px]">
          <Field label="Giai đoạn" htmlFor={fid('status')}>
            <select id={fid('status')} className={inputCls} value={f.status} onChange={set('status')}>
              {config.stages.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {limitErr ? (
          <div className="bg-[#FF5A52]/15 text-[#FF5A52] rounded-[6px] px-[11px] py-[9px] text-[12.5px] font-[600]">{limitErr}</div>
        ) : (
          capHint && <div className="bg-btnPrimary/10 rounded-[6px] px-[11px] py-[9px] text-[12.5px]">{capHint}</div>
        )}
        {!base && (
          <Field label="Bình luận đầu tiên" htmlFor={fid('notes')} help="Tình trạng, việc tuần này — lưu thành bình luận có tên + ngày.">
            <textarea id={fid('notes')} rows={3} className={clsx(inputCls, 'h-auto py-[7px]')} value={f.notes} onChange={set('notes')} />
          </Field>
        )}

        <div className="flex flex-wrap gap-[8px] justify-end">
          {base && (
            <button type="button" className={btnCls('danger')} onClick={remove}>
              {armed ? 'Bấm lần nữa để xoá' : 'Xoá dự án'}
            </button>
          )}
          <span className="flex-1" />
          <button type="button" className={btnCls()} onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" className={btnCls('primary')} disabled={saving}>
            {base ? 'Lưu thay đổi' : 'Tạo dự án'}
          </button>
        </div>
      </form>

      <datalist id={L.people}>
        {people.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </Sheet>
  );
};
