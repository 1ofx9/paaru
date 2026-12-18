import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { AlertCircle } from 'lucide-react';
import { FloatingNav } from './components/FloatingNav';
import { TimelineCanvas } from './components/TimelineCanvas';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTimeline } from './hooks/useTimeline';
import { useAniListUser } from './hooks/useAniListUser';
import {
  getSavedViewMode,
  getViewModeKey,
  readInitialFilters,
  readInitialSuiteMode,
  useUrlSync,
} from './hooks/useUrlSync';
import type { GraphFilterOptions, ViewMode } from './types/anime';
import type { SuiteMode } from './types/media';

const DetailSheet = lazy(() =>
  import('./components/DetailSheet').then((m) => ({ default: m.DetailSheet }))
);
const LegendModal = lazy(() =>
  import('./components/LegendModal').then((m) => ({ default: m.LegendModal }))
);
const GradientASCII = lazy(() => import('./components/GradientASCII'));

function AppContent() {
  const [filters, setFilters] = useState<GraphFilterOptions>(readInitialFilters);
  const [suiteMode, setSuiteMode] = useState<SuiteMode>(readInitialSuiteMode);
  const [viewMode, setViewMode] = useState<ViewMode>(() => getSavedViewMode(suiteMode, true));
  const [isLegendOpen, setIsLegendOpen] = useState(false);

  const {
    userName,
    user,
    userEntries,
    isLoadingUser,
    userError,
    setUserName,
    refreshUser,
    logout,
    clearUserError,
  } = useAniListUser();

  const {
    rootMediaId,
    isLoading,
    progress,
    error,
    nodes,
    edges,
    timelineStats,
    selectedNodeId,
    selectedMedia,
    loadTimeline,
    clearTimeline,
    setSelectedNodeId,
  } = useTimeline(userEntries, filters, viewMode, suiteMode);

  const [targetFocusNodeId, setTargetFocusNodeId] = useState<string | null>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    };
  }, []);

  const handleFocusNode = useCallback(
    (nodeId: string) => {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      setSelectedNodeId(nodeId);
      setTargetFocusNodeId(nodeId);
      focusTimerRef.current = setTimeout(() => {
        setTargetFocusNodeId(null);
        focusTimerRef.current = null;
      }, 600);
    },
    [setSelectedNodeId]
  );

  // Global keyboard shortcuts: `?` toggles Legend, `Esc` returns to search when no modal/input is active
  useEffect(() => {
    function handleGlobalKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        Boolean(target?.isContentEditable);

      if (e.key === '?' && !isEditing) {
        e.preventDefault();
        setIsLegendOpen((prev) => !prev);
      } else if (e.key === 'Escape' && !isEditing && !isLegendOpen && !selectedNodeId && rootMediaId) {
        clearTimeline();
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isLegendOpen, selectedNodeId, rootMediaId, clearTimeline]);

  useUrlSync(rootMediaId, filters, viewMode, suiteMode);

  const [shouldMountBackdrop, setShouldMountBackdrop] = useState<boolean>(() => !rootMediaId);
  useEffect(() => {
    if (!rootMediaId) {
      setShouldMountBackdrop(true);
    }
  }, [rootMediaId]);

  const selectedNodeIndex = selectedNodeId ? nodes.findIndex((n) => n.id === selectedNodeId) : -1;
  const prevNodeId = selectedNodeIndex > 0 ? nodes[selectedNodeIndex - 1].id : null;
  const nextNodeId =
    selectedNodeIndex >= 0 && selectedNodeIndex < nodes.length - 1
      ? nodes[selectedNodeIndex + 1].id
      : null;

  return (
    <div className="relative w-dvw h-dvh overflow-hidden bg-[#09090b] text-zinc-100 select-none">
      <div
        className={`fixed inset-0 pointer-events-none overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          rootMediaId
            ? 'opacity-0 -translate-y-16 pointer-events-none'
            : 'opacity-100 translate-y-0'
        }`}
        style={{ zIndex: 0 }}
      >
        {shouldMountBackdrop && (
          <Suspense fallback={null}>
            <GradientASCII
              colors={['#09090b', '#18181b', '#3f3f46', '#71717a', '#a1a1aa', '#e4e4e7', '#ffffff']}
              speed={0.35}
              glyphOpacity={0.85}
              gradientOpacity={0.9}
              glow={0.22}
              cellSize={18}
              depthOfField={0.15}
              shape="horizon"
              intro={true}
              paused={Boolean(rootMediaId)}
              mouseInteraction={!rootMediaId}
              scrambleRadius={0.12}
              clickEffect="wave"
            />
          </Suspense>
        )}
      </div>

      <FloatingNav
        user={user}
        userName={userName}
        isLoadingUser={isLoadingUser}
        userError={userError}
        onClearUserError={clearUserError}
        onSyncUser={setUserName}
        onRefreshUser={refreshUser}
        onLogoutUser={logout}
        filters={filters}
        onUpdateFilters={(newFilters) => setFilters((prev) => ({ ...prev, ...newFilters }))}
        onOpenLegend={() => setIsLegendOpen(true)}
        hasActiveAnime={Boolean(rootMediaId)}
        onSelectTimeline={(id, mode) => {
          const targetMode = mode || suiteMode;
          if (targetMode !== suiteMode) {
            setSuiteMode(targetMode);
            setViewMode(getSavedViewMode(targetMode, false));
          }
          loadTimeline(id, targetMode);
        }}
        onClearTimeline={clearTimeline}
        nodes={nodes}
        userEntries={userEntries}
        onFocusNode={handleFocusNode}
        suiteMode={suiteMode}
        onSelectSuiteMode={(newMode) => {
          if (newMode !== suiteMode) {
            clearTimeline();
            setSuiteMode(newMode);
            setViewMode(getSavedViewMode(newMode, false));
          }
        }}
        timelineStats={timelineStats}
        isLoading={isLoading}
        progress={progress}
      />

      {error && (
        <div
          role="alert"
          className="fixed top-28 sm:top-32 inset-x-0 mx-auto w-fit max-w-md z-30 px-4 py-2.5 rounded-xl bg-zinc-950 border border-red-900/40 text-red-300 text-xs shadow-xl flex items-center gap-2.5 animate-in fade-in slide-in-from-top-2 duration-150"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span className="truncate">{error}</span>
          {rootMediaId && (
            <button
              type="button"
              onClick={() => loadTimeline(rootMediaId)}
              className="ml-2 px-2 py-1 rounded bg-red-900/40 text-red-300 font-medium text-[10px] hover:bg-red-800/40 transition-colors cursor-pointer shrink-0"
            >
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={clearTimeline}
            className="px-2 py-1 rounded bg-zinc-900 text-zinc-300 text-[10px] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <ReactFlowProvider>
        <TimelineCanvas
          nodes={nodes}
          edges={edges}
          viewMode={viewMode}
          orderMode={filters.orderMode}
          rootMediaId={rootMediaId}
          onToggleViewMode={() =>
            setViewMode((v) => {
              const next = v === 'compact' ? 'detailed' : 'compact';
              try {
                localStorage.setItem(getViewModeKey(suiteMode), next);
              } catch {
                // Ignore storage errors
              }
              return next;
            })
          }
          isLoading={isLoading}
          selectedNodeId={selectedNodeId}
          targetFocusNodeId={targetFocusNodeId}
          onSelectNode={setSelectedNodeId}
          onResetToEmpty={clearTimeline}
          hasActiveAnime={Boolean(rootMediaId)}
          suiteMode={suiteMode}
          hasOpenDialog={Boolean(selectedNodeId) || isLegendOpen}
        />
      </ReactFlowProvider>

      <Suspense fallback={null}>
        <DetailSheet
          media={selectedMedia}
          onClose={() => setSelectedNodeId(null)}
          suiteMode={suiteMode}
          positionLabel={selectedNodeIndex >= 0 ? `${selectedNodeIndex + 1} / ${nodes.length}` : undefined}
          onPrev={prevNodeId ? () => handleFocusNode(prevNodeId) : undefined}
          onNext={nextNodeId ? () => handleFocusNode(nextNodeId) : undefined}
        />
        <LegendModal
          isOpen={isLegendOpen}
          onClose={() => setIsLegendOpen(false)}
          suiteMode={suiteMode}
        />
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
