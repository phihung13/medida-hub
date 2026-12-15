'use client';

import { ComponentProps, FC } from 'react';
import { CopilotTextarea } from '@copilotkit/react-textarea';
import { CopilotScope } from '@gitroom/frontend/components/copilot/copilot.scope';

export const ScopedCopilotTextarea: FC<
  ComponentProps<typeof CopilotTextarea>
> = (props) => (
  <CopilotScope>
    <CopilotTextarea {...props} />
  </CopilotScope>
);
