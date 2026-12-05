import { Route, Routes } from "react-router-dom";

import { Layout } from "./layout/Layout";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { Studio } from "./pages/Studio";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="studio" element={<Studio />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
