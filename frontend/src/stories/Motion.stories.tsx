import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";

import { Button } from "../components/Button";
import { BOOT_KEY, BootSequence } from "../motion/BootSequence";
import { CornerBrackets } from "../motion/CornerBrackets";
import { CountUp } from "../motion/CountUp";
import { DecryptText } from "../motion/DecryptText";
import { ScanSkeleton } from "../motion/ScanSkeleton";

const meta: Meta = { title: "Nova/Motion" };
export default meta;

function Replay({ children }: { children: ReactNode }) {
  const [run, setRun] = useState(0);
  return (
    <div className="space-y-3">
      <Button
        onClick={() => {
          localStorage.removeItem(BOOT_KEY);
          setRun((n) => n + 1);
        }}
      >
        Phát lại
      </Button>
      <div key={run}>{children}</div>
    </div>
  );
}

export const DemSo: StoryObj = {
  render: () => (
    <Replay>
      <p className="text-2xl">
        <CountUp value={128} /> BPM
      </p>
    </Replay>
  ),
};

export const GiaiMa: StoryObj = {
  render: () => (
    <Replay>
      <p className="text-2xl">
        <DecryptText text="HOOK MỚI" />
      </p>
    </Replay>
  ),
};

export const Khung: StoryObj = {
  render: () => (
    <CornerBrackets active>
      <div className="w-64 p-6">Đang chọn</div>
    </CornerBrackets>
  ),
};

export const DangTai: StoryObj = { render: () => <ScanSkeleton /> };

export const KhoiDong: StoryObj = {
  render: () => (
    <Replay>
      <BootSequence />
    </Replay>
  ),
};
