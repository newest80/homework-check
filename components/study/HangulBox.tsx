"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 보이지 않는 입력창 위에 네모 칸을 겹쳐 그린다.
 * 한글 조합 중에는 키 입력을 건드리지 않고(글자 깨짐 방지), 커서는 항상 끝에 둔다.
 * 입력을 비우려면 resetKey를 바꾼다.
 */
export default function HangulBox({
  length,
  disabled,
  resetKey,
  onChange,
  onEnter,
  label,
}: {
  length: number;
  disabled?: boolean;
  resetKey: string | number;
  onChange: (value: string) => void;
  onEnter?: () => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const [text, setText] = useState("");

  const toEnd = () => {
    const el = ref.current;
    if (!el || document.activeElement !== el) return;
    const n = el.value.length;
    try {
      el.setSelectionRange(n, n);
    } catch {
      // ignore
    }
  };

  const sync = () => {
    const el = ref.current;
    if (!el) return;
    const v = Array.from(el.value).slice(0, length).join("");
    if (!composing.current && v !== el.value) el.value = v;
    setText(v);
    onChange(v);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.value = "";
    composing.current = false;
    setText("");
    onChange("");
    if (!disabled) el.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  useEffect(() => {
    if (!disabled) ref.current?.focus();
  }, [disabled]);

  const chars = Array.from(text);
  const cursor = Math.max(0, Math.min(chars.length - 1, length - 1));

  return (
    <div className="bxw" onClick={() => ref.current?.focus()}>
      {Array.from({ length }, (_, i) => (
        <span key={i} className={`b${!disabled && i === cursor ? " on" : ""}`} aria-hidden="true">
          {chars[i] ?? ""}
        </span>
      ))}
      <input
        ref={ref}
        type="text"
        maxLength={length}
        disabled={disabled}
        aria-label={label}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="done"
        onInput={() => {
          sync();
          if (!composing.current) setTimeout(toEnd, 0);
        }}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
          setTimeout(() => {
            sync();
            toEnd();
          }, 0);
        }}
        onClick={() => !composing.current && setTimeout(toEnd, 0)}
        onFocus={() => !composing.current && setTimeout(toEnd, 0)}
        onKeyUp={() => !composing.current && toEnd()}
        onKeyDown={(e) => {
          const native = e.nativeEvent;
          if (disabled) return;
          // 조합 중 Enter도 현재 입력값으로 진행한다(입력값은 부모가 ref로 읽는다)
          if (e.key === "Enter") {
            e.preventDefault();
            sync();
            onEnter?.();
            return;
          }
          if (composing.current || native.isComposing || native.keyCode === 229) return;
          if (e.key === "Backspace") {
            e.preventDefault();
            const el = ref.current!;
            el.value = Array.from(el.value).slice(0, -1).join("");
            sync();
            toEnd();
          } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
            e.preventDefault();
          }
        }}
      />
    </div>
  );
}
