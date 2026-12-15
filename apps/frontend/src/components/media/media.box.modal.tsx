'use client';

import { FC, useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import EventEmitter from 'events';

// Hộp chọn media gọi từ bất kỳ đâu. Nằm sẵn trong layout nên phải nhẹ: thư viện
// media (Uppy, ~0,5 MB) chỉ tải khi hộp thật sự mở.
const MediaBox = dynamic(
  () =>
    import('@gitroom/frontend/components/media/media.component').then(
      (m) => m.MediaBox
    ),
  { ssr: false }
);
const showModalEmitter = new EventEmitter();
export const ShowMediaBoxModal: FC = () => {
  const [showModal, setShowModal] = useState(false);
  const [callBack, setCallBack] =
    useState<(params: { id: string; path: string }[]) => void | undefined>();
  const closeModal = useCallback(() => {
    setShowModal(false);
    setCallBack(undefined);
  }, []);
  useEffect(() => {
    showModalEmitter.on('show-modal', (cCallback) => {
      setShowModal(true);
      setCallBack(() => cCallback);
    });
    return () => {
      showModalEmitter.removeAllListeners('show-modal');
    };
  }, []);
  if (!showModal) return null;
  return (
    <div className="text-textColor">
      <MediaBox setMedia={callBack!} closeModal={closeModal} />
    </div>
  );
};
export const showMediaBox = (
  callback: (params: { id: string; path: string }) => void
) => {
  showModalEmitter.emit('show-modal', callback);
};
