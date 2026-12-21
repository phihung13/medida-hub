'use client';

import { createContext, useContext } from 'react';
import { BOARDS, BoardId } from '@gitroom/helpers/utils/ai-board.logic';

export const BoardContext = createContext<BoardId>('ai');

export const useBoard = () => {
  const id = useContext(BoardContext);
  return { id, meta: BOARDS[id], qs: id === 'ai' ? '' : `?board=${id}` };
};
