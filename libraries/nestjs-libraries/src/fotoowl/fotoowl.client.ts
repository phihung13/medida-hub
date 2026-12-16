import * as fs from 'fs';
import { HttpException } from '@nestjs/common';
import { configPath } from '@gitroom/nestjs-libraries/keys/config.dir';

// ============================================================================
//  Foto Owl (không có API công khai): dashboard của họ gọi api2.fotoowl.ai
//  bằng Firebase ID token. Hub giữ refresh token (người dùng tự dán, chỉ
//  super-admin) trong CONFIG_DIR/fotoowl.json, tự đổi ra ID token ~1 giờ/lần.
//  Token KHÔNG bao giờ trả về trình duyệt. File ảnh ở storage.fotoowl.ai công
//  khai, nên chỉ phần liệt kê mới cần đăng nhập.
// ============================================================================

const API = 'https://api2.fotoowl.ai';
const FILE = 'fotoowl.json';
export const FOTOOWL_IMAGE_HOST = 'storage.fotoowl.ai';

type Stored = { refreshToken: string; apiKey: string; savedAt: string };
let cache: { idToken: string; exp: number } | null = null;

function readStored(): Stored | null {
  try {
    return JSON.parse(fs.readFileSync(configPath(FILE), 'utf8'));
  } catch {
    return null;
  }
}

export function fotoOwlStatus() {
  const s = readStored();
  return { connected: !!s?.refreshToken, savedAt: s?.savedAt || null };
}

export function fotoOwlDisconnect() {
  cache = null;
  try {
    fs.unlinkSync(configPath(FILE));
  } catch {
    /* chưa có */
  }
  return { connected: false };
}

async function refreshIdToken(s: Stored) {
  const res = await fetch(
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(s.apiKey)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(s.refreshToken)}`,
      signal: AbortSignal.timeout(20000),
    }
  );
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok || !j.id_token) {
    cache = null;
    throw new HttpException(
      `Foto Owl từ chối làm mới phiên (${j?.error?.message || res.status}). Dán lại token mới.`,
      401
    );
  }
  cache = {
    idToken: j.id_token,
    exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 120000,
  };
  // Firebase có thể xoay refresh token → lưu lại nếu đổi
  if (j.refresh_token && j.refresh_token !== s.refreshToken) {
    saveStored({ ...s, refreshToken: j.refresh_token });
  }
  return cache.idToken;
}

function saveStored(s: Stored) {
  fs.writeFileSync(configPath(FILE), JSON.stringify(s), { mode: 0o600 });
}

async function idToken(): Promise<string> {
  if (cache && cache.exp > Date.now()) return cache.idToken;
  const s = readStored();
  if (!s?.refreshToken) {
    throw new HttpException('Chưa kết nối Foto Owl.', 400);
  }
  return refreshIdToken(s);
}

// Kết nối: nhận refresh token + (tuỳ chọn) web API key, thử làm mới ngay để
// báo lỗi rõ; chỉ lưu khi thành công.
export async function fotoOwlConnect(refreshToken: string, apiKey?: string) {
  const rt = (refreshToken || '').trim();
  if (rt.length < 20) throw new HttpException('Token không hợp lệ.', 400);
  const key =
    (apiKey || '').trim() ||
    (process.env.FOTOOWL_FIREBASE_KEY || '').trim() ||
    'AIzaSyBKS5bc5yL2UCHn4PG4G7IXHk-jQ9NIEAs';
  const s: Stored = { refreshToken: rt, apiKey: key, savedAt: new Date().toISOString() };
  await refreshIdToken(s);
  saveStored(s);
  await fotoOwlEvents('', 0).catch((e) => {
    fotoOwlDisconnect();
    throw new HttpException(`Đăng nhập được nhưng gọi danh sách thất bại: ${e?.message}`, 502);
  });
  return fotoOwlStatus();
}

async function call(path: string, params: Record<string, string | number | boolean>) {
  const qs = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)])
  ).toString();
  const doFetch = async (tok: string) =>
    fetch(`${API}${path}?${qs}`, {
      headers: { authorization: `Bearer ${tok}` },
      signal: AbortSignal.timeout(30000),
    });
  let res = await doFetch(await idToken());
  if (res.status === 401) {
    cache = null;
    res = await doFetch(await idToken());
  }
  const j: any = await res.json().catch(() => null);
  if (!res.ok || !j?.ok) {
    throw new HttpException(`Foto Owl lỗi (${res.status}).`, 502);
  }
  return j;
}

export async function fotoOwlEvents(search: string, page: number) {
  const j = await call('/admin/v2/event-list', {
    page_size: 24,
    page: Math.max(0, page || 0),
    search_text: search || '',
    sort_type: 5,
    filter_param: -1,
    event_filter_type: 0,
    getpublic: false,
  });
  return {
    totalPages: j.total_pages ?? 1,
    events: (j.data || []).map((e: any) => ({
      id: e.id,
      name: e.name,
      date: e.date,
      imageCount:
        [e.image_count, e.total_images, e.photo_count, e.images_count, e.pic_count]
          .map(Number)
          .find((n) => n > 0) || null,
    })),
  };
}

export async function fotoOwlPhotos(
  eventId: string,
  search: string,
  page: number,
  asc = false
) {
  if (!/^\d+$/.test(String(eventId))) {
    throw new HttpException('eventId không hợp lệ.', 400);
  }
  const j = await call('/admin/event/picture/list', {
    event_id: eventId,
    page: Math.max(0, page || 0),
    page_size: 60,
    order_by: 1,
    order_asc: asc,
    search_text: search || '',
    get_tag_ids: true,
  });
  const list: any[] = j.data?.image_list || [];
  return {
    photos: list.map((p) => ({
      id: p.id,
      name: p.name,
      width: p.width,
      height: p.height,
      size: p.size,
      thumb: p.path_dict?.thumbnail_url || p.path_dict?.med_url || null,
      original: p.image_url_info?.original?.original_url || null,
      high: p.path_dict?.high_url || null,
    })),
    hasMore: list.length >= 60,
  };
}

// Chỉ cho tải từ storage.fotoowl.ai qua https — chặn SSRF.
export function assertFotoOwlUrl(u: string) {
  let url: URL;
  try {
    url = new URL(u);
  } catch {
    throw new HttpException('URL ảnh không hợp lệ.', 400);
  }
  if (url.protocol !== 'https:' || url.hostname !== FOTOOWL_IMAGE_HOST) {
    throw new HttpException('Chỉ nhập ảnh từ storage.fotoowl.ai.', 400);
  }
  return url.toString();
}
