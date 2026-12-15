'use client';

import FacebookProvider from '@gitroom/frontend/components/new-launch/providers/facebook/facebook.provider';
import InstagramProvider from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.collaborators';
import YoutubeProvider from '@gitroom/frontend/components/new-launch/providers/youtube/youtube.provider';
import TiktokProvider from '@gitroom/frontend/components/new-launch/providers/tiktok/tiktok.provider';
import ThreadsProvider from '@gitroom/frontend/components/new-launch/providers/threads/threads.provider';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import React, { FC, forwardRef, useEffect, useImperativeHandle } from 'react';
import clsx from 'clsx';
import { GeneralPreviewComponent } from '@gitroom/frontend/components/launches/general.preview.component';
import { IntegrationContext } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { Button } from '@gitroom/react/form/button';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { PostComment } from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import GmbProvider from '@gitroom/frontend/components/new-launch/providers/gmb/gmb.provider';
import ZaloProvider from '@gitroom/frontend/components/new-launch/providers/zalo/zalo.provider';
import ZaloVideoProvider from '@gitroom/frontend/components/new-launch/providers/zalo-video/zalo-video.provider';
import { EmptyPreview } from '@gitroom/frontend/components/new-launch/empty.preview';

export const Providers = [
  {
    identifier: 'zalo',
    component: ZaloProvider,
  },
  {
    identifier: 'zalo-video',
    component: ZaloVideoProvider,
  },
  {
    identifier: 'facebook',
    component: FacebookProvider,
  },
  {
    identifier: 'instagram',
    component: InstagramProvider,
  },
  {
    identifier: 'instagram-standalone',
    component: InstagramProvider,
  },
  {
    identifier: 'youtube',
    component: YoutubeProvider,
  },
  {
    identifier: 'tiktok',
    component: TiktokProvider,
  },
  {
    identifier: 'threads',
    component: ThreadsProvider,
  },
  {
    identifier: 'gmb',
    component: GmbProvider,
  },
];
export const ShowAllProviders = forwardRef((props, ref) => {
  const { date, current, global, selectedIntegrations, allIntegrations } =
    useLaunchStore(
      useShallow((state) => ({
        date: state.date,
        selectedIntegrations: state.selectedIntegrations,
        allIntegrations: state.integrations,
        current: state.current,
        global: state.global,
      }))
    );

  const t = useT();

  useImperativeHandle(ref, () => ({
    checkAllValid: async () => {
      return Promise.all(
        selectedIntegrations.map(async (p) => await p.ref?.current.isValid())
      );
    },
    getAllValues: async () => {
      return Promise.all(
        selectedIntegrations.map(async (p) => await p.ref?.current.getValues())
      );
    },
    triggerAll: () => {
      return selectedIntegrations.map(
        async (p) => await p.ref?.current.trigger()
      );
    },
  }));

  return (
    <div className="w-full flex flex-col flex-1">
      {current === 'global' && (
        <IntegrationContext.Provider
          value={{
            date,
            integration:
              selectedIntegrations?.[0]?.integration || allIntegrations?.[0],
            allIntegrations: selectedIntegrations.map((p) => p.integration),
            value: global.map((p) => ({
              id: p.id,
              content: p.content,
              image: p.media,
            })),
          }}
        >
          {global?.[0]?.content?.length === 0 ? (
            <EmptyPreview />
          ) : (
            <>
              {/* Mobile: nhãn kênh dính đỉnh — định hướng khi cuộn preview dài */}
              {!!selectedIntegrations?.[0] && (
                <div className="hidden mobile:flex sticky top-0 z-[60] items-center gap-[8px] py-[6px] mb-[8px] bg-newBgColorInner">
                  <img
                    src={`/icons/platforms/${selectedIntegrations[0].integration.identifier}.png`}
                    className="w-[16px] h-[16px] rounded-[4px]"
                    alt={selectedIntegrations[0].integration.identifier}
                  />
                  <span className="text-[12px] font-[600] text-textItemBlur truncate">
                    {selectedIntegrations[0].integration.name}
                  </span>
                </div>
              )}
              <div className="border border-borderPreview rounded-[12px] shadow-previewShadow">
                <GeneralPreviewComponent maximumCharacters={100000000} />
              </div>
            </>
          )}
        </IntegrationContext.Provider>
      )}
      {selectedIntegrations.map((integration) => {
        const { component: ProviderComponent } = Providers.find(
          (provider) =>
            provider.identifier === integration.integration.identifier
        ) || {
          component: Empty,
        };

        // Provider tự ẩn khi không phải kênh đang xem (current) → nhãn cũng
        // chỉ vẽ cho kênh đang hiện, tránh chuỗi nhãn mồ côi
        const isShown = current === integration.integration.id;

        return (
          <div
            key={integration.integration.id}
            className={clsx(isShown && 'mobile:mb-[16px]')}
          >
            {isShown && (
              <div className="hidden mobile:flex sticky top-0 z-[60] items-center gap-[8px] py-[6px] mb-[8px] bg-newBgColorInner">
                <img
                  src={`/icons/platforms/${integration.integration.identifier}.png`}
                  className="w-[16px] h-[16px] rounded-[4px]"
                  alt={integration.integration.identifier}
                />
                <span className="text-[12px] font-[600] text-textItemBlur truncate">
                  {integration.integration.name}
                </span>
              </div>
            )}
            <ProviderComponent
              ref={integration.ref}
              id={integration.integration.id}
            />
          </div>
        );
      })}
    </div>
  );
});

export const Empty: FC = () => {
  return null;
};
