import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AiBoardRepository } from '@gitroom/nestjs-libraries/database/prisma/ai-board/ai-board.repository';
import {
  AiProject,
  BoardId,
  boardOf,
  PROJECT_FIELDS,
  checkAiLimit,
  mergeAiConfig,
  sanitizeAiConfig,
  seedProjects,
  daysBetween,
  daysOf,
  daysOfWeeks,
  weeksOfDays,
} from '@gitroom/helpers/utils/ai-board.logic';
import { SHEET_COMMENTS } from '@gitroom/nestjs-libraries/database/prisma/ai-board/ai-board.sheet-comments';

const pickFields = (body: Record<string, any>) => {
  const out: Record<string, string> = {};
  for (const k of PROJECT_FIELDS) {
    if (body?.[k] !== undefined) out[k] = String(body[k] ?? '').trim();
  }
  return out;
};

// Ô Ghi chú cũ nay là bình luận: `notes` gửi lên (web lúc tạo dự án, MCP `save`)
// được lưu thành một bình luận, không giữ trong dữ liệu dự án nữa.
type Author = { userId: string | null; author: string };

@Injectable()
export class AiBoardService {
  constructor(private _repository: AiBoardRepository) {}

  // Một bản ghi cài đặt mỗi org: bảng AI ở gốc, bảng Marketing nằm trong khoá `mkt`.
  async getConfig(orgId: string, board: BoardId = 'ai') {
    const raw = ((await this._repository.getConfig(orgId))?.data || {}) as any;
    return mergeAiConfig(board === 'mkt' ? raw.mkt : raw, board);
  }

  async saveConfig(orgId: string, input: any, board: BoardId = 'ai') {
    const next = sanitizeAiConfig(input, board);
    const orphan = (await this.listProjects(orgId, board)).find(
      (p) => !next.stages.some((s) => s.id === p.status)
    );
    if (orphan) {
      throw new BadRequestException(
        `Không xoá được cột đang có dự án (“${orphan.name}”). Chuyển dự án sang cột khác trước.`
      );
    }
    const raw = ((await this._repository.getConfig(orgId))?.data || {}) as any;
    await this._repository.saveConfig(
      orgId,
      board === 'mkt' ? { ...raw, mkt: next } : { ...next, ...(raw.mkt ? { mkt: raw.mkt } : {}) }
    );
    return next;
  }

  // Ghi chú có từ trước: chuyển thành bình luận (người viết = PIC, ngày = lần sửa
  // cuối của dự án) rồi xoá khỏi dự án. Chạy một lần mỗi org sau mỗi lần khởi động.
  private _notesDone = new Map<string, Promise<void>>();
  private moveNotes(orgId: string) {
    if (!this._notesDone.has(orgId)) {
      this._notesDone.set(
        orgId,
        (async () => {
          for (const r of await this._repository.listProjects(orgId)) {
            const { notes, ...rest } = (r.data || {}) as Record<string, any>;
            const text = String(notes || '').trim();
            if (notes === undefined) continue;
            if (text && !r.comments.some((c) => c.content === text)) {
              await this._repository.createComments([
                {
                  organizationId: orgId,
                  projectId: r.id,
                  author: String(rest.pic || '').trim() || 'Ghi chú',
                  content: text.slice(0, 5000),
                  createdAt: r.updatedAt,
                },
              ]);
            }
            await this._repository.updateProject(orgId, r.id, r.status, rest);
          }
        })().catch((e) => {
          this._notesDone.delete(orgId);
          throw e;
        })
      );
    }
    return this._notesDone.get(orgId)!;
  }

  async listProjects(orgId: string, board: BoardId = 'ai'): Promise<AiProject[]> {
    await this.moveNotes(orgId);
    const [rows, dates] = await Promise.all([
      this._repository.listProjects(orgId),
      this._repository.listCommentDates(orgId),
    ]);
    const datesOf = new Map<string, string[]>();
    for (const c of dates) {
      if (!datesOf.has(c.projectId)) datesOf.set(c.projectId, []);
      datesOf.get(c.projectId)!.push(c.createdAt.toISOString());
    }
    return rows.filter((row) => boardOf((row.data as any)?.board) === board).map((row) => ({
      ...(row.data as any),
      ...this.durations(row.data as any),
      id: row.id,
      status: row.status,
      commentCount: row._count.comments,
      lastComment: row.comments[0]
        ? { author: row.comments[0].author, content: row.comments[0].content }
        : null,
      commentDates: datesOf.get(row.id) || [],
    }));
  }

  // Thời lượng chuẩn = ngày; số tuần suy ra. Thiếu cả hai mà có ngày bắt đầu + hạn → tự tính.
  private durations(d: Record<string, any> | null | undefined) {
    const days = daysOf(d || {}) || daysBetween(d?.startDate, d?.requiredDate);
    return { durationDays: days, durationWeeks: String(d?.durationWeeks || '') || weeksOfDays(days) };
  }

  // id = null → thêm mới; có id → sửa một phần (gồm cả chuyển cột).
  async saveProject(
    orgId: string,
    id: string | null,
    body: Record<string, any>,
    by: Author = { userId: null, author: 'Agent MCP' },
    board: BoardId = 'ai'
  ) {
    const [config, projects] = await Promise.all([this.getConfig(orgId, board), this.listProjects(orgId, board)]);
    const base = id ? projects.find((p) => p.id === id) : undefined;
    if (id && !base) {
      throw new NotFoundException('Không tìm thấy dự án.');
    }
    const status = String(body?.status || base?.status || config.stages[0].id);
    if (!config.stages.some((s) => s.id === status)) {
      throw new BadRequestException(`Cột “${status}” không có.`);
    }
    const all: Record<string, string> = { ...(base ? pickFields(base) : {}), ...pickFields(body) };
    if (body?.durationDays !== undefined) {
      const raw = String(body.durationDays ?? '').trim();
      if (raw && !/^\d{1,4}$/.test(raw)) throw new BadRequestException('Số ngày phải là số nguyên.');
      all.durationDays = raw;
      all.durationWeeks = weeksOfDays(raw);
    } else if (body?.durationWeeks !== undefined) {
      all.durationDays = daysOfWeeks(all.durationWeeks);
    }
    const { notes, ...data } = all;
    if (!data.name) {
      throw new BadRequestException('Dự án cần có tên.');
    }
    for (const k of ['startDate', 'requiredDate'] as const) {
      if (data[k] && !/^\d{4}-\d{2}-\d{2}$/.test(data[k])) {
        throw new BadRequestException('Ngày dạng YYYY-MM-DD.');
      }
    }
    const full = checkAiLimit(config, projects, base || null, { ...data, status });
    if (full) {
      throw new BadRequestException(full);
    }
    const stored = board === 'ai' ? data : { ...data, board };
    let pid = base?.id;
    if (!pid) {
      pid = (await this._repository.createProject(orgId, status, stored)).id;
    } else {
      await this._repository.updateProject(orgId, pid, status, stored);
    }
    if (notes) {
      await this._repository.createComment(orgId, pid, by.userId, by.author, notes.slice(0, 5000));
    }
    return { ...data, id: pid, status };
  }

  async deleteProject(orgId: string, id: string) {
    if (!(await this._repository.deleteProject(orgId, id))) {
      throw new NotFoundException('Không tìm thấy dự án.');
    }
    return { id };
  }

  // Nạp danh sách từ sheet, chỉ khi bảng đang trống. Dữ liệu cũ được phép vượt
  // giới hạn; luật chỉ chặn việc đưa thêm vào.
  async seed(orgId: string) {
    if ((await this.listProjects(orgId)).length) {
      throw new BadRequestException('Bảng đã có dự án, không nạp đè.');
    }
    await this._repository.createProjects(
      orgId,
      seedProjects().map(({ status, ...data }) => ({ status, data }))
    );
    return this.listProjects(orgId);
  }

  // Nạp bình luận cũ của sheet, giữ người viết + thời điểm gốc. Ghép theo tên dự
  // án; cái đã nạp (cùng dự án, người viết, thời điểm, nội dung) thì bỏ qua.
  // dryRun = chỉ đếm số còn chờ nạp (để trang hiện/ẩn lời nhắc).
  async seedComments(orgId: string, dryRun = false) {
    const idOf = new Map(
      (await this.listProjects(orgId)).map((p) => [String(p.name || '').trim().toLowerCase(), p.id])
    );
    const key = (projectId: string, author: string, at: Date, content: string) =>
      [projectId, author, at.toISOString(), content].join('|');
    const have = new Set(
      (await this._repository.listImportedComments(orgId)).map((c) =>
        key(c.projectId, c.author, c.createdAt, c.content)
      )
    );
    const rows: { organizationId: string; projectId: string; author: string; content: string; createdAt: Date }[] = [];
    const missing = new Set<string>();
    let existed = 0;
    for (const [name, author, at, content] of SHEET_COMMENTS) {
      const projectId = idOf.get(name.toLowerCase());
      if (!projectId) {
        missing.add(name);
        continue;
      }
      const createdAt = new Date(at);
      if (have.has(key(projectId, author, createdAt, content))) {
        existed++;
        continue;
      }
      rows.push({ organizationId: orgId, projectId, author, content, createdAt });
    }
    if (dryRun) {
      return { pending: rows.length, existed, missing: [...missing] };
    }
    if (rows.length) {
      await this._repository.createComments(rows);
    }
    return { added: rows.length, existed, missing: [...missing] };
  }

  listComments(orgId: string, projectId: string) {
    return this._repository.listComments(orgId, projectId);
  }

  async addComment(
    orgId: string,
    projectId: string,
    userId: string | null,
    author: string,
    content: string
  ) {
    const text = String(content || '').trim();
    if (!text) {
      throw new BadRequestException('Bình luận đang trống.');
    }
    if (!(await this._repository.listProjects(orgId)).some((p) => p.id === projectId)) {
      throw new NotFoundException('Không tìm thấy dự án.');
    }
    return this._repository.createComment(orgId, projectId, userId, author, text.slice(0, 5000));
  }

  async deleteComment(orgId: string, id: string, userId: string) {
    if (!(await this._repository.deleteComment(orgId, id, userId))) {
      throw new NotFoundException('Chỉ xoá được bình luận của chính bạn.');
    }
    return { id };
  }
}
