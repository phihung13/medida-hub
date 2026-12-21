'use client';

import { FC, useState } from 'react';
import { joinMembers, membersOf } from '@gitroom/helpers/utils/members';
import { btnCls, inputCls } from './ui';

// Chọn nhiều người cho 1 dự án / video: bấm tên có sẵn, hoặc gõ tên mới rồi Enter.
export const PeoplePicker: FC<{
  id: string;
  value: string;
  options: string[];
  exclude?: string; // người phụ trách chính, không cần gợi ý lại
  onChange: (v: string) => void;
}> = ({ id, value, options, exclude, onChange }) => {
  const [text, setText] = useState('');
  const chosen = membersOf(value);
  const add = (name: string) => {
    if (name.trim()) onChange(joinMembers([...chosen, name]));
    setText('');
  };
  const rest = options.filter((p) => p !== exclude && !chosen.includes(p) && p.toLowerCase().includes(text.trim().toLowerCase()));
  return (
    <div className="flex flex-col gap-[6px]">
      {!!chosen.length && (
        <div className="flex flex-wrap gap-[6px]">
          {chosen.map((p) => (
            <span key={p} className="inline-flex items-center gap-[4px] rounded-full bg-btnPrimary/15 text-btnPrimary px-[10px] py-[3px] text-[12.5px] font-[600]">
              {p}
              <button type="button" aria-label={`Bỏ ${p}`} onClick={() => onChange(joinMembers(chosen.filter((x) => x !== p)))}>
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-[6px]">
        <input
          id={id}
          className={inputCls}
          value={text}
          onChange={(e) => (e.target.value.includes(',') ? add(e.target.value.replace(/,/g, '')) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(text);
            }
          }}
          onBlur={() => add(text)}
          placeholder="Gõ tên rồi Enter"
        />
        <button type="button" className={btnCls()} onClick={() => add(text)}>
          Thêm
        </button>
      </div>
      {!!rest.length && (
        <div className="flex flex-wrap gap-[4px]">
          {rest.slice(0, 12).map((p) => (
            <button
              key={p}
              type="button"
              className="rounded-full border border-newBgLineColor px-[9px] py-[2px] text-[12px] text-textItemBlur hover:text-btnPrimary"
              // giữ con trỏ trong ô nhập, tránh onBlur thêm chữ đang gõ dở
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(p)}
            >
              + {p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
