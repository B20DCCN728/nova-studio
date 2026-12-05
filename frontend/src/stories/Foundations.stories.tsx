import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../components/Button";
import { GenreChip } from "../components/GenreChip";
import { Panel } from "../components/Panel";
import { GENRES } from "../genre/genres";

const meta: Meta = { title: "Nova/Nền tảng" };
export default meta;

export const NutBam: StoryObj = {
  render: () => (
    <div className="flex gap-3">
      <Button variant="primary">Chính</Button>
      <Button>Viền</Button>
      <Button variant="ghost">Mờ</Button>
      <Button disabled>Vô hiệu</Button>
    </div>
  ),
};

export const Panels: StoryObj = {
  render: () => (
    <div className="grid max-w-xl gap-4">
      <Panel title="Panel vát góc">Nội dung panel.</Panel>
      <Panel title="Panel kính mờ" glass>
        Nổi trên visualizer.
      </Panel>
      <Panel title="Panel phát sáng" glow>
        Nhấn mạnh khu vực đang thu âm.
      </Panel>
    </div>
  ),
};

export const DongNhac: StoryObj = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {GENRES.map((genre, index) => (
        <GenreChip key={genre} genre={genre} active={index === 0} />
      ))}
    </div>
  ),
};

export const HieuUngSang: StoryObj = {
  render: () => (
    <div className="flex flex-wrap items-center gap-6">
      <span className="nova-glow-text text-3xl font-semibold">Nova</span>
      <span className="nova-gradient-text text-3xl font-semibold">Gradient</span>
      <div className="nova-beam bg-surface-1 px-6 py-4">Viền beam</div>
      <div className="nova-pulse rounded-[10px] bg-surface-1 px-6 py-4">Pulse theo phách</div>
    </div>
  ),
};
