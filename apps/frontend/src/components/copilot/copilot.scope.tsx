'use client';

import { FC, ReactNode, createContext, useContext } from 'react';
import { CopilotKit } from '@copilotkit/react-core';
import { resolveBaseUrl } from '@gitroom/helpers/utils/custom.fetch.func';
import { useVariables } from '@gitroom/react/helpers/variable.context';

const InScope = createContext(false);

// CopilotKit nặng ~1,5 MB JS. Trước đây bọc cả layout nên trang nào cũng tải; nay
// chỉ bọc đúng chỗ dùng AI (trình soạn bài, ô gợi ý chữ). Lồng nhau thì dùng chung
// phạm vi ngoài, để trợ lý trong trình soạn bài vẫn thấy mọi hành động.
// CHỈ import file này từ module được nạp bằng dynamic().
export const CopilotScope: FC<{ children: ReactNode }> = ({ children }) => {
  const { backendUrl } = useVariables();
  const inside = useContext(InScope);
  if (inside) {
    return <>{children}</>;
  }
  return (
    <InScope.Provider value={true}>
      <CopilotKit
        credentials="include"
        runtimeUrl={resolveBaseUrl(backendUrl) + '/copilot/chat'}
        showDevConsole={false}
      >
        {children}
      </CopilotKit>
    </InScope.Provider>
  );
};
