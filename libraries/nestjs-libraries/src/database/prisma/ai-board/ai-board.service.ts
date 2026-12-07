import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AiBoardRepository } from '@gitroom/nestjs-libraries/database/prisma/ai-board/ai-board.repository';
import {
  AiProject,
  PROJECT_FIELDS,
  checkAiLimit,
  mergeAiConfig,
  sanitizeAiConfig,
  seedProjects,
} from '@gitroom/helpers/utils/ai-board.logic';
import { SHEET_COMMENTS } from '@gitroom/nestjs-libraries/database/prisma/ai-board/ai-board.sheet-comments';

const pickFields = (body: Record<string, any>) => {
  const out: Record<string, string> = {};
  for (const k of PROJECT_FIELDS) {
    if (body?.[k] !== undefined) out[k] = String(body[k] ?? '').trim();
  }
  return out;
};

// Ghi chú là một ô ghi đè (không người viết, không ngày). Mỗi lần ghi chú đổi,
// lưu thêm một bình luận mang tiền tố này để có lịch sử + chấm đỏ theo tuần.
export const NOTE_PREFIX = '📝 Ghi chú: ';

type Author = { userId: string | null; author: string };

@Injectable()
export class AiBoardService {
  constructor(private _repository: AiBoardRepository) {}

  async getConfig(orgId: string) {
    return mergeAiConfig((await this._repository.getConfig(orgId))?.data);
  }

  async saveConfig(orgId: string, input: any) {
    const next = sanitizeAiConfig(input);
    const orphan = (await this.listProjects(orgId)).find(
      (p) => !next.stages.some((s) => s.id === p.status)
    );
    if (orphan) {
      throw new BadRequestException(
        `Không xoá được cột đang có dự án (“${orphan.name}”). Chuyển dự án sang cột khác trước.`
      );
    }
    await this._repository.saveConfig(orgId, next);
    return next;
  }

  // Ghi chú viết trước khi có cơ chế trên: chuyển thành bình luận một lần, lấy
  // ngày = lần sửa cuối của dự án. Chạy một lần mỗi org cho mỗi lần khởi động.
  private _notesDone = new Map<string, Promise<void>>();
  private backfillNotes(orgId: string) {
    if (!this._notesDone.has(orgId)) {
      this._notesDone.set(
        orgId,
        (async () => {
          const [rows, logged] = await Promise.all([
            this._repository.listProjects(orgId),
            this._repository.listNoteComments(orgId, NOTE_PREFIX),
          ]);
          const has = new Set(logged.map((c) => c.projectId));
          const add = rows
            .map((r) => ({ r, notes: String((r.data as any)?.notes || '').trim() }))
            .filter(({ r, notes }) => notes && !has.has(r.id))
            .map(({ r, notes }) => ({
              organizationId: orgId,
              projectId: r.id,
              author: String((r.data as any)?.pic || '').trim() || 'Ghi chú',
              content: NOTE_PREFIX + notes,
              createdAt: r.updatedAt,
            }));
          if (add.length) await this._repository.createComments(add);
        })().catch((e) => {
          this._notesDone.delete(orgId);
          throw e;
        })
      );
    }
    return this._notesDone.get(orgId)!;
  }

  async listProjects(orgId: string): Promise<AiProject[]> {
    await this.backfillNotes(orgId);
    const [rows, dates] = await Promise.all([
      this._repository.listProjects(orgId),
      this._repository.listCommentDates(orgId),
    ]);
    const datesOf = new Map<string, string[]>();
    for (const c of dates) {
      if (!datesOf.has(c.projectId)) datesOf.set(c.projectId, []);
      datesOf.get(c.projectId)!.push(c.createdAt.toISOString());
    }
    return rows.map((row) => ({
      ...(row.data as any),
      id: row.id,
      status: row.status,
      commentCount: row._count.comments,
      lastComment: row.comments[0]
        ? { author: row.comments[0].author, content: row.comments[0].content }
        : null,
      commentDates: datesOf.get(row.id) || [],
    }));
  }

  // id = null → thêm mới; có id → sửa một phần (gồm cả chuyển cột).
  async saveProject(
    orgId: string,
    id: string | null,
    body: Record<string, any>,
    by: Author = { userId: null, author: 'Agent MCP' }
  ) {
    const [config, projects] = await Promise.all([this.getConfig(orgId), this.listProjects(orgId)]);
    const base = id ? projects.find((p) => p.id === id) : undefined;
    if (id && !base) {
      throw new NotFoundException('Không tìm thấy dự án.');
    }
    const status = String(body?.status || base?.status || config.stages[0].id);
    if (!config.stages.some((s) => s.id === status)) {
      throw new BadRequestException(`Cột “${status}” không có.`);
    }
    const data = { ...(base ? pickFields(base) : {}), ...pickFields(body) };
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
    let pid = base?.id;
    if (!pid) {
      pid = (await this._repository.createProject(orgId, status, data)).id;
    } else {
      await this._repository.updateProject(orgId, pid, status, data);
    }
    if (data.notes && data.notes !== String(base?.notes || '').trim()) {
      await this._repository.createComment(orgId, pid, by.userId, by.author, (NOTE_PREFIX + data.notes).slice(0, 5000));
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
    if ((await this._repository.listProjects(orgId)).length) {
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
    if (!(await this.listProjects(orgId)).some((p) => p.id === projectId)) {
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
