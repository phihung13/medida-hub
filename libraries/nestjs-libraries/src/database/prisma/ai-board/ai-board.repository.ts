import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

// Bảng dự án team AI — mọi truy vấn đều lọc theo organizationId.
@Injectable()
export class AiBoardRepository {
  constructor(
    private _project: PrismaRepository<'aiProject'>,
    private _comment: PrismaRepository<'aiProjectComment'>,
    private _config: PrismaRepository<'aiBoardConfig'>
  ) {}

  getConfig(orgId: string) {
    return this._config.model.aiBoardConfig.findUnique({
      where: { organizationId: orgId },
    });
  }

  saveConfig(orgId: string, data: any) {
    return this._config.model.aiBoardConfig.upsert({
      where: { organizationId: orgId },
      create: { organizationId: orgId, data },
      update: { data },
    });
  }

  listProjects(orgId: string) {
    return this._project.model.aiProject.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'asc' },
      include: {
        _count: { select: { comments: true } },
        comments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
  }

  createProject(orgId: string, status: string, data: Record<string, any>) {
    return this._project.model.aiProject.create({
      data: { organizationId: orgId, status, data },
    });
  }

  createProjects(orgId: string, rows: { status: string; data: any }[]) {
    return this._project.model.aiProject.createMany({
      data: rows.map((r) => ({ organizationId: orgId, ...r })),
    });
  }

  updateProject(orgId: string, id: string, status: string, data: Record<string, any>) {
    return this._project.model.aiProject.updateMany({
      where: { id, organizationId: orgId },
      data: { status, data },
    });
  }

  async deleteProject(orgId: string, id: string) {
    const { count } = await this._project.model.aiProject.deleteMany({
      where: { id, organizationId: orgId },
    });
    return count > 0;
  }

  listComments(orgId: string, projectId: string) {
    return this._comment.model.aiProjectComment.findMany({
      where: { organizationId: orgId, projectId },
      orderBy: { createdAt: 'asc' },
    });
  }

  createComment(
    orgId: string,
    projectId: string,
    userId: string | null,
    author: string,
    content: string
  ) {
    return this._comment.model.aiProjectComment.create({
      data: { organizationId: orgId, projectId, userId, author, content },
    });
  }

  // Thời điểm mọi bình luận (để đếm bình luận theo tuần trên thẻ).
  listCommentDates(orgId: string) {
    return this._comment.model.aiProjectComment.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      select: { projectId: true, createdAt: true },
    });
  }

  // Bình luận sinh ra từ ô Ghi chú (để không chuyển trùng ghi chú cũ).
  listNoteComments(orgId: string, prefix: string) {
    return this._comment.model.aiProjectComment.findMany({
      where: { organizationId: orgId, content: { startsWith: prefix } },
      select: { projectId: true },
    });
  }

  // Bình luận nạp từ sheet không gắn tài khoản (userId null).
  listImportedComments(orgId: string) {
    return this._comment.model.aiProjectComment.findMany({
      where: { organizationId: orgId, userId: null },
      select: { projectId: true, author: true, createdAt: true, content: true },
    });
  }

  createComments(
    rows: { organizationId: string; projectId: string; author: string; content: string; createdAt: Date }[]
  ) {
    return this._comment.model.aiProjectComment.createMany({ data: rows });
  }

  // Chỉ xoá được bình luận của chính mình.
  async deleteComment(orgId: string, id: string, userId: string) {
    const { count } = await this._comment.model.aiProjectComment.deleteMany({
      where: { id, organizationId: orgId, userId },
    });
    return count > 0;
  }
}
