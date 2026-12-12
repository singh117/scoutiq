import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ToastProvider } from "./components/Toast";
import { AppLayout } from "./layouts/AppLayout";
import { ComparePage } from "./pages/ComparePage";
import { DashboardPage } from "./pages/DashboardPage";
import { LibraryPage } from "./pages/LibraryPage";
import { NewResearchPage } from "./pages/NewResearchPage";
import { ResearchSessionPage } from "./pages/ResearchSessionPage";
import { SavedReportsPage } from "./pages/SavedReportsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AppLayout>
            <ErrorBoundary>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/new" element={<NewResearchPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/saved" element={<SavedReportsPage />} />
                <Route path="/research/:id" element={<ResearchSessionPage />} />
                <Route path="/compare" element={<ComparePage />} />
              </Routes>
            </ErrorBoundary>
          </AppLayout>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
