'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useBoard } from './board.context';
import type { AiComment, AiConfig, AiProject } from '@gitroom/helpers/utils/ai-board.logic';

const REFRESH_MS = 10000;

export const useAiConfig = () => {
  const fetch = useFetch();
  const { qs } = useBoard();
  return useSWR<AiConfig>('/ai-board/config' + qs, async (u: string) => (await fetch(u)).json(), {
    refreshInterval: REFRESH_MS,
  });
};

export const useAiProjects = () => {
  const fetch = useFetch();
  const { qs } = useBoard();
  return useSWR<AiProject[]>(
    '/ai-board/projects' + qs,
    async (u: string) => {
      const r = await (await fetch(u)).json();
      return Array.isArray(r) ? r : [];
    },
    { refreshInterval: REFRESH_MS }
  );
};

export const useAiComments = (projectId?: string) => {
  const fetch = useFetch();
  return useSWR<AiComment[]>(
    projectId ? `/ai-board/projects/${projectId}/comments` : null,
    async (u: string) => {
      const r = await (await fetch(u)).json();
      return Array.isArray(r) ? r : [];
    },
    { refreshInterval: REFRESH_MS }
  );
};

// Số bình luận cũ của sheet còn chờ nạp (0 → ẩn lời nhắc). Không cần làm mới liên tục.
export const useAiSheetComments = (enabled: boolean) => {
  const fetch = useFetch();
  return useSWR<{ pending: number; missing: string[] }>(
    enabled ? '/ai-board/seed-comments' : null,
    async (u: string) => {
      const r = await (await fetch(u)).json();
      return { pending: Number(r?.pending) || 0, missing: Array.isArray(r?.missing) ? r.missing : [] };
    },
    { revalidateOnFocus: false }
  );
};

export const useAiApi = () => {
  const fetch = useFetch();
  const { qs } = useBoard();
  // Lỗi từ backend (vd chạm giới hạn) được ném ra nguyên câu để hiện cho người dùng.
  return useCallback(
    async (url: string, method: string, body?: any) => {
      const res = await fetch(`/ai-board${url}${qs}`, {
        method,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const out = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          [out?.message].flat().filter(Boolean).join(', ') || 'Chưa lưu được, thử lại sau ít giây.'
        );
      }
      return out;
    },
    [fetch, qs]
  );
};
