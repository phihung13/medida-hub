import { ComponentType } from 'react';
import dynamic from 'next/dynamic';
import { Web3ProviderInterface } from '@gitroom/frontend/components/launches/web3/web3.provider.interface';
import { TelegramProvider } from '@gitroom/frontend/components/launches/web3/providers/telegram.provider';
import { MoltbookProvider } from '@gitroom/frontend/components/launches/web3/providers/moltbook.provider';
// Farcaster kéo theo cả bộ ví Solana/Ethereum (~0,85 MB): chỉ tải khi bấm nối.
const WrapcasterProvider = dynamic<Web3ProviderInterface>(
  () =>
    import(
      '@gitroom/frontend/components/launches/web3/providers/wrapcaster.provider'
    ).then((m) => m.WrapcasterProvider),
  { ssr: false }
);
export const web3List: {
  identifier: string;
  component: ComponentType<Web3ProviderInterface>;
}[] = [
  {
    identifier: 'telegram',
    component: TelegramProvider,
  },
  {
    identifier: 'wrapcast',
    component: WrapcasterProvider,
  },
  {
    identifier: 'moltbook',
    component: MoltbookProvider,
  },
];
