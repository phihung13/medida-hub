import { AiBoardComponent } from '@gitroom/frontend/components/ai-board/ai-board.component';

export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'Social Hub — Dự án team AI',
  description: '',
};
export default async function Page() {
  return <AiBoardComponent />;
}
