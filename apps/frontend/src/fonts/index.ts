import localFont from 'next/font/local';

// ============================================================================
//  Font tự lưu trong repo (bản đầy đủ, có dấu tiếng Việt, từ github.com/google/fonts,
//  giấy phép SIL OFL 1.1 — xem OFL-*.txt cạnh đây). Trước đây dùng next/font/google:
//  mỗi lần build phải tải font từ Google, mạng chập chờn là build hỏng
//  ("Can't resolve '@vercel/turbopack-next/internal/font/google/font'").
//  Plus Jakarta Sans là font biến thiên (wght 200–800): một file cho mọi độ đậm.
// ============================================================================

export const jakartaSans = localFont({
  src: [
    { path: './PlusJakartaSans.ttf', weight: '200 800', style: 'normal' },
    { path: './PlusJakartaSans-Italic.ttf', weight: '200 800', style: 'italic' },
  ],
  display: 'swap',
});

export const anton = localFont({
  src: './Anton-Regular.ttf',
  weight: '400',
  style: 'normal',
  display: 'swap',
});
