'use client';

import { FC, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useUser } from '@gitroom/frontend/components/layout/user.context';

// ============================================================================
//  "Foto Owl" trên thanh công cụ media: chọn sự kiện + ảnh trong tài khoản
//  Foto Owl (có tìm kiếm) → Hub tự tải ảnh gốc về thư viện và đính vào bài.
//  Backend: /media/fotoowl/{status,connect,disconnect,events,photos,import}.
// ============================================================================

type Ev = { id: number; name: string; date?: string; imageCount?: number };
type Ph = {
  id: number;
  name: string;
  width?: number;
  height?: number;
  size?: number;
  thumb: string | null;
  original: string | null;
  high: string | null;
};

const mb = (n?: number) => (n ? `${(n / 1048576).toFixed(1)} MB` : '');
const dmy = (s?: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || '');
  return m ? `${m[3]}${m[2]}${m[1]}` : '';
};

const SNIPPET =
  "indexedDB.open('firebaseLocalStorageDb').onsuccess=e=>{e.target.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll().onsuccess=g=>{copy(g.target.result[0].value.stsTokenManager.refreshToken)}}";

export const MediaFromFotoOwl: FC<{
  onMedia: (media: { id: string; path: string }[]) => void;
}> = ({ onMedia }) => {
  const fetch = useFetch();
  const toaster = useToaster();
  const user = useUser();
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [evSearch, setEvSearch] = useState('');
  const [events, setEvents] = useState<Ev[]>([]);
  const [evPage, setEvPage] = useState(0);
  const [evPages, setEvPages] = useState(1);
  const [event, setEvent] = useState<Ev | null>(null);
  const [phSearch, setPhSearch] = useState('');
  const [photos, setPhotos] = useState<Ph[]>([]);
  const [phPage, setPhPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [picked, setPicked] = useState<Record<number, Ph>>({});
  const [evSort, setEvSort] = useState<'new' | 'old' | 'name'>('new');
  const [phSort, setPhSort] = useState<'new' | 'old' | 'name'>('new');
  const [preview, setPreview] = useState<number | null>(null);

  const err = useCallback(
    async (res: Response, fallback: string) => {
      let m = '';
      try {
        m = (await res.json())?.message || '';
      } catch {
        /* ignore */
      }
      toaster.show(m || fallback, 'warning');
    },
    [toaster]
  );

  const loadEvents = useCallback(
    async (page: number, search: string) => {
      setBusy(true);
      try {
        const res = await fetch(
          `/media/fotoowl/events?page=${page}&search=${encodeURIComponent(search)}`
        );
        if (!res.ok) return err(res, 'Không tải được danh sách sự kiện.');
        const d = await res.json();
        setEvents((p) => (page === 0 ? d.events : [...p, ...d.events]));
        setEvPage(page);
        setEvPages(d.totalPages || 1);
      } finally {
        setBusy(false);
      }
    },
    [err]
  );

  const loadPhotos = useCallback(
    async (ev: Ev, page: number, search: string, asc = false) => {
      setBusy(true);
      try {
        const res = await fetch(
          `/media/fotoowl/photos?eventId=${ev.id}&page=${page}&asc=${asc ? 1 : 0}&search=${encodeURIComponent(search)}`
        );
        if (!res.ok) return err(res, 'Không tải được ảnh.');
        const d = await res.json();
        setPhotos((p) => (page === 0 ? d.photos : [...p, ...d.photos]));
        setPhPage(page);
        setHasMore(!!d.hasMore);
      } finally {
        setBusy(false);
      }
    },
    [err]
  );

  useEffect(() => {
    if (!open) return;
    (async () => {
      const res = await fetch('/media/fotoowl/status');
      const d = res.ok ? await res.json() : { connected: false };
      setConnected(!!d.connected);
      if (d.connected) loadEvents(0, '');
    })();
  }, [open]);

  const connect = async () => {
    setBusy(true);
    try {
      const res = await fetch('/media/fotoowl/connect', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: token.trim() }),
      });
      if (!res.ok) return err(res, 'Kết nối Foto Owl thất bại.');
      setToken('');
      setConnected(true);
      loadEvents(0, '');
    } finally {
      setBusy(false);
    }
  };

  const importPicked = async () => {
    const list = Object.values(picked);
    if (!list.length || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/media/fotoowl/import', {
        method: 'POST',
        body: JSON.stringify({ urls: list.map((p) => p.original || p.high).filter(Boolean) }),
      });
      if (!res.ok) return err(res, 'Nhập ảnh thất bại.');
      const d = await res.json();
      if (d.media?.length) onMedia(d.media.map((m: any) => ({ id: m.id, path: m.path })));
      toaster.show(
        `Đã nhập ${d.media?.length || 0} ảnh${d.failed ? `, lỗi ${d.failed}` : ''}.`,
        d.failed ? 'warning' : 'success'
      );
      if (d.media?.length) {
        setPicked({});
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const count = Object.keys(picked).length;
  const shownEvents = [...events].sort((a, b) =>
    evSort === 'name'
      ? a.name.localeCompare(b.name, 'vi')
      : evSort === 'old'
      ? dmy(a.date).localeCompare(dmy(b.date))
      : dmy(b.date).localeCompare(dmy(a.date))
  );
  const shownPhotos =
    phSort === 'name'
      ? [...photos].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      : photos;
  const togglePick = (p: Ph) =>
    setPicked((s) => {
      const n = { ...s };
      if (n[p.id]) delete n[p.id];
      else n[p.id] = p;
      return n;
    });
  const prev = preview !== null ? shownPhotos[preview] : null;

  return (
    <>
      <div
        data-tooltip-id="tooltip"
        data-tooltip-content="Chọn ảnh từ Foto Owl"
        onClick={() => setOpen(true)}
        className="select-none rounded-[6px] h-[30px] px-[8px] flex justify-center items-center text-[12px] font-[600] bg-newColColor cursor-pointer hover:opacity-80"
      >
        Foto Owl
      </div>
      {open && (
        <div
          className="fixed inset-0 z-[500] bg-black/60 flex items-center justify-center p-[16px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-newBgColorInner border border-tableBorder rounded-[10px] w-[900px] max-w-full h-[80vh] flex flex-col p-[14px] gap-[10px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="text-[15px] font-[600]">
                Foto Owl{event ? ` › ${event.name}` : ''}
              </div>
              <div className="flex gap-[8px] items-center">
                {event && (
                  <button className="text-[12px] underline" onClick={() => { setEvent(null); setPhotos([]); setPicked({}); }}>
                    ← Sự kiện
                  </button>
                )}
                <button className="text-[18px] leading-none ml-[18px] px-[6px]" onClick={() => setOpen(false)}>×</button>
              </div>
            </div>

            {connected === false && (
              <div className="flex flex-col gap-[8px] text-[13px]">
                {user?.isSuperAdmin ? (
                  <>
                    <div>
                      Chưa kết nối. Mở dashboard.fotoowl.ai (đã đăng nhập) → F12 → Console, dán đoạn dưới
                      (token được copy vào clipboard), rồi dán token vào ô này. Token chỉ lưu trên server Hub.
                    </div>
                    <textarea readOnly value={SNIPPET} className="w-full h-[70px] p-[8px] rounded-[6px] bg-newBgLineColor text-[11px]" onFocus={(e) => e.currentTarget.select()} />
                    <input
                      type="password"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder="Dán refresh token"
                      className="h-[34px] px-[10px] rounded-[6px] bg-newBgLineColor outline-none"
                    />
                    <button
                      disabled={busy || token.trim().length < 20}
                      onClick={connect}
                      className="self-start h-[32px] px-[14px] rounded-[6px] bg-forth text-white disabled:opacity-50"
                    >
                      {busy ? 'Đang kiểm tra…' : 'Kết nối'}
                    </button>
                  </>
                ) : (
                  <div>Foto Owl chưa được kết nối — nhờ quản trị hệ thống kết nối.</div>
                )}
              </div>
            )}

            {connected && !event && (
              <>
                <div className="flex gap-[8px]">
                  <input
                    value={evSearch}
                    onChange={(e) => setEvSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadEvents(0, evSearch)}
                    placeholder="Tìm sự kiện… (Enter)"
                    className="flex-1 h-[34px] px-[10px] rounded-[6px] bg-newBgLineColor text-[13px] outline-none"
                  />
                  <select
                    value={evSort}
                    onChange={(e) => setEvSort(e.target.value as any)}
                    className="h-[34px] px-[8px] rounded-[6px] bg-newBgLineColor text-[13px] outline-none"
                  >
                    <option value="new">Mới nhất</option>
                    <option value="old">Cũ nhất</option>
                    <option value="name">Tên A→Z</option>
                  </select>
                </div>
                <div className="flex-1 overflow-auto grid grid-cols-2 mobile:grid-cols-1 gap-[8px] content-start">
                  {shownEvents.map((e) => (
                    <div
                      key={e.id}
                      onClick={() => { setEvent(e); setPhotos([]); setPhSearch(''); loadPhotos(e, 0, ''); }}
                      className="p-[10px] rounded-[8px] bg-newColColor cursor-pointer hover:opacity-80 text-[13px]"
                    >
                      <div className="font-[600] line-clamp-2">{e.name}</div>
                      <div className="opacity-60 text-[11px]">
                        {e.date ? String(e.date).slice(0, 10) : ''}
                        {e.imageCount ? ` · ${e.imageCount} ảnh` : ''}
                      </div>
                    </div>
                  ))}
                  {!events.length && !busy && <div className="text-[13px] opacity-60">Không có sự kiện.</div>}
                  {evPage + 1 < evPages && (
                    <button className="col-span-full text-[12px] underline" onClick={() => loadEvents(evPage + 1, evSearch)}>
                      Tải thêm
                    </button>
                  )}
                </div>
              </>
            )}

            {connected && event && (
              <>
                <div className="flex gap-[8px]">
                  <input
                    value={phSearch}
                    onChange={(e) => setPhSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadPhotos(event, 0, phSearch, phSort === 'old')}
                    placeholder="Tìm ảnh theo tên file… (Enter)"
                    className="flex-1 h-[34px] px-[10px] rounded-[6px] bg-newBgLineColor text-[13px] outline-none"
                  />
                  <select
                    value={phSort}
                    onChange={(e) => {
                      const v = e.target.value as 'new' | 'old' | 'name';
                      setPhSort(v);
                      if (v !== 'name') loadPhotos(event, 0, phSearch, v === 'old');
                    }}
                    className="h-[34px] px-[8px] rounded-[6px] bg-newBgLineColor text-[13px] outline-none"
                  >
                    <option value="new">Mới tải lên</option>
                    <option value="old">Cũ nhất</option>
                    <option value="name">Tên file A→Z</option>
                  </select>
                </div>
                <div className="flex-1 min-h-0 overflow-auto grid grid-cols-5 mobile:grid-cols-3 auto-rows-[170px] gap-[6px] content-start">
                  {shownPhotos.map((p, i) => (
                    <div
                      key={p.id}
                      onClick={() => togglePick(p)}
                      className={clsx(
                        'relative h-[170px] rounded-[6px] overflow-hidden cursor-pointer bg-newColColor border-2',
                        picked[p.id] ? 'border-forth' : 'border-transparent'
                      )}
                    >
                      {p.thumb && <img src={p.thumb} alt={p.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />}
                      <div className="absolute inset-x-0 bottom-0 px-[6px] py-[3px] bg-black/60 text-white text-[10px] leading-tight">
                        <div className="truncate">{p.name}</div>
                        <div className="opacity-70">
                          {p.width && p.height ? `${p.width}×${p.height}` : ''} {mb(p.size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        title="Xem lớn"
                        onClick={(e) => { e.stopPropagation(); setPreview(i); }}
                        className="absolute top-[4px] left-[4px] w-[24px] h-[24px] rounded-full bg-black/60 text-white text-[12px] flex items-center justify-center"
                      >
                        ⤢
                      </button>
                      {picked[p.id] && (
                        <div className="absolute top-[4px] right-[4px] w-[22px] h-[22px] rounded-full bg-forth text-white text-[13px] flex items-center justify-center">✓</div>
                      )}
                    </div>
                  ))}
                  {!photos.length && !busy && <div className="col-span-full text-[13px] opacity-60">Không có ảnh.</div>}
                  {hasMore && (
                    <button className="col-span-full text-[12px] underline" onClick={() => loadPhotos(event, phPage + 1, phSearch)}>
                      Tải thêm
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <div className="text-[12px] opacity-70">Đã chọn {count} ảnh (tối đa 30/lần)</div>
                  <button
                    disabled={!count || count > 30 || busy}
                    onClick={importPicked}
                    className="h-[34px] px-[16px] rounded-[6px] bg-forth text-white text-[13px] disabled:opacity-50"
                  >
                    {busy ? 'Đang nhập…' : `Nhập ${count} ảnh vào bài`}
                  </button>
                </div>
              </>
            )}
            {busy && connected !== false && <div className="text-[11px] opacity-60">Đang xử lý…</div>}
            {prev && (
              <div
                className="fixed inset-0 z-[600] bg-black/85 flex flex-col items-center justify-center p-[16px] gap-[10px]"
                onClick={() => setPreview(null)}
              >
                <img
                  src={prev.high || prev.thumb || ''}
                  alt={prev.name}
                  onClick={(e) => e.stopPropagation()}
                  className="max-w-full max-h-[78vh] object-contain"
                />
                <div className="text-white text-[13px] text-center" onClick={(e) => e.stopPropagation()}>
                  {prev.name} · {prev.width && prev.height ? `${prev.width}×${prev.height}` : ''} {mb(prev.size)}
                </div>
                <div className="flex gap-[10px]" onClick={(e) => e.stopPropagation()}>
                  <button className="h-[34px] px-[14px] rounded-[6px] bg-white/15 text-white text-[13px] disabled:opacity-40" disabled={preview === 0} onClick={() => setPreview((preview as number) - 1)}>← Trước</button>
                  <button className={clsx('h-[34px] px-[14px] rounded-[6px] text-white text-[13px]', picked[prev.id] ? 'bg-red-500/80' : 'bg-forth')} onClick={() => togglePick(prev)}>
                    {picked[prev.id] ? 'Bỏ chọn' : 'Chọn ảnh này'}
                  </button>
                  <button className="h-[34px] px-[14px] rounded-[6px] bg-white/15 text-white text-[13px] disabled:opacity-40" disabled={preview === shownPhotos.length - 1} onClick={() => setPreview((preview as number) + 1)}>Sau →</button>
                  <button className="h-[34px] px-[14px] rounded-[6px] bg-white/15 text-white text-[13px]" onClick={() => setPreview(null)}>Đóng</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
