import { useEffect, useRef, useState } from "react";

import { useReducedMotion } from "./useReducedMotion";

const DURATION = 400;

interface CountUpProps {
  value: number;
  format?: (value: number) => string;
}

export function CountUp({ value, format = (v) => v.toLocaleString("vi-VN") }: CountUpProps) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const previous = useRef(0);

  useEffect(() => {
    if (reduced) {
      previous.current = value;
      return;
    }
    const from = previous.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, Math.max(0, (now - start) / DURATION));
      const eased = 1 - (1 - progress) ** 3;
      previous.current = Math.round(from + (value - from) * eased);
      setShown(previous.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);

  // key buộc phát lại hiệu ứng flash khi giá trị đổi.
  return (
    <span key={value} className="nova-data nova-flash">
      {format(reduced ? value : shown)}
    </span>
  );
}
