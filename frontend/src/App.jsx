import { HashRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import Layout from "@/components/app/Layout";
import Overview from "@/pages/Overview";
import NewBuild from "@/pages/NewBuild";
import History from "@/pages/History";
import BuildDetail from "@/pages/BuildDetail";
import EvalLab from "@/pages/EvalLab";
import Config from "@/pages/Config";
import Trace from "@/pages/Trace";
import Playground from "@/pages/Playground";
import Tools from "@/pages/Tools";
import Guide from "@/pages/Guide";
import { RunsProvider } from "@/lib/runs";

const OldRun = () => { const { name } = useParams(); return <Navigate to={`/history/${name}`} replace />; };

export default function App() {
  return (
    <HashRouter>
      <TooltipProvider>
        <RunsProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Overview />} />
              <Route path="new" element={<NewBuild />} />
              <Route path="history" element={<History />} />
              <Route path="history/:name" element={<BuildDetail />} />
              <Route path="history/:name/:tab" element={<BuildDetail />} />
              <Route path="eval/:name?" element={<EvalLab />} />
              <Route path="config/:name?/:tab?" element={<Config />} />
              <Route path="trace/:name?" element={<Trace />} />
              <Route path="playground/:name?" element={<Playground />} />
              <Route path="tools" element={<Tools />} />
              <Route path="guide" element={<Guide />} />
              <Route path="review" element={<Navigate to="/guide" replace />} />
              <Route path="run/:name/*" element={<OldRun />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </RunsProvider>
        <Toaster theme="dark" position="bottom-right" toastOptions={{ className: "!bg-raised !border-strong !text-fg !text-sm" }} />
      </TooltipProvider>
    </HashRouter>
  );
}
