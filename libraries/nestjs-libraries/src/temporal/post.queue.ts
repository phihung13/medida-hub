// Mỗi hàng đợi là một Temporal worker riêng (tốn RAM + CPU). Postiz gốc mở một
// worker cho MỖI mạng xã hội (32 cái); trường chỉ dùng vài kênh nên chỉ các kênh
// dưới đây có worker riêng, mạng khác nếu nối sau này vẫn chạy chung hàng `main`.
// Đổi bằng biến WORKER_QUEUES, phải đặt GIỐNG NHAU cho backend và orchestrator.
const DEDICATED = (
  process.env.WORKER_QUEUES || 'facebook,instagram,gmb,zalo,youtube'
)
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

// zalo-video → zalo, instagram-standalone → instagram.
const baseOf = (identifier: string) => identifier.split('-')[0].toLowerCase();

export const hasOwnQueue = (identifier: string) =>
  DEDICATED.includes(baseOf(identifier));

export const postQueue = (identifier: string) =>
  hasOwnQueue(identifier) ? baseOf(identifier) : 'main';
