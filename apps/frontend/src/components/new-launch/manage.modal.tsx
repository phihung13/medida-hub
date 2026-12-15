'use client';

import React, {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AddEditModalProps } from '@gitroom/frontend/components/new-launch/add.edit.modal.inner';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { PicksSocialsComponent } from '@gitroom/frontend/components/new-launch/picks.socials.component';
import { EditorWrapper } from '@gitroom/frontend/components/new-launch/editor';
import { SelectCurrent } from '@gitroom/frontend/components/new-launch/select.current';
import { ShowAllProviders } from '@gitroom/frontend/components/new-launch/providers/show.all.providers';
import { useExistingData } from '@gitroom/frontend/components/launches/helpers/use.existing.data';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { DatePicker } from '@gitroom/frontend/components/launches/helpers/date.picker';
import { useShallow } from 'zustand/react/shallow';
import { RepeatComponent } from '@gitroom/frontend/components/launches/repeat.component';
import { TagsComponent } from '@gitroom/frontend/components/launches/tags.component';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { capitalize } from 'lodash';
import { SelectCustomer } from '@gitroom/frontend/components/launches/select.customer';
import { CopilotPopup } from '@copilotkit/react-ui';
import { DummyCodeComponent } from '@gitroom/frontend/components/new-launch/dummy.code.component';
import { CreationMethodBadge } from '@gitroom/frontend/components/launches/creation.method.badge';
import {
  SettingsIcon,
  ChevronDownIcon,
  CloseIcon,
  TrashIcon,
  DropdownArrowSmallIcon,
} from '@gitroom/frontend/components/ui/icons';
import { useHasScroll } from '@gitroom/frontend/components/ui/is.scroll.hook';
import { useShortlinkPreference } from '@gitroom/frontend/components/settings/shortlink-preference.component';
import dayjs from 'dayjs';
import { Button } from '@gitroom/react/form/button';
import { useIsMobile } from '@gitroom/frontend/components/new-layout/use.is.mobile';
import {
  trackFeature,
  trackFeatureError,
} from '@gitroom/frontend/components/usage/usage.tracker';

// Khoá thu thập sử dụng (docs/THU_THAP_SU_DUNG.md) — cố định, đừng đổi tên.
const USAGE_KEY = {
  draft: 'bai-viet.luu-nhap',
  now: 'bai-viet.dang-ngay',
  schedule: 'bai-viet.len-lich',
  update: 'bai-viet.cap-nhat',
} as const;

// Một phần của bài (bình luận / thread) không có chữ lẫn ảnh/video.
const isEmptyPart = (value: any) =>
  !(value?.media || []).length &&
  !String(value?.content || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();

export const ManageModal: FC<AddEditModalProps> = (props) => {
  const t = useT();
  const fetch = useFetch();
  const ref = useRef(null);
  const existingData = useExistingData();
  const [loading, setLoading] = useState(false);
  const toaster = useToaster();
  const modal = useModals();
  const [showSettings, setShowSettings] = useState(false);
  const isMobile = useIsMobile();
  // Mobile: composer chia 2 tab Soạn/Xem trước — cả 2 pane luôn mounted,
  // chỉ ẩn/hiện bằng class mobile:. Desktop không đọc state này.
  const [mobileTab, setMobileTab] = useState<'compose' | 'preview'>('compose');
  const { data: shortlinkPreferenceData } = useShortlinkPreference();

  const { addEditSets, mutate, customClose, dummy } = props;
  // Mốc mở khung soạn — đo "soạn một bài mất bao lâu".
  const openedAt = useRef(Date.now());
  useEffect(() => {
    if (dummy || addEditSets) return;
    trackFeature('bai-viet.mo-khung-soan', {
      extra: { sua: !!existingData?.group },
    });
  }, []);

  const {
    selectedIntegrations,
    hide,
    date,
    setDate,
    repeater,
    setRepeater,
    tags,
    setTags,
    integrations,
    setSelectedIntegrations,
    locked,
    current,
    activateExitButton,
    setHide,
  } = useLaunchStore(
    useShallow((state) => ({
      hide: state.hide,
      setHide: state.setHide,
      date: state.date,
      setDate: state.setDate,
      current: state.current,
      repeater: state.repeater,
      setRepeater: state.setRepeater,
      tags: state.tags,
      setTags: state.setTags,
      selectedIntegrations: state.selectedIntegrations,
      integrations: state.integrations,
      setSelectedIntegrations: state.setSelectedIntegrations,
      locked: state.locked,
      activateExitButton: state.activateExitButton,
    }))
  );

  useEffect(() => {
    if (hide) {
      setHide(false);
    }
  }, [hide]);

  const currentIntegrationText = useMemo(() => {
    if (current === 'global') {
      return (
        <div className="flex items-center gap-[10px]">
          <div className="relative">
            <SettingsIcon size={15} className="text-textItemBlur" />
          </div>
          <div>{t('settings', 'Settings')}</div>
        </div>
      );
    }

    const currentIntegration = integrations.find((p) => p.id === current)!;

    return (
      <div className="flex items-center gap-[10px]">
        <div className="relative">
          <img
            src={`/icons/platforms/${currentIntegration.identifier}.png`}
            className="w-[20px] h-[20px] rounded-[4px]"
            alt={currentIntegration.identifier}
          />
          <SettingsIcon
            size={15}
            className="text-textItemBlur absolute -end-[5px] -bottom-[5px]"
          />
        </div>
        <div>
          {currentIntegration.name} {t('channel_settings', 'Settings')}
        </div>
      </div>
    );
  }, [current]);

  const changeCustomer = useCallback(
    (customer: string) => {
      const neededIntegrations = integrations.filter(
        (p) => p?.customer?.id === customer
      );
      setSelectedIntegrations(
        neededIntegrations.map((p) => ({
          settings: {},
          selectedIntegrations: p,
        }))
      );
    },
    [integrations]
  );

  const askClose = useCallback(async () => {
    if (!activateExitButton || dummy) {
      return;
    }

    if (
      await deleteDialog(
        t(
          'are_you_sure_you_want_to_close_this_modal_all_data_will_be_lost',
          'Are you sure you want to close this modal? (all data will be lost)'
        ),
        t('yes_close_it', 'Yes, close it!')
      )
    ) {
      if (customClose) {
        customClose();
        return;
      }
      modal.closeAll();
    }
  }, [activateExitButton, dummy]);

  const deletePost = useCallback(async () => {
    setLoading(true);
    if (
      !(await deleteDialog(
        t(
          'are_you_sure_you_want_to_delete_post',
          'Are you sure you want to delete this post?'
        ),
        t('yes_delete_it', 'Yes, delete it!')
      ))
    ) {
      setLoading(false);
      return;
    }
    await fetch(`/posts/${existingData.group}`, {
      method: 'DELETE',
    });
    trackFeature('bai-viet.xoa', { extra: { tu: 'khung-soan' } });
    mutate();
    modal.closeAll();
    return;
  }, [existingData, mutate, modal]);

  const schedule = useCallback(
    (type: 'draft' | 'now' | 'schedule' | 'update') => async () => {
      if (
        (type === 'now' || type === 'schedule') &&
        (existingData?.posts?.[0]?.state === 'PUBLISHED' ||
          (existingData?.posts?.[0]?.state === 'QUEUE' &&
            dayjs().isAfter(date.utc())))
      ) {
        const whatToDo = await new Promise((resolve) => {
          modal.openModal({
            title: 'What do you want to do?',
            children: (
              <div className="flex flex-col">
                <div className="text-[20px] mb-[20px]">
                  This post was already published, what do you want to do?
                </div>
                <div className="flex w-full gap-[10px]">
                  <div className="flex-1 flex">
                    <Button
                      type="button"
                      className="flex-1"
                      onClick={() => resolve('update')}
                    >
                      Just update the post details
                    </Button>
                  </div>
                  <div className="flex-1 flex">
                    <Button
                      type="button"
                      className="flex-1"
                      onClick={() => resolve('republish')}
                    >
                      Republish the post
                    </Button>
                  </div>
                </div>
              </div>
            ),
          });
        });

        if (whatToDo === 'update') {
          type = 'update';
        }
      }

      setLoading(true);

      // Pull the local values to build the payload, but rely on the server
      // (`/posts/valid`) for the actual validation — checkValidity now lives
      // server-side so it can't be bypassed.
      const allValues = await ref.current.getAllValues();

      const integrationById = (id: string) =>
        selectedIntegrations.find((p) => p.integration.id === id);

      const group = existingData.group || makeId(10);

      const posts = allValues.map((post: any) => ({
        integration: {
          id: post.id,
        },
        group,
        settings: { ...(post.settings || {}) },
        // Bỏ phần bình luận/thread trống (vd xoá hết chữ ô bình luận đầu) thay
        // vì chặn cả bài — phần đầu (bài chính) luôn giữ để server kiểm.
        value: post.values.filter((value: any, i: number) => i === 0 || !isEmptyPart(value)).map((value: any) => ({
          ...(value.id ? { id: value.id } : {}),
          content: value.content,
          delay: value.delay || 0,
          image:
            (value?.media || []).map(
              ({ id, path, alt, thumbnail, thumbnailTimestamp }: any) => ({
                id,
                path,
                alt,
                thumbnail,
                thumbnailTimestamp,
              })
            ) || [],
        })),
      }));

      if (!dummy) {
        const checkAllValid = await (
          await fetch('/posts/valid', {
            method: 'POST',
            body: JSON.stringify({ type, posts }),
          })
        ).json();

        const focus = (id: string, where: 'fix' | 'preview') => {
          integrationById(id)?.ref?.current?.[where]?.();
        };

        const notEnoughChars = checkAllValid.filter((p: any) => p.emptyContent);

        for (const item of notEnoughChars) {
          trackFeatureError(USAGE_KEY[type], 'THIEU_NOI_DUNG', {
            kenh: item.identifier,
          });
          toaster.show(
            `${capitalize(item.identifier.split('-')[0])} (${item.name}):` +
              ' ' +
              t(
                'post_needs_content_or_image',
                'Your post should have at least one character or one image.'
              ),
            'warning'
          );
          setLoading(false);
          focus(item.id, 'preview');
          // Mobile: lỗi nằm ở preview → nhảy sang tab Xem trước cho thấy ngay
          if (isMobile) {
            setMobileTab('preview');
          }
          return;
        }

        if (type !== 'draft') {
          for (const item of checkAllValid) {
            if (item.valid === false) {
              trackFeatureError(USAGE_KEY[type], 'CAI_DAT_SAI', {
                kenh: item.identifier,
              });
              toaster.show(
                `${capitalize(item.identifier.split('-')[0])} (${item.name}): ${
                  item.settingsError ||
                  t('please_fix_your_settings', 'Please fix your settings')
                }`,
                'warning'
              );
              focus(item.id, 'fix');
              setLoading(false);
              setShowSettings(true);
              // Mobile: panel settings nằm bên tab Soạn
              if (isMobile) {
                setMobileTab('compose');
              }
              return;
            }

            if (item.errors !== true) {
              trackFeatureError(USAGE_KEY[type], 'NOI_DUNG_KHONG_HOP_LE', {
                kenh: item.identifier,
              });
              toaster.show(
                `${capitalize(item.identifier.split('-')[0])} (${item.name}): ${
                  item.errors
                }`,
                'warning'
              );
              focus(item.id, 'preview');
              setLoading(false);
              setShowSettings(false);
              if (isMobile) {
                setMobileTab('preview');
              }
              return;
            }

            if (item.tooLong) {
              trackFeatureError(USAGE_KEY[type], 'QUA_DAI', {
                kenh: item.identifier,
              });
              toaster.show(
                `${item.name} (${item.identifier}) ${t(
                  'post_is_too_long',
                  'post is too long, please fix it'
                )}`,
                'warning'
              );
              focus(item.id, 'preview');
              setLoading(false);
              if (isMobile) {
                setMobileTab('preview');
              }
              return;
            }
          }
        }
      }

      const shortlinkPreference = shortlinkPreferenceData?.shortlink || 'ASK';

      let shortLink = false;

      if (!dummy && shortlinkPreference !== 'NO') {
        const shortLinkUrl = await (
          await fetch('/posts/should-shortlink', {
            method: 'POST',
            body: JSON.stringify({
              messages: allValues
                // platforms that remove links won't keep shortlinks either
                .filter(
                  (p: any) => !integrationById(p.id)?.integration?.stripLinks
                )
                .flatMap((p: any) => p.values.flatMap((a: any) => a.content)),
            }),
          })
        ).json();

        if (shortLinkUrl.ask) {
          if (shortlinkPreference === 'YES') {
            // Automatically shortlink without asking
            shortLink = true;
          } else {
            // ASK: Show the dialog
            shortLink = await deleteDialog(
              t(
                'shortlink_urls_question',
                'Do you want to shortlink the URLs? it will let you get statistics over clicks'
              ),
              t('yes_shortlink_it', 'Yes, shortlink it!')
            );
          }
        }
      }

      const data = {
        type,
        ...(repeater ? { inter: repeater } : {}),
        tags,
        shortLink,
        date: date.utc().format('YYYY-MM-DDTHH:mm:ss'),
        posts,
      };

      if (dummy) {
        modal.openModal({
          title: '',
          children: <DummyCodeComponent code={data} />,
          classNames: {
            modal: 'w-[100%] bg-transparent text-textColor',
          },
          size: '100%',
          withCloseButton: false,
          closeOnEscape: true,
          closeOnClickOutside: true,
        });

        setLoading(false);
      }

      if (!dummy) {
        if (addEditSets) {
          addEditSets(data);
        } else {
          const res = await fetch('/posts', {
            method: 'POST',
            body: JSON.stringify(data),
          });
          // Chỉ số đếm — không bao giờ gửi nội dung bài / tên kênh.
          const extra = {
            so_kenh: posts.length,
            so_phan: posts.reduce(
              (n: number, p: any) => n + (p.value?.length || 0),
              0
            ),
            so_media: posts.reduce(
              (n: number, p: any) =>
                n +
                (p.value || []).reduce(
                  (m: number, v: any) => m + (v.image?.length || 0),
                  0
                ),
              0
            ),
            sua: !!existingData?.group,
            lap_lai: !!repeater,
          };
          if (res.ok) {
            trackFeature(USAGE_KEY[type], {
              durationMs: Math.min(Date.now() - openedAt.current, 86_400_000),
              extra,
            });
          } else {
            trackFeatureError(USAGE_KEY[type], `HTTP_${res.status}`, extra);
            // Trước đây vẫn báo "Đã lưu" và đóng khung dù server từ chối →
            // người dùng tưởng đã lưu/đăng. Giờ báo đúng lý do, giữ khung mở.
            const err = await res.json().catch(() => null);
            toaster.show(
              `${
                err?.provider
                  ? `${capitalize(String(err.provider).split('-')[0])}${err.name ? ` (${err.name})` : ''}: `
                  : ''
              }${
                (Array.isArray(err?.message) ? err.message[0] : err?.message) ||
                t('post_save_failed', 'Chưa lưu được bài, thử lại sau ít giây.')
              }`,
              'warning'
            );
            setLoading(false);
            return;
          }
        }

        if (!addEditSets) {
          mutate();
          toaster.show(
            !existingData.integration
              ? t('added_successfully', 'Added successfully')
              : t('updated_successfully', 'Updated successfully')
          );
        }
        if (customClose) {
          setTimeout(() => {
            customClose();
          }, 2000);
        }

        if (!addEditSets) {
          modal.closeAll();
        }
      }
    },
    [ref, repeater, tags, date, addEditSets, dummy, shortlinkPreferenceData, isMobile]
  );

  return (
    // Mobile: bỏ khung-trong-khung — modal dán sát mép màn như app
    <div className="w-full h-full flex-1 p-[40px] tablet:p-[16px] mobile:p-0 flex relative">
      <div className="flex flex-1 bg-newBgColorInner rounded-[20px] mobile:rounded-none flex-col min-w-0">
        <div className="flex-1 flex mobile:flex-col mobile:min-h-0 min-w-0">
          <div
            className={clsx(
              'flex flex-col flex-1 border-e border-newBorder mobile:border-e-0 min-w-0',
              // Tab Xem trước: cột soạn co lại chỉ còn header + hàng chọn kênh
              mobileTab === 'preview' && 'mobile:flex-none'
            )}
          >
            <div className="bg-newBgColor h-[65px] rounded-s-[20px] mobile:rounded-none mobile:h-[56px] mobile:px-[14px] mobile:text-[17px] !rounded-b-[0] flex items-center gap-[12px] px-[20px] text-[20px] font-[600]">
              {existingData?.integration
                ? t('edit_post_title', 'Edit Post')
                : t('create_post_title', 'Create Post')}
              <CreationMethodBadge
                creationMethod={existingData?.posts?.[0]?.creationMethod}
                size="sm"
              />
              {/* Mobile: nút đóng ở header chính (header preview bị ẩn) */}
              <button
                type="button"
                onClick={askClose}
                aria-label={t('close', 'Close')}
                className="hidden mobile:flex ms-auto -me-[8px] w-[44px] h-[44px] items-center justify-center tap-shrink"
              >
                <CloseIcon className="text-[#A3A3A3]" />
              </button>
            </div>
            <div className="flex-1 flex flex-col gap-[16px]">
              <div
                className={clsx(
                  'flex-1 relative',
                  showSettings && 'hidden',
                  mobileTab === 'preview' && 'mobile:flex-none'
                )}
              >
                <div
                  id="social-content"
                  className={clsx(
                    'gap-[32px] mobile:gap-[16px] flex flex-col pe-[8px] pt-[20px] ps-[20px] mobile:ps-[12px] mobile:pe-[12px] mobile:pt-[12px] absolute top-0 left-0 w-full h-full overflow-x-hidden overflow-y-scroll scrollbar scrollbar-thumb-newColColor scrollbar-track-newBgColorInner',
                    // Tab Xem trước: bỏ scroll nội bộ, cao theo nội dung thật
                    mobileTab === 'preview' &&
                      'mobile:static mobile:h-auto mobile:overflow-visible'
                  )}
                >
                  <div className="flex flex-col gap-[8px]">
                    {/* Đã bỏ câu gợi ý "Nhấp vào ảnh đại diện của một kênh bên dưới
                        để bắt đầu bài đăng": nó chỉ hiện khi chưa chọn kênh — đúng lúc
                        nút chính cũng đang ghi "Chọn một kênh ở trên", tức hai câu nói
                        cùng một ý. Chấm tím nhấp nháy đi kèm cũng là màu nhấn thứ ba. */}
                    <div className="flex w-full">
                      <div className="flex flex-1">
                        <PicksSocialsComponent toolTip={true} />
                      </div>
                      <div>
                        {/* Sửa bài CÓ SẴN thì không đổi được kênh (cùng luật với
                            PicksSocialsComponent và SelectCurrent): đổi kênh lúc
                            này sẽ thay sạch selectedIntegrations, mà nội dung bài
                            nằm ở internal của kênh cũ nên sẽ mất. */}
                        {!dummy && !existingData.integration && (
                          <SelectCustomer
                            onChange={changeCustomer}
                            integrations={integrations}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                  {/* Mobile: segmented 2 tab ngay dưới hàng chọn kênh, dính đỉnh khi cuộn */}
                  <div className="hidden mobile:flex mobile:sticky mobile:top-0 mobile:z-[120] py-[4px] bg-newBgColorInner">
                    <div className="flex flex-1 gap-[4px] p-[4px] rounded-[10px] bg-newBgColor">
                      <button
                        type="button"
                        onClick={() => setMobileTab('compose')}
                        className={clsx(
                          'flex-1 h-[44px] rounded-[8px] text-[14px] font-[600] tap-shrink',
                          mobileTab === 'compose'
                            ? 'bg-boxFocused text-newTextColor'
                            : 'text-textItemBlur'
                        )}
                      >
                        {t('composer_tab_compose', 'Soạn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileTab('preview')}
                        className={clsx(
                          'flex-1 h-[44px] rounded-[8px] text-[14px] font-[600] tap-shrink',
                          mobileTab === 'preview'
                            ? 'bg-boxFocused text-newTextColor'
                            : 'text-textItemBlur'
                        )}
                      >
                        {t('composer_tab_preview', 'Xem trước')}
                      </button>
                    </div>
                  </div>
                  <div
                    className={clsx(
                      'flex flex-1 gap-[6px] flex-col',
                      mobileTab === 'preview' && 'mobile:hidden'
                    )}
                  >
                    <div>{!existingData.integration && <SelectCurrent />}</div>
                    <div className="flex-1 flex">
                      {!hide && <EditorWrapper totalPosts={1} value="" />}
                    </div>
                    <div
                      id="social-empty"
                      className={clsx(
                        'pb-[16px]'
                        // current !== 'global' && 'hidden'
                      )}
                    />
                  </div>
                </div>
              </div>
              <div
                id="wrapper-settings"
                className={clsx(
                  'pb-[20px] px-[20px] mobile:px-[12px] mobile:pb-[12px] select-none',
                  showSettings && 'flex-1 flex pt-[20px]',
                  current === 'global' && 'hidden',
                  // Settings thuộc tab Soạn — ẩn khi đang Xem trước
                  mobileTab === 'preview' && 'mobile:hidden'
                )}
              >
                <div className="flex-1 flex flex-col rounded-[12px] gap-[12px] overflow-hidden bg-newSettings">
                  {/* Thanh mở cài đặt kênh: trước là khối xanh đặc phủ kín chiều
                      ngang (mã màu cứng #1e6fd9) — màu nhấn chính bị dùng cho một
                      thứ phụ, giành chú ý với nút Lên lịch. Giờ là một hàng mảnh
                      trung tính. <button> + aria-expanded thay cho <div onClick>
                      để bàn phím và trình đọc màn hình dùng được. */}
                  <button
                    type="button"
                    onClick={() => setShowSettings(!showSettings)}
                    aria-expanded={showSettings}
                    className={clsx(
                      'w-full text-start bg-newBgColorInner border border-newBorder hover:bg-boxHover transition-colors rounded-[12px] flex items-center gap-[8px] cursor-pointer px-[12px] py-[10px] outline-none focus-visible:ring-2 focus-visible:ring-btnPrimary',
                      showSettings ? '!rounded-b-none' : ''
                    )}
                  >
                    <div className="flex-1 text-[13px] font-[500] text-newTextColor">
                      {currentIntegrationText}
                    </div>
                    <div>
                      <ChevronDownIcon
                        rotated={showSettings}
                        className="text-textItemBlur"
                      />
                    </div>
                  </button>
                  <div
                    className={clsx(
                      !showSettings ? 'hidden' : 'flex-1',
                      'text-[14px] text-textColor font-[500] relative'
                    )}
                  >
                    <div className="absolute left-0 top-0 w-full h-full flex flex-col overflow-x-hidden overflow-y-auto scrollbar scrollbar-thumb-newBgColorInner scrollbar-track-newColColor">
                      <div
                        id="social-settings"
                        className="flex flex-col gap-[20px] bg-newBgColor"
                      />
                    </div>
                  </div>
                  <style>
                    {`#social-settings [data-id="${current}"] {display: block !important;}`}
                  </style>
                </div>
              </div>
            </div>
          </div>
          <div
            className={clsx(
              'w-[580px] mobile:w-full flex flex-col',
              // 2 tab mobile: pane vẫn mounted, chỉ ẩn/hiện bằng class
              mobileTab === 'compose'
                ? 'mobile:hidden'
                : 'mobile:flex-1 mobile:min-h-0'
            )}
          >
            <div className="bg-newBgColor h-[65px] rounded-e-[20px] !rounded-b-[0] flex items-center px-[20px] text-[20px] font-[600] mobile:hidden">
              <div className="flex-1">{t('post_preview', 'Post Preview')}</div>
              <div className="cursor-pointer">
                <CloseIcon onClick={askClose} className="text-[#A3A3A3]" />
              </div>
            </div>
            <div className="flex-1 relative mobile:min-h-0">
              <Scrollable
                scrollClasses="!pe-[20px]"
                className="absolute top-0 p-[20px] pe-[8px] mobile:p-[12px] left-0 w-full h-full overflow-x-hidden overflow-y-scroll scrollbar scrollbar-thumb-newColColor scrollbar-track-newBgColorInner"
              >
                <ShowAllProviders ref={ref} />
              </Scrollable>
            </div>
          </div>
        </div>
        {/* Footer mobile = thanh sticky đáy dạng lưới: [chip phụ] / [ngày giờ] / [Nháp | Đăng] */}
        <div className="select-none min-h-[84px] py-[20px] border-t border-newBorder flex items-center mobile:grid mobile:grid-cols-2 mobile:items-stretch mobile:gap-[8px] mobile:min-h-0 mobile:px-[12px] mobile:py-[10px] mobile:pb-[calc(10px+env(safe-area-inset-bottom,0px))] mobile:sticky mobile:bottom-0 mobile:z-[150] mobile:bg-newBgColorInner">
          <div
            className={clsx(
              'flex-1 flex ps-[20px] gap-[8px] mobile:ps-0 mobile:flex-wrap mobile:col-span-2 mobile:items-center',
              dummy && !existingData?.integration && 'mobile:hidden'
            )}
          >
            {!dummy && (
              <TagsComponent
                name="tags"
                label={t('tags', 'Tags')}
                initial={tags}
                onChange={(e) => {
                  setTags(e.target.value);
                }}
              />
            )}

            {!dummy && (
              <RepeatComponent repeat={repeater} onChange={setRepeater} />
            )}
            {/* Mobile: Đăng ngay + Xóa thành chip trong hàng phụ (desktop giữ vị trí gốc) */}
            {!dummy && !addEditSets && (
              <button
                onClick={schedule('now')}
                disabled={
                  selectedIntegrations.length === 0 || loading || locked
                }
                className="hidden mobile:flex disabled:cursor-not-allowed disabled:opacity-60 h-[44px] px-[14px] items-center gap-[6px] rounded-[8px] border border-[#D82D7E]/60 text-[#D82D7E] text-[14px] font-[600] shrink-0 tap-shrink"
              >
                {t('post_now', 'Post Now')}
              </button>
            )}
            {existingData?.integration && (
              <button
                onClick={deletePost}
                className="hidden mobile:flex h-[44px] px-[14px] items-center gap-[6px] rounded-[8px] border border-[#FF3F3F]/50 text-[#FF3F3F] text-[14px] font-[600] shrink-0 tap-shrink"
              >
                <TrashIcon />
                {t('delete_post', 'Delete Post')}
              </button>
            )}
          </div>
          {/* Mobile: bung phần tử con vào lưới footer (display:contents) */}
          <div className="pe-[20px] flex items-center justify-end gap-[8px] mobile:contents">
            {existingData?.integration && (
              <button
                onClick={deletePost}
                className="cursor-pointer flex text-[#FF3F3F] gap-[8px] items-center text-[15px] font-[600] mobile:hidden"
              >
                <div>
                  <TrashIcon />
                </div>
                <div>{t('delete_post', 'Delete Post')}</div>
              </button>
            )}
            <DatePicker onChange={setDate} date={date} />
            {!addEditSets && (
              <button
                disabled={
                  selectedIntegrations.length === 0 || loading || locked
                }
                onClick={schedule('draft')}
                className="relative cursor-pointer disabled:cursor-not-allowed px-[20px] h-[44px] mobile:h-[48px] bg-btnSimple justify-center items-center flex rounded-[8px] text-[15px] font-[600] mobile:w-full"
              >
                {loading && (
                  <div className="absolute left-[50%] top-[50%] -translate-y-[50%] -translate-x-[50%]">
                    <div className="animate-spin h-[20px] w-[20px] border-4 border-textColor border-t-transparent rounded-full" />
                  </div>
                )}
                <div className={clsx(loading && 'invisible')}>
                  {t('save_as_draft', 'Save as Draft')}
                </div>
              </button>
            )}
            {addEditSets && (
              <button
                className="text-white text-[15px] font-[600] min-w-[180px] mobile:min-w-0 mobile:col-span-2 mobile:h-[48px] btnSub disabled:cursor-not-allowed disabled:opacity-80 outline-none gap-[8px] flex justify-center items-center h-[44px] rounded-[8px] bg-[#1e6fd9] ps-[20px] pe-[16px]"
                disabled={
                  selectedIntegrations.length === 0 || loading || locked
                }
                onClick={schedule('draft')}
              >
                Save Set
              </button>
            )}
            {!addEditSets && (
              <div className="group cursor-pointer relative mobile:contents">
                <button
                  disabled={
                    selectedIntegrations.length === 0 || loading || locked
                  }
                  onClick={schedule('schedule')}
                  className="text-white relative min-w-[180px] mobile:min-w-0 mobile:w-full mobile:h-[48px] btnSub disabled:cursor-not-allowed disabled:opacity-80 outline-none gap-[8px] flex justify-center items-center h-[44px] rounded-[8px] bg-[#1e6fd9] ps-[20px] pe-[16px]"
                >
                  {loading && (
                    <div className="absolute left-[50%] top-[50%] -translate-y-[50%] -translate-x-[50%]">
                      <div className="animate-spin h-[20px] w-[20px] border-4 border-white border-t-transparent rounded-full" />
                    </div>
                  )}
                  <div
                    className={clsx(
                      'text-[15px] font-[600]',
                      loading && 'invisible'
                    )}
                  >
                    {selectedIntegrations.length === 0
                      ? t('select_channel_above', 'Select a channel above')
                      : dummy
                      ? t('create_output', 'Create output')
                      : !existingData?.integration
                      ? t('add_to_calendar', 'Add to calendar')
                      : existingData?.posts?.[0]?.state === 'DRAFT'
                      ? t('schedule', 'Schedule')
                      : t('update', 'Update')}
                  </div>
                  {!dummy && (
                    <div className="flex justify-center items-center h-[20px] w-[20px] pt-[4px] arrow-change">
                      <DropdownArrowSmallIcon className="group-hover:rotate-180 text-white" />
                    </div>
                  )}
                </button>

                {!dummy && (
                  <button
                    onClick={schedule('now')}
                    disabled={
                      selectedIntegrations.length === 0 || loading || locked
                    }
                    className="rounded-[8px] z-[300] disabled:cursor-not-allowed disabled:opacity-80 hidden group-hover:flex mobile:!hidden absolute bottom-[100%] -left-[12px] p-[12px] w-[206px] bg-newBgColorInner"
                  >
                    <div className="text-white rounded-[8px] bg-[#D82D7E] h-[44px] w-full flex justify-center items-center post-now">
                      {t('post_now', 'Post Now')}
                    </div>
                  </button>
                )}
                {/* Mobile không có hover → Post Now là chip ở hàng phụ phía trên */}
              </div>
            )}
          </div>
        </div>
      </div>
      <CopilotPopup
        hitEscapeToClose={false}
        clickOutsideToClose={true}
        instructions={`
You are an assistant that help the user to schedule their social media posts,
Here are the things you can do:
- Add a new comment / post to the list of posts
- Delete a comment / post from the list of posts
- Add content to the comment / post
- Activate or deactivate the comment / post

Post content can be added using the addPostContentFor{num} function.
After using the addPostFor{num} it will create a new addPostContentFor{num+ 1} function.
`}
        labels={{
          title: t('your_assistant', 'Your Assistant'),
          initial: t(
            'assistant_initial_message',
            'Hi! I can help you to refine your social media posts.'
          ),
        }}
      />
    </div>
  );
};

const Scrollable: FC<{
  className: string;
  scrollClasses: string;
  children: ReactNode;
}> = ({ className, scrollClasses, children }) => {
  const ref = useRef(undefined);
  const hasScroll = useHasScroll(ref);
  return (
    <div className={clsx(className, hasScroll && scrollClasses)} ref={ref}>
      {children}
    </div>
  );
};
