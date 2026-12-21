import { AiBoardComponent } from '@gitroom/frontend/components/ai-board/ai-board.component';
import { Metadata } from 'next';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Social Hub — Dự án team Marketing',
  description: '',
};
export default async function Page() {
  return <AiBoardComponent board="mkt" />;
}
