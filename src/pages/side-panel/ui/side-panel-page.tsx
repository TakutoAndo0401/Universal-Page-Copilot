import {
	Check,
	Copy,
	MoonStar,
	PanelLeftOpen,
	Sparkles,
	SunMedium,
	X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useCopilotStore } from "../../../features/run-copilot-analysis/model/use-copilot-store";
import type { PageSnapshot } from "../../../shared/types/copilot";
import { Button } from "../../../shared/ui/button";
import { ScrollArea } from "../../../shared/ui/scroll-area";
import { AnalysisResult } from "../../../widgets/analysis-result/ui/analysis-result";
import { AvailabilityBanner } from "../../../widgets/availability-banner/ui/availability-banner";
import { PageSnapshotSummary } from "../../../widgets/page-snapshot-summary/ui/page-snapshot-summary";

async function loadSnapshot() {
	const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
	if (!tab?.id) {
		return null;
	}

	return chrome.runtime.sendMessage({
		type: "GET_PAGE_SNAPSHOT",
		payload: {
			tabId: tab.id,
		},
	});
}

export function SidePanelPage({
	skipInitialization = false,
	initialSnapshot = null,
	autoAnalyze = false,
	showAutoOpenToggle = true,
	onClose,
}: {
	skipInitialization?: boolean;
	initialSnapshot?: PageSnapshot | null;
	autoAnalyze?: boolean;
	showAutoOpenToggle?: boolean;
	onClose?: (() => void) | undefined;
}) {
	const hasAutoAnalyzedRef = useRef(false);
	const isOverlayMode = typeof onClose === "function";
	const [copyStatus, setCopyStatus] = useState<
		"idle" | "copying" | "copied" | "failed"
	>("idle");
	const {
		availability,
		autoOpen,
		result,
		progress,
		snapshot,
		theme,
		error,
		analyze,
		loadMore,
		copyMarkdown,
		initialize,
		setAutoOpen,
		setSnapshot,
		toggleTheme,
	} = useCopilotStore();
	const isAnalysisRunning = [
		"checking",
		"downloading-model",
		"creating-session",
		"analyzing",
	].includes(progress.phase);

	useEffect(() => {
		if (isAnalysisRunning) {
			setCopyStatus("idle");
		}
	}, [isAnalysisRunning]);

	useEffect(() => {
		if (skipInitialization) {
			return;
		}

		hasAutoAnalyzedRef.current = false;
		initialize().catch(console.error);
		if (initialSnapshot) {
			setSnapshot(initialSnapshot);
			return;
		}

		loadSnapshot().then((nextSnapshot) => {
			if (nextSnapshot) {
				setSnapshot(nextSnapshot);
			}
		});
	}, [initialize, initialSnapshot, setSnapshot, skipInitialization]);

	useEffect(() => {
		if (!autoAnalyze || !snapshot || hasAutoAnalyzedRef.current) {
			return;
		}

		hasAutoAnalyzedRef.current = true;
		analyze().catch(console.error);
	}, [analyze, autoAnalyze, snapshot]);

	async function handleCopyMarkdown() {
		setCopyStatus("copying");
		try {
			const copiedMarkdown = await copyMarkdown();
			setCopyStatus(copiedMarkdown ? "copied" : "failed");
		} catch {
			setCopyStatus("failed");
		}
	}

	return (
		<div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(97,180,255,0.18),_transparent_30%),linear-gradient(180deg,_transparent,_rgba(133,180,70,0.08))]">
			<ScrollArea className="h-screen px-4 py-5">
				<div className="mx-auto flex max-w-3xl flex-col gap-4">
					<header className="flex items-start justify-between gap-3">
						<div>
							<p className="m-0 text-xs uppercase tracking-[0.24em] text-[var(--muted-foreground)]">
								Universal Page Copilot
							</p>
							<h1 className="mt-2 mb-1 text-2xl font-semibold">
								Local AI reading copilot
							</h1>
						</div>
						<div className="flex gap-2">
							<Button
								className="bg-[var(--accent)] text-[var(--accent-foreground)]"
								onClick={() => void toggleTheme()}
							>
								{theme === "light" ? (
									<MoonStar className="h-4 w-4" />
								) : (
									<SunMedium className="h-4 w-4" />
								)}
							</Button>
							{showAutoOpenToggle && !isOverlayMode ? (
								<Button
									className="bg-[var(--accent)] text-[var(--accent-foreground)]"
									onClick={() => void setAutoOpen(!autoOpen)}
								>
									<PanelLeftOpen className="mr-2 h-4 w-4" />
									Auto-open {autoOpen ? "on" : "off"}
								</Button>
							) : null}
							{onClose ? (
								<Button
									aria-label="Close Copilot"
									className="bg-[var(--accent)] text-[var(--accent-foreground)]"
									onClick={() => onClose()}
								>
									<X className="h-4 w-4" />
								</Button>
							) : null}
						</div>
					</header>

					<AvailabilityBanner availability={availability} />
					<PageSnapshotSummary snapshot={snapshot} />

					<section className="grid gap-2 sm:grid-cols-[auto_auto] sm:justify-start">
						<Button
							onClick={() => void analyze()}
							disabled={!snapshot || isAnalysisRunning}
						>
							<Sparkles
								className={
									isAnalysisRunning
										? "mr-2 h-4 w-4 animate-spin"
										: "mr-2 h-4 w-4"
								}
							/>
							{isAnalysisRunning ? "Analyzing" : "Analyze"}
						</Button>
						<Button
							className="bg-[var(--accent)] text-[var(--accent-foreground)]"
							onClick={() => void handleCopyMarkdown()}
							disabled={
								!result || isAnalysisRunning || copyStatus === "copying"
							}
							aria-live="polite"
						>
							{copyStatus === "copied" ? (
								<Check className="mr-2 h-4 w-4" />
							) : copyStatus === "failed" ? (
								<X className="mr-2 h-4 w-4" />
							) : (
								<Copy className="mr-2 h-4 w-4" />
							)}
							{copyStatus === "copying"
								? "Copying"
								: copyStatus === "copied"
									? "Copied"
									: copyStatus === "failed"
										? "Copy failed"
										: "Copy Markdown"}
						</Button>
					</section>

					{error ? (
						<div className="rounded-2xl border border-[var(--danger)] bg-[color-mix(in_oklab,var(--danger)_10%,transparent)] px-4 py-3 text-sm">
							<strong>{error.code}</strong>: {error.message}
							{error.details?.length ? (
								<div className="mt-2 space-y-1 text-xs text-[var(--muted-foreground)]">
									{error.details.map((detail) => (
										<p key={detail} className="m-0">
											{detail}
										</p>
									))}
								</div>
							) : null}
						</div>
					) : null}

					<AnalysisResult
						result={result}
						progress={progress}
						onLoadMore={() => void loadMore()}
						isLoadingMore={progress.phase === "analyzing"}
					/>
				</div>
			</ScrollArea>
		</div>
	);
}
