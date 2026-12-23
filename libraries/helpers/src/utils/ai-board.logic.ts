// ============================================================================
//  Bảng dự án team AI (/ai-board) — logic THUẦN, dùng chung cho giao diện,
//  backend và công cụ MCP.
// ============================================================================

export interface AiStage {
  id: string;
  name: string;
  color: string;
  limited?: boolean; // cột bị giới hạn số dự án chạy cùng lúc
  done?: boolean; // cột kết thúc: không tính trễ hạn
}

export interface AiConfig {
  stages: AiStage[];
  limit: number;
  limitScope: 'nguoi' | 'team';
}

export interface AiProject {
  id: string;
  status: string;
  name: string;
  domain?: string;
  prd?: string; // link tài liệu PRD (Drive, Docs, Sheets, file html/word/excel, artifact Claude…)
  pic?: string;
  members?: string; // người cùng làm, "a, b"
  value?: string;
  startDate?: string; // YYYY-MM-DD
  durationWeeks?: string; // suy ra từ durationDays (giữ cho dữ liệu cũ / MCP)
  durationDays?: string; // thời lượng chuẩn, tính bằng ngày
  requiredDate?: string; // YYYY-MM-DD
  notes?: string; // chỉ gửi lên: thành bình luận mới, không lưu trong dự án
  commentCount?: number;
  lastComment?: { author: string; content: string } | null;
  commentDates?: string[]; // thời điểm mọi bình luận (ISO, mới nhất trước)
}

export interface AiComment {
  id: string;
  userId: string | null;
  author: string;
  content: string;
  createdAt: string;
}

export const PROJECT_FIELDS = [
  'name',
  'domain',
  'prd',
  'pic',
  'members',
  'value',
  'startDate',
  'durationWeeks',
  'durationDays',
  'requiredDate',
  'notes',
] as const;

// ---- Bình luận theo tuần: tuần tính thứ 2 → chủ nhật, giờ Việt Nam (GMT+7) ----
const VN_MS = 7 * 3600e3;
const DAY_MS = 86400e3;
const dm = (d: Date) => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

// Mốc tuần (YYYY-MM-DD của thứ 2) chứa thời điểm t.
export const weekOf = (t: string | number | Date) => {
  const ms = new Date(t).getTime() + VN_MS;
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // 0 = thứ 2
  return new Date(ms - dow * DAY_MS).toISOString().slice(0, 10);
};

// "30/11–06/12"
export const weekRange = (wk: string) => {
  const a = new Date(wk + 'T00:00:00Z');
  return `${dm(a)}–${dm(new Date(a.getTime() + 6 * DAY_MS))}`;
};

// Khung xem bình luận: '7d' = 7 ngày qua, còn lại là mốc tuần (weekOf).
export const RECENT = '7d';
export const inCommentWindow = (iso: string, w: string, now = Date.now()) =>
  w === RECENT ? now - new Date(iso).getTime() <= 7 * DAY_MS : weekOf(iso) === w;
export const commentsIn = (p: AiProject, w: string, now = Date.now()) =>
  (p.commentDates || []).filter((x) => inCommentWindow(x, w, now)).length;
export const commentWindowName = (w: string, now = Date.now()) => {
  if (w === RECENT) return '7 ngày qua';
  const cur = weekOf(now);
  const prev = weekOf(now - 7 * DAY_MS);
  return `${w === cur ? 'Tuần này' : w === prev ? 'Tuần trước' : 'Tuần'} ${weekRange(w)}`;
};

// Hạn gợi ý = ngày bắt đầu + số tuần ('' nếu thiếu).
export const addWeeks = (start?: string, weeks?: string) => {
  const n = parseFloat(String(weeks || '').replace(',', '.'));
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !(n > 0)) return '';
  const d = new Date(start + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + Math.round(n * 7));
  return d.toISOString().slice(0, 10);
};

// ---- Thời lượng tính theo NGÀY (chuẩn); số tuần chỉ là cách nhập / hiển thị tiện ----
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const daysOfWeeks = (w?: string) => {
  const n = parseFloat(String(w ?? '').replace(',', '.'));
  return n > 0 ? String(Math.round(n * 7)) : '';
};
export const weeksOfDays = (d?: string) => {
  const n = parseInt(String(d ?? ''), 10);
  if (!(n > 0)) return '';
  return String(n % 7 === 0 ? n / 7 : Math.round((n / 7) * 10) / 10);
};
// Thời lượng chuẩn (ngày) của một dự án: durationDays, không có thì suy từ số tuần cũ.
export const daysOf = (p: { durationDays?: string; durationWeeks?: string }) =>
  String(p.durationDays || '').trim() || daysOfWeeks(p.durationWeeks);
// "2 tuần" khi tròn tuần, còn lại "10 ngày"; '' nếu chưa có.
export const durationLabel = (p: { durationDays?: string; durationWeeks?: string }) => {
  const n = parseInt(daysOf(p), 10);
  if (!(n > 0)) return '';
  return n % 7 === 0 ? `${n / 7} tuần` : `${n} ngày`;
};
export const addDays = (start?: string, days?: string) => {
  const n = parseInt(String(days ?? ''), 10);
  if (!start || !DATE_RE.test(start) || !(n > 0)) return '';
  const d = new Date(start + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const daysBetween = (start?: string, due?: string) => {
  if (!start || !due || !DATE_RE.test(start) || !DATE_RE.test(due)) return '';
  const n = Math.round((Date.parse(due + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / DAY_MS);
  return n > 0 ? String(n) : '';
};

// Số tuần giữa ngày bắt đầu và hạn (1 chữ số lẻ, cộng ngược lại ra đúng hạn); '' nếu thiếu/ngược.
export const weeksBetween = (start?: string, due?: string) => {
  const ok = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!ok(start) || !ok(due)) return '';
  const days = Math.round((Date.parse(due + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / DAY_MS);
  return days > 0 ? String(Math.round((days / 7) * 10) / 10) : '';
};

// Ô PRD có thể chứa nhiều link (mỗi dòng một link, hoặc cách nhau bằng dấu cách/phẩy).
export const prdLinks = (prd?: string): string[] =>
  String(prd || '')
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    // Chỉ giữ link (người dùng có thể gõ kèm chữ mô tả).
    .filter((x) => /^(https?:\/\/|[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/|$))/i.test(x));

// Nhận loại tài liệu PRD từ link, chỉ để hiện nhãn cho dễ nhìn.
export const prdKind = (url?: string): string => {
  const u = String(url || '').trim();
  if (!u) return '';
  let host = '';
  let path = u;
  try {
    const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u);
    host = x.hostname.toLowerCase();
    path = x.pathname.toLowerCase();
  } catch {
    /* không phải URL — đoán theo đuôi file */
  }
  if (host === 'docs.google.com') {
    if (path.startsWith('/spreadsheets')) return 'Google Sheets';
    if (path.startsWith('/presentation')) return 'Google Slides';
    if (path.startsWith('/forms')) return 'Google Forms';
    return 'Google Docs';
  }
  if (host === 'drive.google.com' || host.endsWith('.googleusercontent.com')) return 'Google Drive';
  if (host === 'claude.ai' || host.endsWith('.claude.ai') || host.endsWith('claudeusercontent.com')) return 'Artifact Claude';
  if (host === 'notion.so' || host.endsWith('.notion.so') || host.endsWith('.notion.site')) return 'Notion';
  if (/\.(docx?|rtf)$/.test(path)) return 'Word';
  if (/\.(xlsx?|csv)$/.test(path)) return 'Excel';
  if (/\.pdf$/.test(path)) return 'PDF';
  if (/\.html?$/.test(path)) return 'HTML';
  if (/\.md$/.test(path)) return 'Markdown';
  if (host.includes('sharepoint.com') || host === '1drv.ms' || host.includes('onedrive.live.com')) return 'OneDrive';
  return 'Link';
};

export const STAGE_COLORS = ['#8B93A1', '#1E6FD9', '#E8A33D', '#8B5CF6', '#2FB37A', '#FF5A52'];

export const DEFAULT_AI_CONFIG: AiConfig = {
  limit: 2,
  limitScope: 'nguoi',
  stages: [
    { id: 'waiting', name: 'Waiting', color: '#8B93A1' },
    { id: 'in-progress', name: 'In progress', color: '#1E6FD9', limited: true },
    { id: 'testing', name: 'Testing', color: '#E8A33D' },
    { id: 'hand-over', name: 'Hand-over', color: '#8B5CF6' },
    { id: 'completed', name: 'Completed', color: '#2FB37A', done: true },
    { id: 'paused', name: 'Paused', color: '#FF5A52' },
  ],
};

// ---- Nhiều bảng dùng chung một khung: 'ai' (team AI) và 'mkt' (team Marketing) ----
export type BoardId = 'ai' | 'mkt';
export const boardOf = (v: any): BoardId => (v === 'mkt' ? 'mkt' : 'ai');

export const BOARDS = {
  ai: {
    title: 'Dự án team AI',
    path: '/ai-board',
    linkLabel: 'Domain / link',
    linkHelp: 'Link sản phẩm hoặc tên miền — trên thẻ bấm được để mở.',
    docLabel: 'PRD',
    valueLabel: 'Giá trị',
    valueHint: 'Lợi ích dự án mang lại',
    config: DEFAULT_AI_CONFIG,
  },
  mkt: {
    title: 'Dự án team Marketing',
    path: '/marketing-board',
    linkLabel: 'Link sản phẩm / bài đăng',
    linkHelp: 'Link landing page, bài đăng hoặc thư mục sản phẩm — trên thẻ bấm được để mở.',
    docLabel: 'Brief',
    valueLabel: 'Mục tiêu / KPI',
    valueHint: 'VD: 200 lead, 50 đăng ký tham quan',
    config: {
      limit: 3,
      limitScope: 'nguoi',
      stages: [
        { id: 'idea', name: 'Ý tưởng', color: '#8B93A1' },
        { id: 'plan', name: 'Lên kế hoạch', color: '#8B5CF6' },
        { id: 'doing', name: 'Đang làm', color: '#1E6FD9' },
        { id: 'review', name: 'Chờ duyệt', color: '#E8A33D' },
        { id: 'running', name: 'Đang chạy', color: '#1E6FD9' },
        { id: 'done', name: 'Hoàn thành', color: '#2FB37A', done: true },
        { id: 'paused', name: 'Tạm dừng', color: '#FF5A52' },
      ],
    } as AiConfig,
  },
};

export const sanitizeAiConfig = (input: any, board: BoardId = 'ai'): AiConfig => {
  const seen: Record<string, boolean> = {};
  const stages: AiStage[] = [];
  for (const s of Array.isArray(input?.stages) ? input.stages : []) {
    const id = String(s?.id || '').trim().slice(0, 60);
    const name = String(s?.name || '').trim().slice(0, 60);
    if (!id || !name || seen[id]) continue;
    seen[id] = true;
    stages.push({
      id,
      name,
      color: /^#[0-9a-fA-F]{6}$/.test(s?.color) ? s.color : STAGE_COLORS[0],
      ...(s?.limited ? { limited: true } : {}),
      ...(s?.done ? { done: true } : {}),
    });
  }
  const limit = Math.floor(Number(input?.limit));
  return {
    stages: stages.length ? stages : BOARDS[board].config.stages,
    limit: limit >= 1 && limit <= 99 ? limit : BOARDS[board].config.limit,
    limitScope: input?.limitScope === 'team' ? 'team' : 'nguoi',
  };
};

export const mergeAiConfig = (saved: any, board: BoardId = 'ai'): AiConfig =>
  sanitizeAiConfig({ ...BOARDS[board].config, ...(saved || {}) }, board);

const picKey = (p?: string) => (p || '').trim().toLowerCase();

// Trả về câu báo lỗi nếu `next` KHÔNG được vào cột giới hạn; '' = được.
// Dự án đang ở sẵn trong cột (cùng người) vẫn sửa được dù cột đang vượt.
export const checkAiLimit = (
  config: AiConfig,
  projects: AiProject[],
  base: AiProject | null,
  next: Partial<AiProject>
) => {
  const stage = config.stages.find((s) => s.id === next.status);
  if (!stage?.limited) return '';
  const team = config.limitScope === 'team';
  if (base && base.status === next.status && (team || picKey(base.pic) === picKey(next.pic))) return '';
  const same = projects.filter(
    (p) => p.status === stage.id && p.id !== base?.id && (team || picKey(p.pic) === picKey(next.pic))
  );
  if (same.length < config.limit) return '';
  const who = team ? 'Cả team' : next.pic || 'Người chưa gán';
  return `${who} đang có ${same.length} dự án ở “${stage.name}” (${same
    .map((p) => p.name)
    .join(', ')}). Giới hạn ${config.limit} dự án chạy cùng lúc — chuyển bớt sang cột khác trước.`;
};

// Dữ liệu ban đầu từ sheet "AI Project tracking" (cột tuần 27/11/2026; tuần đó
// để trống thì lấy trạng thái gần nhất, việc đang làm dở coi là Paused).
// [tên, domain, PIC, cột, hạn]
const SEED: [string, string, string, string, string?][] = [
  ['School data hub', 'hub.', 'hung.nguyen', 'waiting'],
  ['Viet Anh Class', 'class. / https://coach.major.vn/', 'hung.nguyen', 'in-progress', '2026-09-30'],
  ['Personal tutor', 'tutor.', 'hung.nguyen', 'in-progress', '2026-09-30'],
  ['Paperclip', 'paperclip', 'hung.nguyen', 'in-progress'],
  ['Hermes Agent OS', '', 'hung.nguyen', 'paused'],
  ['English Test', '/test-tieng-anh', 'hung.nguyen', 'testing'],
  ['Bé Vui', 'bevui.truongvietanh.com', 'hung.nguyen', 'testing'],
  ['Hệ thống sinh học liệu cho giáo viên', 'https://day.truongvietanh.com/', 'son.pham', 'in-progress'],
  ['Duyệt chi Việt Anh', 'chi.', 'toan.nguyencong', 'completed'],
  ['Major OS', 'os.', 'hung.nguyen', 'waiting'],
  ['Dashboard HQ > Unit', '', 'hung.nguyen', 'paused', '2026-09-30'],
  ['P&L Tự động', '', 'hung.nguyen', 'in-progress'],
  ['Chatbot an toàn cho học sinh', 'os.', '', 'waiting'],
  ['11 workflow kế toán', '', 'toan.nguyencong', 'hand-over'],
  ['Moodle LMS', 'hoc.', 'son.pham', 'in-progress'],
  ['Sổ tay lãnh đạo', 'leadership.', 'hung.nguyen', 'paused', '2026-09-30'],
  ['Fitness', 'fitness.', 'van.le', 'completed', '2026-09-30'],
  ['Chuyển đổi AMIS Schoolfeast', '', 'toan.nguyencong', 'completed'],
  ['Chatbot cho staff', 'staffbot.vietanh.org', 'son.pham', 'paused'],
  ['Zalo chatbot', '', 'son.pham', 'completed'],
  ['Bản đồ khôn lớn', '', 'son.pham', 'paused'],
  ['huongnghiep.bandohoctap.com', 'huongnghiep.bandohoctap.com', 'son.pham', 'paused'],
  ['Webform chấp thuận sử dụng hình ảnh', 'consent.truongvietanh.com', 'son.pham', 'completed'],
  ['App tính lương tự động', 'luong.', 'son.pham', 'paused'],
  ['Tool Việt hoá sách', 'https://tbpvqt2dfao7xfl4yvuuhvhn.82.197.68.50.sslip.io', 'son.pham', 'completed'],
  ['Obsidian Preschool', '', '', 'waiting'],
  ['Bản đồ học tập', '', '', 'paused'],
  ['App schoolfeast', '', 'van.le', 'waiting'],
  ['App schoolbus', '', '', 'waiting'],
  ['wigs.major.vn', 'wigs.major.vn', 'duong', 'paused'],
  ['Research agent', '', '', 'waiting'],
  ['Referral Star', '', '', 'waiting'],
  ['Sống khoẻ', '', '', 'waiting'],
  ['Media hub', 'hub.vietanh.org', 'hung.nguyen', 'paused'],
  ['Thật hay Buff (check react, share Facebook)', '', 'hung.nguyen', 'completed'],
];

// Hai ô "Giá trị" / "Duration" hiếm hoi có dữ liệu trong sheet.
const SEED_EXTRA: Record<string, Partial<AiProject>> = {
  'Hệ thống sinh học liệu cho giáo viên': { value: '12 khối x 40 tiết x 30 tuần' },
  'Duyệt chi Việt Anh': { durationWeeks: '3' },
};

export const seedProjects = () =>
  SEED.map(([name, domain, pic, status, requiredDate]) => ({
    name,
    domain,
    pic,
    status,
    requiredDate: requiredDate || '',
    ...(SEED_EXTRA[name] || {}),
  }));
