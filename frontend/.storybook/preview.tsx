import type { Preview } from "@storybook/react-vite";
import { useEffect } from "react";

import "../src/i18n";
import "../src/styles/app.css";
import { THEMES } from "../src/theme/ThemeContext";

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Theme Nova",
      toolbar: { title: "Theme", items: [...THEMES], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: "dark" },
  decorators: [
    (Story, context) => {
      const theme = context.globals.theme as string;
      useEffect(() => {
        document.documentElement.dataset.theme = theme;
      }, [theme]);
      return (
        <div className="p-4">
          <Story />
        </div>
      );
    },
  ],
  parameters: { a11y: { test: "error" } },
};

export default preview;
