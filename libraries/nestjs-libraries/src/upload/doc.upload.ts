import { BadRequestException } from '@nestjs/common';
import { mkdirSync, writeFileSync } from 'fs';
import { randomBytes } from 'crypto';

// Tài liệu đính kèm (PRD…): chỉ nhận các đuôi văn phòng / ảnh / văn bản thuần.
// File được nginx phát ở /uploads với CSP sandbox + nosniff + octet-stream,
// nên html/md… chỉ tải về chứ không chạy trên miền Hub.
export const DOC_EXTS = new Set([
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'md', 'html', 'htm',
  'rtf', 'odt', 'ods', 'zip', 'png', 'jpg', 'jpeg', 'webp', 'gif',
]);
export const DOC_MAX_BYTES = 50 * 1024 * 1024;

export const saveDocFile = (file: Express.Multer.File): string => {
  const dirRoot = process.env.UPLOAD_DIRECTORY;
  if (!file?.buffer || !Buffer.isBuffer(file.buffer) || !file.buffer.length) {
    throw new BadRequestException('Không đọc được file.');
  }
  if (process.env.STORAGE_PROVIDER && process.env.STORAGE_PROVIDER !== 'local') {
    throw new BadRequestException('Chỗ lưu hiện tại chưa hỗ trợ tải tài liệu lên, hãy dán link.');
  }
  if (!dirRoot) throw new BadRequestException('Chưa cấu hình thư mục lưu file.');
  if (file.size > DOC_MAX_BYTES) throw new BadRequestException('File quá lớn (tối đa 50 MB).');

  // Tên gốc có thể bị multer đọc theo latin1 → đọc lại thành UTF-8.
  let name = file.originalname || 'tai-lieu';
  try {
    name = Buffer.from(name, 'latin1').toString('utf8');
  } catch {
    /* giữ nguyên */
  }
  const m = name.match(/\.([A-Za-z0-9]{1,5})$/);
  const ext = (m ? m[1] : '').toLowerCase();
  if (!DOC_EXTS.has(ext)) {
    throw new BadRequestException('Loại file chưa được hỗ trợ (nhận pdf, word, excel, powerpoint, html, md, csv, txt, zip, ảnh).');
  }
  const base =
    name
      .replace(/\.[^.]*$/, '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/gi, 'd')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'tai-lieu';

  const now = new Date();
  const inner = `/docs/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
  mkdirSync(`${dirRoot}${inner}`, { recursive: true });
  const fileName = `${randomBytes(6).toString('hex')}-${base}.${ext}`;
  writeFileSync(`${dirRoot}${inner}/${fileName}`, file.buffer);
  return `${process.env.FRONTEND_URL}/uploads${inner}/${fileName}`;
};
