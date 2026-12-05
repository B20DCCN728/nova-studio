import { useEffect, useState } from "react";

import { useReducedMotion } from "./useReducedMotion";

const DURATION = 300;
const STEP = 30;
const GLYPHS = "ABCDEF0123456789#%&@$";

const scramble = (text: string, revealed: number) =>
  [...text]
    .map((char, index) =>
      index < revealed || char === " "
        ? char
        : GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
    )
    .join("");

/** Hiệu ứng "giải mã". Trình đọc màn hình luôn nhận được giá trị thật. */
export function DecryptText({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState<string | null>(() => scramble(text, 0));

  useEffect(() => {
    if (reduced) return;
    let elapsed = 0;
    const timer = setInterval(() => {
      elapsed += STEP;
      if (elapsed >= DURATION) {
        clearInterval(timer);
        setFrame(null);
      } else {
        setFrame(scramble(text, Math.floor((elapsed / DURATION) * text.length)));
      }
    }, STEP);
    return () => clearInterval(timer);
  }, [text, reduced]);

  const visible = reduced ? text : (frame ?? text);
  return (
    <span className="nova-data">
      <span aria-hidden="true">{visible}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
