// Người cùng làm của một dự án / video: lưu một chuỗi "a, b, c" (tên có thể có dấu cách).
export const membersOf = (v?: string | null): string[] => [
  ...new Set(
    String(v || '')
      .split(/[,;\n]+/)
      .map((x) => x.trim())
      .filter(Boolean)
  ),
];
export const joinMembers = (v: unknown): string =>
  membersOf(Array.isArray(v) ? v.join(',') : String(v ?? '')).join(', ');
