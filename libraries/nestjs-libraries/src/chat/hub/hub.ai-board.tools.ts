import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AiBoardService } from '@gitroom/nestjs-libraries/database/prisma/ai-board/ai-board.service';
import { HubToolGroup, HubToolMap, hubTool } from '@gitroom/nestjs-libraries/chat/hub/hub.tool.helpers';

// Nhóm "Bảng dự án team AI" (/ai-board). Đi qua đúng luật giới hạn của giao diện.
const ID = z.string().describe('id dự án (xem ai_board_xem)');

@Injectable()
export class HubAiBoardTools implements HubToolGroup {
  constructor(private _board: AiBoardService) {}

  tools(): HubToolMap {
    return {
      ai_board_xem: hubTool({
        id: 'ai_board_xem',
        title: 'Xem bảng dự án team AI',
        level: 'doc',
        description:
          'Các cột giai đoạn, giới hạn số dự án chạy cùng lúc và danh sách dự án. Truyền id để lấy thêm toàn bộ bình luận của một dự án.',
        input: z.object({ id: ID.optional() }),
        run: async ({ id }, org) => {
          const [cauHinh, duAn] = await Promise.all([
            this._board.getConfig(org.id),
            this._board.listProjects(org.id),
          ]);
          if (!id) return { cau_hinh: cauHinh, du_an: duAn };
          return {
            du_an: duAn.find((p) => p.id === id) || null,
            binh_luan: await this._board.listComments(org.id, id),
          };
        },
      }),
      ai_board_luu_du_an: hubTool({
        id: 'ai_board_luu_du_an',
        title: 'Thêm hoặc sửa dự án AI',
        level: 'nhap',
        description:
          'Không truyền id = thêm mới; có id = sửa các trường được truyền, kể cả status để chuyển cột. Cột giới hạn đã đầy thì bị từ chối.',
        input: z.object({
          id: ID.optional(),
          name: z.string().optional(),
          status: z.string().optional().describe('id cột trong cau_hinh.stages'),
          domain: z.string().optional(),
          prd: z.string().optional().describe('Link tài liệu PRD, nhiều link thì mỗi dòng một link (Drive/Docs/Sheets/file html, word, excel/artifact Claude)'),
          pic: z.string().optional().describe('Người phụ trách'),
          members: z.string().optional().describe('Người cùng làm, cách nhau dấu phẩy'),
          value: z.string().optional().describe('Giá trị'),
          startDate: z.string().optional().describe('Ngày bắt đầu YYYY-MM-DD'),
          durationWeeks: z.string().optional().describe('Số tuần (có thể lẻ, vd 1.5)'),
          durationDays: z.string().optional().describe('Số ngày (số nguyên, ưu tiên hơn số tuần nếu có cả hai)'),
          requiredDate: z.string().optional().describe('Hạn YYYY-MM-DD'),
          notes: z.string().optional().describe('Nếu có: lưu thành một bình luận mới (Agent MCP) — dự án không còn ô ghi chú riêng'),
        }),
        run: async ({ id, ...body }, org) => this._board.saveProject(org.id, id || null, body),
      }),
      ai_board_xoa_du_an: hubTool({
        id: 'ai_board_xoa_du_an',
        title: 'Xoá dự án AI',
        level: 'dang',
        destructive: true,
        description: 'Xoá hẳn một dự án và các bình luận của nó. Không hoàn tác được.',
        input: z.object({ id: ID }),
        run: async ({ id }, org) => this._board.deleteProject(org.id, id as string),
      }),
      ai_board_binh_luan: hubTool({
        id: 'ai_board_binh_luan',
        title: 'Bình luận vào dự án AI',
        level: 'nhap',
        description: 'Thêm một bình luận (ghi chú tiến độ) vào dự án, tên người viết là "Agent MCP".',
        input: z.object({ id: ID, content: z.string() }),
        run: async ({ id, content }, org) =>
          this._board.addComment(org.id, id as string, null, 'Agent MCP', content as string),
      }),
    };
  }
}
