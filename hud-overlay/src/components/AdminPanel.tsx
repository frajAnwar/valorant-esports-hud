import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  TEAM_CREST_PRESETS,
  VALORANT_MAPS,
  type AdminOverridePayload,
  type BroadcastScene,
  type MapResultEntry,
  type RoundPhase,
  type SeriesFormat,
  type TeamKey,
  type TeamState,
} from '@val-hud/shared';
import {
  Activity,
  ArrowLeftRight,
  Award,
  BarChart3,
  BookOpen,
  Camera,
  CheckCircle2,
  Copy,
  Crosshair,
  ExternalLink,
  Eye,
  LayoutGrid,
  Monitor,
  PauseOctagon,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Sliders,
  Square,
  Timer,
  Trash2,
  Trophy,
  Tv,
  Users,
} from 'lucide-react';
import { useMatchState } from '../hooks/useMatchState';

interface AdminPanelProps {
  initialRoomId: string;
}

type StudioTab = 'studio' | 'match' | 'telemetry' | 'calibrator' | 'guide';

interface StudioStatus {
  serverPort: number;
  hudBuilt: boolean;
  activeSource: 'idle' | 'simulator' | 'vision_obs' | 'vision_desktop';
  calibratorRunning: boolean;
  calibratorUrl: string;
  visionConfig: {
    mode: 'obs' | 'desktop';
    obsUrl: string;
    obsSource: string;
    fps: number;
    roomId: string;
  };
  logs: string[];
}

interface TeamDraft {
  name: string;
  tricode: string;
  logoUrl: string;
  crestPreset: string;
  coach: string;
  color: string;
  roundsWon: number;
  seriesScore: number;
  timeoutsRemaining: number;
}

function teamToDraft(team: TeamState): TeamDraft {
  return {
    name: team.name,
    tricode: team.tricode,
    logoUrl: team.logoUrl ?? '',
    crestPreset: team.crestPreset ?? '',
    coach: team.coach ?? '',
    color: team.color,
    roundsWon: team.roundsWon,
    seriesScore: team.seriesScore,
    timeoutsRemaining: team.timeoutsRemaining,
  };
}

export function AdminPanel({ initialRoomId }: AdminPanelProps) {
  const [roomId, setRoomId] = useState(initialRoomId);
  const [activeTab, setActiveTab] = useState<StudioTab>('studio');
  const { matchState, status, httpBaseUrl, sendAdminOverride } = useMatchState({
    roomId,
    clientType: 'admin',
  });

  const [studioStatus, setStudioStatus] = useState<StudioStatus | null>(null);
  const [simSpeed, setSimSpeed] = useState(1.5);
  const [visionMode, setVisionMode] = useState<'obs' | 'desktop'>('obs');
  const [obsUrl, setObsUrl] = useState('ws://127.0.0.1:4455');
  const [obsSource, setObsSource] = useState('VALORANT');
  const [obsPassword, setObsPassword] = useState('');
  const [visionFps, setVisionFps] = useState(6);

  const [teamADraft, setTeamADraft] = useState<TeamDraft | null>(null);
  const [teamBDraft, setTeamBDraft] = useState<TeamDraft | null>(null);
  const [mapDraft, setMapDraft] = useState('Ascent');
  const [formatDraft, setFormatDraft] = useState<SeriesFormat>('BO3');
  const [roundDraft, setRoundDraft] = useState(1);
  const [phaseDraft, setPhaseDraft] = useState<RoundPhase>('waiting');

  const [tournamentDraft, setTournamentDraft] = useState('VALORANT CHAMPIONS TOUR');
  const [eventStageDraft, setEventStageDraft] = useState('PLAYOFFS // UPPER BRACKET');
  const [leftSponsorDraft, setLeftSponsorDraft] = useState('YOUR SPONSOR');
  const [rightSponsorDraft, setRightSponsorDraft] = useState('YOUR SPONSOR');
  const [mvpPlayerDraft, setMvpPlayerDraft] = useState('');
  const [mvpHeadlineDraft, setMvpHeadlineDraft] = useState('IS THE MVP');
  const [mapResultsDraft, setMapResultsDraft] = useState<MapResultEntry[]>([]);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.body.classList.add('admin-mode');
    document.title = `VALORANT Broadcast Studio (${roomId})`;
    return () => {
      document.body.classList.remove('admin-mode');
    };
  }, [roomId]);

  const fetchStudioStatus = useCallback(async () => {
    try {
      const res = await fetch(`${httpBaseUrl}/api/studio/status`);
      if (res.ok) {
        setStudioStatus((await res.json()) as StudioStatus);
      }
    } catch {
      // Server may be starting
    }
  }, [httpBaseUrl]);

  useEffect(() => {
    void fetchStudioStatus();
    const id = window.setInterval(() => void fetchStudioStatus(), 2000);
    return () => window.clearInterval(id);
  }, [fetchStudioStatus]);

  useEffect(() => {
    if (!matchState) return;
    setTeamADraft((prev) => prev ?? teamToDraft(matchState.teams.teamA));
    setTeamBDraft((prev) => prev ?? teamToDraft(matchState.teams.teamB));
    setMapDraft(matchState.map);
    setFormatDraft(matchState.seriesFormat);
    setRoundDraft(matchState.roundNumber);
    setPhaseDraft(matchState.roundPhase);
    setTournamentDraft(matchState.broadcast.tournamentName);
    setEventStageDraft(matchState.broadcast.eventStage);
    setLeftSponsorDraft(matchState.broadcast.sponsors.left.label);
    setRightSponsorDraft(matchState.broadcast.sponsors.right.label);
    if (matchState.broadcast.mapResults.length > 0 && mapResultsDraft.length === 0) {
      setMapResultsDraft(matchState.broadcast.mapResults);
    }
  }, [matchState?.roomId, Boolean(matchState)]);

  const runOverride = async (payload: AdminOverridePayload, msg: string) => {
    setSaving(true);
    try {
      const updated = await sendAdminOverride(payload);
      if (updated) {
        setTeamADraft(teamToDraft(updated.teams.teamA));
        setTeamBDraft(teamToDraft(updated.teams.teamB));
        setMapDraft(updated.map);
        setFormatDraft(updated.seriesFormat);
        setRoundDraft(updated.roundNumber);
        setPhaseDraft(updated.roundPhase);
        setTournamentDraft(updated.broadcast.tournamentName);
        setEventStageDraft(updated.broadcast.eventStage);
        setMapResultsDraft(updated.broadcast.mapResults);
      }
      setFeedback(msg);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Override failed');
    } finally {
      setSaving(false);
    }
  };

  const callStudioPost = async (endpoint: string, body: unknown, msg: string) => {
    setSaving(true);
    try {
      const res = await fetch(`${httpBaseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setStudioStatus((await res.json()) as StudioStatus);
      setFeedback(msg);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Studio action failed');
    } finally {
      setSaving(false);
    }
  };

  const obsBaseOrigin =
    window.location.port === '5173' && studioStatus?.hudBuilt
      ? httpBaseUrl
      : window.location.origin;

  const obsHudUrl = `${obsBaseOrigin}/?room=${encodeURIComponent(roomId)}`;
  const obsUltUrl = `${obsBaseOrigin}/ult-history?room=${encodeURIComponent(roomId)}`;
  const obsSummaryUrl = `${obsBaseOrigin}/summary?room=${encodeURIComponent(roomId)}`;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(`Copied ${label}: ${text}`);
    } catch {
      setFeedback(`${label}: ${text}`);
    }
  };

  const handleMatchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runOverride(
      {
        map: mapDraft,
        seriesFormat: formatDraft,
        roundNumber: roundDraft,
        roundPhase: phaseDraft,
      },
      'Match metadata updated'
    );
  };

  const handleTeamSubmit = async (key: TeamKey, e: FormEvent) => {
    e.preventDefault();
    const draft = key === 'teamA' ? teamADraft : teamBDraft;
    if (!draft) return;
    await runOverride(
      {
        [key]: {
          name: draft.name,
          tricode: draft.tricode,
          logoUrl: draft.logoUrl.trim() ? draft.logoUrl.trim() : null,
          crestPreset: draft.crestPreset || null,
          coach: draft.coach.trim() || undefined,
          color: draft.color,
          roundsWon: draft.roundsWon,
          seriesScore: draft.seriesScore,
          timeoutsRemaining: draft.timeoutsRemaining,
        },
      },
      `${draft.name} updated`
    );
  };

  const handleBroadcastMetaSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const currentSponsors = matchState?.broadcast.sponsors;
    await runOverride(
      {
        broadcast: {
          tournamentName: tournamentDraft,
          eventStage: eventStageDraft,
          sponsors: {
            left: {
              label: leftSponsorDraft,
              logoUrl: currentSponsors?.left.logoUrl ?? null,
              enabled: true,
            },
            right: {
              label: rightSponsorDraft,
              logoUrl: currentSponsors?.right.logoUrl ?? null,
              enabled: true,
            },
            bottom: currentSponsors?.bottom ?? [],
          },
        },
      },
      'Tournament, stage & sponsor branding updated'
    );
  };

  const handleMapResultsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runOverride({ mapResults: mapResultsDraft }, 'Series map results updated');
  };

  const renderTeamForm = (key: TeamKey, draft: TeamDraft | null) => {
    const liveTeam = matchState?.teams[key];
    if (!draft || !liveTeam) return null;
    const setDraft = key === 'teamA' ? setTeamADraft : setTeamBDraft;
    const headingId = `team-heading-${key}`;

    return (
      <form
        onSubmit={(e) => void handleTeamSubmit(key, e)}
        aria-labelledby={headingId}
        className="rounded-xl border border-slate-800 bg-slate-900/75 p-5"
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <span
              className="h-4 w-4 rounded-sm"
              style={{ backgroundColor: liveTeam.color }}
              aria-hidden="true"
            />
            <h2
              id={headingId}
              className="font-display text-xl font-bold tracking-wide text-white uppercase"
            >
              {key === 'teamA' ? 'Team A (Left Wing)' : 'Team B (Right Wing)'}
            </h2>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold uppercase text-slate-300">
              {liveTeam.side}
            </span>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void runOverride(
                { triggerTimeout: liveTeam.isTimeoutActive ? null : key },
                liveTeam.isTimeoutActive
                  ? 'Cleared active timeout'
                  : `Triggered timeout for ${liveTeam.name}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold tracking-wider text-amber-300 uppercase hover:bg-amber-500/25"
          >
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            {liveTeam.isTimeoutActive ? 'End Timeout' : 'Call Timeout'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${key}-name`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Team Name
            </label>
            <input
              id={`${key}-name`}
              type="text"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              required
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${key}-tricode`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Tricode
              </label>
              <input
                id={`${key}-tricode`}
                type="text"
                maxLength={5}
                value={draft.tricode}
                onChange={(e) => setDraft({ ...draft, tricode: e.target.value.toUpperCase() })}
                required
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold uppercase text-white"
              />
            </div>

            <div>
              <label htmlFor={`${key}-color`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Color
              </label>
              <input
                id={`${key}-color`}
                type="color"
                value={draft.color}
                onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                className="h-[38px] w-full cursor-pointer rounded-md border border-slate-700 bg-slate-950 p-1"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${key}-crest`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Crest Preset
            </label>
            <select
              id={`${key}-crest`}
              value={draft.crestPreset}
              onChange={(e) => setDraft({ ...draft, crestPreset: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm uppercase text-white"
            >
              <option value="">None (Monogram)</option>
              {TEAM_CREST_PRESETS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${key}-coach`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Coach (optional)
            </label>
            <input
              id={`${key}-coach`}
              type="text"
              placeholder="Head Coach"
              value={draft.coach}
              onChange={(e) => setDraft({ ...draft, coach: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor={`${key}-logo`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Custom Logo URL (optional)
            </label>
            <input
              id={`${key}-logo`}
              type="url"
              placeholder="https://example.com/team-logo.png"
              value={draft.logoUrl}
              onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600"
            />
          </div>

          <div>
            <label htmlFor={`${key}-rounds`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Rounds Won
            </label>
            <input
              id={`${key}-rounds`}
              type="number"
              min={0}
              max={99}
              value={draft.roundsWon}
              onChange={(e) => setDraft({ ...draft, roundsWon: Number(e.target.value) || 0 })}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono-tabular text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${key}-series`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Series Score
              </label>
              <input
                id={`${key}-series`}
                type="number"
                min={0}
                max={5}
                value={draft.seriesScore}
                onChange={(e) => setDraft({ ...draft, seriesScore: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono-tabular text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor={`${key}-timeouts`} className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Timeouts
              </label>
              <input
                id={`${key}-timeouts`}
                type="number"
                min={0}
                max={4}
                value={draft.timeoutsRemaining}
                onChange={(e) => setDraft({ ...draft, timeoutsRemaining: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono-tabular text-sm text-white"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-sky-500 px-4 py-2 text-xs font-bold tracking-wider text-slate-950 uppercase hover:bg-sky-400 disabled:opacity-60"
          >
            Save {draft.tricode || 'Team'}
          </button>
        </div>
      </form>
    );
  };

  const broadcast = matchState?.broadcast;
  const navItems: { id: StudioTab; label: string; icon: typeof Tv }[] = [
    { id: 'studio', label: 'Live Studio', icon: Tv },
    { id: 'match', label: 'Match & Teams', icon: Sliders },
    { id: 'telemetry', label: 'Telemetry Matrix', icon: Users },
    { id: 'calibrator', label: 'ROI Calibrator', icon: Crosshair },
    { id: 'guide', label: 'Setup & OBS Guide', icon: BookOpen },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#080b11] text-slate-100 lg:flex-row">
      {/* Left Studio Navigation Rail */}
      <aside className="flex w-full shrink-0 flex-col border-b border-slate-800/90 bg-[#0c111b] lg:w-[248px] lg:border-r lg:border-b-0">
        <div className="border-b border-slate-800/90 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#FF4655] font-display text-lg font-extrabold text-white">
              V
            </span>
            <div>
              <h1 className="font-display text-lg font-extrabold tracking-wider text-white uppercase leading-none">
                VALORANT STUDIO
              </h1>
              <span className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                Broadcast Control
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950 px-3 py-2">
            <label htmlFor="room-selector" className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              Room
            </label>
            <input
              id="room-selector"
              type="text"
              value={roomId}
              onChange={(e) => {
                setTeamADraft(null);
                setTeamBDraft(null);
                setRoomId(e.target.value.trim() || 'default');
              }}
              className="w-24 bg-transparent text-right font-mono-tabular text-xs font-bold text-white focus:outline-none"
            />
          </div>
        </div>

        <nav aria-label="Studio Sections" className="flex flex-row gap-1 overflow-x-auto p-3 lg:flex-col">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-left text-xs font-bold tracking-wide uppercase transition-colors ${
                  active
                    ? 'bg-[#FF4655] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto hidden space-y-2 border-t border-slate-800/90 p-4 text-xs lg:block">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Server Link</span>
            <span className={`inline-flex items-center gap-1 font-bold uppercase ${status === 'connected' ? 'text-emerald-400' : 'text-amber-400'}`}>
              <Radio className="h-3 w-3" aria-hidden="true" />
              {status}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Input Source</span>
            <span className="font-bold uppercase text-sky-300">
              {studioStatus?.activeSource ?? 'idle'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">OBS HUDs</span>
            <span className="font-mono-tabular font-bold text-white">
              {matchState?.connectedClients.hudClientCount ?? 0}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Studio Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Strip */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0b1019] px-6 py-3">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-bold tracking-wider text-slate-300 uppercase">
              {matchState ? `${matchState.teams.teamA.name} vs ${matchState.teams.teamB.name}` : 'Connecting...'}
            </span>
            {matchState && (
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-slate-200">
                {matchState.map} · RD {matchState.roundNumber} · {matchState.roundPhase.toUpperCase()}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyText(obsHudUrl, 'OBS Browser Source URL')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy OBS URL (1920x1080)
            </button>
            <a
              href={`/?room=${encodeURIComponent(roomId)}&preview=bg`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#FF4655] px-3 py-1.5 text-xs font-bold tracking-wider text-white uppercase hover:bg-[#ff5c6a]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open Fullscreen HUD
            </a>
          </div>
        </header>

        <main className="flex-1 space-y-6 p-6">
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-sm text-sky-200"
            >
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-xs font-bold uppercase text-sky-300 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: LIVE STUDIO */}
          {activeTab === 'studio' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.45fr_1fr]">
              {/* Left Column: Live 16:9 Program Monitor + Scene & Layer Controls */}
              <section className="space-y-4">
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#05080f] shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 bg-[#0d1320] px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
                      <span className="h-2 w-2 rounded-full bg-[#FF4655]" />
                      <span className="text-white">Live Program Monitor</span>
                      <span className="text-slate-500">1920x1080</span>
                    </div>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                      Scene: {broadcast?.activeScene ?? 'live'}
                    </span>
                  </div>
                  <div className="relative aspect-video w-full bg-[#090d16]">
                    <iframe
                      title="Live HUD Program Monitor"
                      src={`/?room=${encodeURIComponent(roomId)}&preview=bg`}
                      className="h-full w-full border-0"
                    />
                  </div>
                </div>

                {/* Scene Switcher & Quick Air Toggles */}
                {broadcast && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'live', label: 'Live HUD', icon: Monitor },
                          { id: 'ult_history', label: 'Ult Graph', icon: BarChart3 },
                          { id: 'match_summary', label: 'Summary', icon: Trophy },
                        ] as const
                      ).map(({ id, label, icon: Icon }) => {
                        const active = broadcast.activeScene === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void runOverride(
                                { broadcast: { activeScene: id as BroadcastScene } },
                                `Switched scene to ${label}`
                              )
                            }
                            className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-bold uppercase transition-colors ${
                              active
                                ? 'border-[#FF4655] bg-[#FF4655]/20 text-white'
                                : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void runOverride(
                            { broadcast: { showScoreboardModal: !broadcast.showScoreboardModal } },
                            broadcast.showScoreboardModal ? 'Hidden scoreboard' : 'Shown scoreboard'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-bold uppercase ${
                          broadcast.showScoreboardModal
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-950 text-slate-300'
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                        Scoreboard
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void runOverride(
                            { broadcast: { showObservedHud: !broadcast.showObservedHud } },
                            broadcast.showObservedHud ? 'Hidden observed bar' : 'Shown observed bar'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-bold uppercase ${
                          broadcast.showObservedHud
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-950 text-slate-300'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Observed Bar
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void runOverride(
                            { broadcast: { showSponsors: !broadcast.showSponsors } },
                            broadcast.showSponsors ? 'Hidden sponsors' : 'Shown sponsors'
                          )
                        }
                        className={`rounded-md border px-3 py-2 text-xs font-bold uppercase ${
                          broadcast.showSponsors
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-950 text-slate-300'
                        }`}
                      >
                        Sponsors
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void runOverride(
                            { broadcast: { topBarOnlyMode: !broadcast.topBarOnlyMode } },
                            broadcast.topBarOnlyMode ? 'Full HUD mode' : 'Top-Bar Only mode'
                          )
                        }
                        className={`rounded-md border px-3 py-2 text-xs font-bold uppercase ${
                          broadcast.topBarOnlyMode
                            ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                            : 'border-slate-700 bg-slate-950 text-slate-300'
                        }`}
                      >
                        Top-Bar Only
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void runOverride(
                            { triggerTechPause: !broadcast.techPauseActive },
                            broadcast.techPauseActive ? 'Cleared Tech Pause' : 'Activated Tech Pause'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-bold uppercase ${
                          broadcast.techPauseActive
                            ? 'border-amber-400 bg-amber-400 text-slate-950'
                            : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        <PauseOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                        {broadcast.techPauseActive ? 'End Tech Pause' : 'Tech Pause'}
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void runOverride(
                            {
                              triggerMvp: {
                                playerId: mvpPlayerDraft || undefined,
                                headline: mvpHeadlineDraft,
                                durationMs: 15_000,
                              },
                            },
                            'Triggered MVP Spotlight'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-3 py-2 text-xs font-bold uppercase text-slate-950 hover:bg-amber-300"
                      >
                        <Award className="h-3.5 w-3.5" aria-hidden="true" />
                        Show MVP
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Right Column: 1-Click Input Source Controller + OBS Copy Links */}
              <section className="space-y-4">
                {/* 1-Click Mock Match Simulator */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Activity className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                        Mock Match Simulator
                      </h2>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        studioStatus?.activeSource === 'simulator'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {studioStatus?.activeSource === 'simulator' ? 'Running' : 'Stopped'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Test the HUD, Buy Phase Economy Bar, 1vX Clutch, and Ult History immediately without opening VALORANT.
                  </p>
                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <label htmlFor="sim-speed" className="text-xs font-semibold text-slate-400 uppercase">
                        Speed
                      </label>
                      <select
                        id="sim-speed"
                        value={simSpeed}
                        onChange={(e) => setSimSpeed(Number(e.target.value))}
                        className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value={1}>1x (Realtime)</option>
                        <option value={1.5}>1.5x</option>
                        <option value={2}>2x</option>
                        <option value={3}>3x</option>
                      </select>
                    </div>

                    {studioStatus?.activeSource === 'simulator' ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void callStudioPost('/api/studio/simulator/stop', {}, 'Stopped Mock Simulator')}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold uppercase text-rose-300 hover:bg-rose-500/25"
                      >
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        Stop Simulator
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void callStudioPost(
                            '/api/studio/simulator/start',
                            { roomId, speed: simSpeed },
                            `Started Mock Simulator (${simSpeed}x)`
                          )
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-500 px-3 py-2 text-xs font-bold uppercase text-slate-950 hover:bg-emerald-400"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Start Simulator
                      </button>
                    )}
                  </div>
                </div>

                {/* 1-Click Automated Vision Bridge (Zero Overwolf) */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Camera className="h-4 w-4 text-sky-400" aria-hidden="true" />
                      <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                        Live Vision Bridge (Zero Overwolf)
                      </h2>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        studioStatus?.activeSource.startsWith('vision_')
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {studioStatus?.activeSource.startsWith('vision_') ? 'Capturing' : 'Idle'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Reads VALORANT 1920x1080 Observer pixels passively via OBS WebSocket or Desktop capture (Vanguard-safe).
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label htmlFor="vision-mode" className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                        Capture Source
                      </label>
                      <select
                        id="vision-mode"
                        value={visionMode}
                        onChange={(e) => setVisionMode(e.target.value as 'obs' | 'desktop')}
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                      >
                        <option value="obs">OBS WebSocket v5</option>
                        <option value="desktop">Windows Primary Display</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="vision-fps" className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                        Scan Rate (FPS)
                      </label>
                      <input
                        id="vision-fps"
                        type="number"
                        min={1}
                        max={15}
                        value={visionFps}
                        onChange={(e) => setVisionFps(Number(e.target.value) || 6)}
                        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-tabular text-white"
                      />
                    </div>
                    {visionMode === 'obs' && (
                      <>
                        <div>
                          <label htmlFor="obs-ws-url" className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                            OBS WebSocket URL
                          </label>
                          <input
                            id="obs-ws-url"
                            type="text"
                            value={obsUrl}
                            onChange={(e) => setObsUrl(e.target.value)}
                            className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                          />
                        </div>
                        <div>
                          <label htmlFor="obs-source" className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                            OBS Source Name
                          </label>
                          <input
                            id="obs-source"
                            type="text"
                            value={obsSource}
                            onChange={(e) => setObsSource(e.target.value)}
                            className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                          />
                        </div>
                        <div className="col-span-2">
                          <label htmlFor="obs-pass" className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                            OBS Password (optional)
                          </label>
                          <input
                            id="obs-pass"
                            type="password"
                            placeholder="Leave empty if authentication is disabled"
                            value={obsPassword}
                            onChange={(e) => setObsPassword(e.target.value)}
                            className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white placeholder:text-slate-600"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="mt-3 flex gap-2">
                    {studioStatus?.activeSource.startsWith('vision_') ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void callStudioPost('/api/studio/vision/stop', {}, 'Stopped Vision Bridge')}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold uppercase text-rose-300 hover:bg-rose-500/25"
                      >
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        Stop Vision Bridge
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void callStudioPost(
                            '/api/studio/vision/start',
                            { mode: visionMode, obsUrl, obsPassword, obsSource, roomId, fps: visionFps },
                            `Started Vision Bridge (${visionMode})`
                          )
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-sky-500 px-3 py-2 text-xs font-bold uppercase text-slate-950 hover:bg-sky-400"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Start Vision Bridge
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('calibrator')}
                      className="rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold uppercase text-slate-200 hover:bg-slate-700"
                    >
                      Calibrate ROIs
                    </button>
                  </div>
                </div>

                {/* OBS Browser Source Quick Copy */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-2">
                  <div className="text-xs font-bold tracking-wider text-slate-300 uppercase">
                    OBS Browser Source URLs (1920x1080)
                  </div>
                  {[
                    { label: 'Live HUD', url: obsHudUrl },
                    { label: 'Ult History', url: obsUltUrl },
                    { label: 'Match Summary', url: obsSummaryUrl },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs">
                      <span className="font-semibold text-slate-300">{item.label}</span>
                      <code className="truncate font-mono-tabular text-[11px] text-slate-400">{item.url}</code>
                      <button
                        type="button"
                        onClick={() => void copyText(item.url, item.label)}
                        className="shrink-0 rounded bg-slate-800 px-2 py-1 text-[10px] font-bold uppercase text-sky-300 hover:bg-slate-700"
                      >
                        Copy
                      </button>
                    </div>
                  ))}
                </div>

                {/* Process Logs */}
                {studioStatus && studioStatus.logs.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                    <div className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      Input Process Log
                    </div>
                    <pre className="max-h-28 overflow-y-auto font-mono-tabular text-[11px] leading-relaxed text-slate-300">
                      {studioStatus.logs.slice(-10).join('\n')}
                    </pre>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: MATCH & TEAMS */}
          {activeTab === 'match' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => void handleMatchSubmit(e)}
                aria-labelledby="match-controls-heading"
                className="rounded-xl border border-slate-800 bg-slate-900/75 p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <h2 id="match-controls-heading" className="font-display text-xl font-bold tracking-wide text-white uppercase">
                    Match Controls
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void runOverride(
                          { broadcast: { useNativeTimerGap: !broadcast?.useNativeTimerGap } },
                          'Toggled Native Timer Gap'
                        )
                      }
                      className={`rounded-md border px-3 py-1.5 text-xs font-bold uppercase ${
                        broadcast?.useNativeTimerGap
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-800 text-slate-300'
                      }`}
                    >
                      Native Timer Gap: {broadcast?.useNativeTimerGap ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void runOverride(
                          {
                            triggerMatchPoint:
                              broadcast?.matchPointTeam === 'teamA'
                                ? 'teamB'
                                : broadcast?.matchPointTeam === 'teamB'
                                  ? null
                                  : 'teamA',
                          },
                          'Cycled Match Point indicator'
                        )
                      }
                      className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold uppercase text-slate-200 hover:bg-slate-700"
                    >
                      Match Point: {broadcast?.matchPointTeam ? matchState?.teams[broadcast.matchPointTeam].tricode : 'OFF'}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void runOverride({ swapSides: true }, 'Swapped Attack / Defense sides')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold tracking-wider text-slate-200 uppercase hover:bg-slate-700"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                      Swap Sides
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void runOverride({ resetMatch: true }, 'Reset match state')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold tracking-wider text-rose-300 uppercase hover:bg-rose-500/25"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset Match
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
                  <div>
                    <label htmlFor="match-map" className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Map
                    </label>
                    <select
                      id="match-map"
                      value={mapDraft}
                      onChange={(e) => setMapDraft(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    >
                      {VALORANT_MAPS.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="match-format" className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Series Format
                    </label>
                    <select
                      id="match-format"
                      value={formatDraft}
                      onChange={(e) => setFormatDraft(e.target.value as SeriesFormat)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    >
                      <option value="BO1">BO1</option>
                      <option value="BO3">BO3</option>
                      <option value="BO5">BO5</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="match-round" className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Round #
                    </label>
                    <input
                      id="match-round"
                      type="number"
                      min={0}
                      max={99}
                      value={roundDraft}
                      onChange={(e) => setRoundDraft(Number(e.target.value) || 0)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono-tabular text-sm text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="match-phase" className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Round Phase
                    </label>
                    <select
                      id="match-phase"
                      value={phaseDraft}
                      onChange={(e) => setPhaseDraft(e.target.value as RoundPhase)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    >
                      <option value="waiting">Waiting</option>
                      <option value="shopping">Shopping (Buy)</option>
                      <option value="combat">Combat (Live)</option>
                      <option value="end">Round End</option>
                      <option value="game_end">Game End</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full rounded-md bg-sky-500 px-4 py-2 text-xs font-bold tracking-wider text-slate-950 uppercase hover:bg-sky-400"
                    >
                      Apply Match
                    </button>
                  </div>
                </div>
              </form>

              <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {renderTeamForm('teamA', teamADraft)}
                {renderTeamForm('teamB', teamBDraft)}
              </section>

              {/* Branding & Sponsors */}
              <form
                onSubmit={(e) => void handleBroadcastMetaSubmit(e)}
                className="rounded-xl border border-slate-800 bg-slate-900/75 p-5"
              >
                <h2 className="mb-4 font-display text-xl font-bold tracking-wide text-white uppercase">
                  Tournament, Stage &amp; Sponsors
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                  <div>
                    <label htmlFor="tournament-name" className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Tournament
                    </label>
                    <input
                      id="tournament-name"
                      type="text"
                      value={tournamentDraft}
                      onChange={(e) => setTournamentDraft(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="event-stage" className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Event Stage
                    </label>
                    <input
                      id="event-stage"
                      type="text"
                      value={eventStageDraft}
                      onChange={(e) => setEventStageDraft(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="sponsor-left" className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Left Sponsor
                    </label>
                    <input
                      id="sponsor-left"
                      type="text"
                      value={leftSponsorDraft}
                      onChange={(e) => setLeftSponsorDraft(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="sponsor-right" className="mb-1 block text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Right Sponsor
                    </label>
                    <input
                      id="sponsor-right"
                      type="text"
                      value={rightSponsorDraft}
                      onChange={(e) => setRightSponsorDraft(e.target.value)}
                      className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full rounded-md bg-sky-500 px-3 py-2 text-xs font-bold tracking-wider text-slate-950 uppercase hover:bg-sky-400"
                    >
                      Save Branding
                    </button>
                  </div>
                </div>
              </form>

              {/* Series Map Results Editor */}
              <form
                onSubmit={(e) => void handleMapResultsSubmit(e)}
                aria-labelledby="map-results-heading"
                className="rounded-xl border border-slate-800 bg-slate-900/75 p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <h2 id="map-results-heading" className="font-display text-xl font-bold tracking-wide text-white uppercase">
                    Series Map Results (/summary)
                  </h2>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setMapResultsDraft([
                          ...mapResultsDraft,
                          {
                            map: 'Haven',
                            pickType: 'pick',
                            pickedByTricode: matchState?.teams.teamA.tricode ?? 'OWL',
                            winnerKey: null,
                            scoreA: 0,
                            scoreB: 0,
                            status: 'upcoming',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold uppercase text-slate-200 hover:bg-slate-700"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Map
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-md bg-sky-500 px-4 py-1.5 text-xs font-bold tracking-wider text-slate-950 uppercase hover:bg-sky-400"
                    >
                      Save Maps
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {mapResultsDraft.map((entry, idx) => (
                    <div key={idx} className="grid grid-cols-2 gap-3 rounded-md border border-slate-800 bg-slate-950/70 p-3 sm:grid-cols-7">
                      <select
                        aria-label={`Map ${idx + 1} Name`}
                        value={entry.map}
                        onChange={(e) => {
                          const next = [...mapResultsDraft];
                          next[idx] = { ...entry, map: e.target.value };
                          setMapResultsDraft(next);
                        }}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      >
                        {VALORANT_MAPS.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                      <select
                        aria-label={`Map ${idx + 1} Pick Type`}
                        value={entry.pickType}
                        onChange={(e) => {
                          const next = [...mapResultsDraft];
                          next[idx] = { ...entry, pickType: e.target.value as 'pick' | 'decider' };
                          setMapResultsDraft(next);
                        }}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      >
                        <option value="pick">Pick</option>
                        <option value="decider">Decider</option>
                      </select>
                      <input
                        aria-label={`Map ${idx + 1} Picked By`}
                        type="text"
                        placeholder="Picked by"
                        value={entry.pickedByTricode ?? ''}
                        onChange={(e) => {
                          const next = [...mapResultsDraft];
                          next[idx] = { ...entry, pickedByTricode: e.target.value.toUpperCase() };
                          setMapResultsDraft(next);
                        }}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs uppercase text-white"
                      />
                      <select
                        aria-label={`Map ${idx + 1} Winner`}
                        value={entry.winnerKey ?? ''}
                        onChange={(e) => {
                          const next = [...mapResultsDraft];
                          next[idx] = { ...entry, winnerKey: (e.target.value || null) as TeamKey | null };
                          setMapResultsDraft(next);
                        }}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      >
                        <option value="">No Winner</option>
                        <option value="teamA">{matchState?.teams.teamA.tricode ?? 'Team A'}</option>
                        <option value="teamB">{matchState?.teams.teamB.tricode ?? 'Team B'}</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <input
                          aria-label={`Map ${idx + 1} Score A`}
                          type="number"
                          min={0}
                          max={99}
                          value={entry.scoreA}
                          onChange={(e) => {
                            const next = [...mapResultsDraft];
                            next[idx] = { ...entry, scoreA: Number(e.target.value) || 0 };
                            setMapResultsDraft(next);
                          }}
                          className="w-14 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-tabular text-xs text-white"
                        />
                        <span className="text-slate-500">:</span>
                        <input
                          aria-label={`Map ${idx + 1} Score B`}
                          type="number"
                          min={0}
                          max={99}
                          value={entry.scoreB}
                          onChange={(e) => {
                            const next = [...mapResultsDraft];
                            next[idx] = { ...entry, scoreB: Number(e.target.value) || 0 };
                            setMapResultsDraft(next);
                          }}
                          className="w-14 rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-tabular text-xs text-white"
                        />
                      </div>
                      <select
                        aria-label={`Map ${idx + 1} Status`}
                        value={entry.status}
                        onChange={(e) => {
                          const next = [...mapResultsDraft];
                          next[idx] = { ...entry, status: e.target.value as MapResultEntry['status'] };
                          setMapResultsDraft(next);
                        }}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      >
                        <option value="completed">Completed</option>
                        <option value="live">Live</option>
                        <option value="upcoming">Upcoming</option>
                      </select>
                      <button
                        type="button"
                        aria-label={`Remove Map ${idx + 1}`}
                        onClick={() => setMapResultsDraft(mapResultsDraft.filter((_, i) => i !== idx))}
                        className="inline-flex items-center justify-center rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </form>

              {/* MVP Picker */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
                <h2 className="mb-3 font-display text-lg font-bold tracking-wide text-white uppercase">
                  MVP Spotlight Configuration
                </h2>
                <div className="flex flex-wrap gap-3">
                  <select
                    aria-label="MVP Player"
                    value={mvpPlayerDraft}
                    onChange={(e) => setMvpPlayerDraft(e.target.value)}
                    className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="">Auto Match MVP</option>
                    {matchState?.players.map((p) => (
                      <option key={p.playerId} value={p.playerId}>
                        {p.name} ({p.agent})
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="MVP Headline"
                    type="text"
                    value={mvpHeadlineDraft}
                    onChange={(e) => setMvpHeadlineDraft(e.target.value)}
                    className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs uppercase text-white"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void runOverride(
                        { triggerMvp: { playerId: mvpPlayerDraft || undefined, headline: mvpHeadlineDraft, durationMs: 15_000 } },
                        'Triggered MVP Spotlight'
                      )
                    }
                    className="rounded-md bg-amber-400 px-4 py-2 text-xs font-bold uppercase text-slate-950 hover:bg-amber-300"
                  >
                    Show MVP Card
                  </button>
                  {broadcast?.mvpSpotlight && (
                    <button
                      type="button"
                      onClick={() => void runOverride({ triggerMvp: null }, 'Dismissed MVP Spotlight')}
                      className="rounded-md border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold uppercase text-white"
                    >
                      Hide MVP
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: TELEMETRY MATRIX */}
          {activeTab === 'telemetry' && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-wide text-white uppercase">
                    Live Telemetry Matrix
                  </h2>
                  <p className="text-xs text-slate-400">
                    Observer:{' '}
                    <strong className={matchState?.connectedClients.observerConnected ? 'text-emerald-400' : 'text-rose-400'}>
                      {matchState?.connectedClients.observerConnected ? 'CONNECTED' : 'OFFLINE'}
                    </strong>{' '}
                    | Active Companions / Vision:{' '}
                    <strong className="text-sky-300">
                      {matchState?.connectedClients.companionPlayerIds.length ?? 0}
                    </strong>{' '}
                    | Connected HUDs:{' '}
                    <strong className="text-slate-200">
                      {matchState?.connectedClients.hudClientCount ?? 0}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <caption className="sr-only">Live player telemetry sources and merged match state</caption>
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      <th scope="col" className="py-2 pr-3">Team</th>
                      <th scope="col" className="py-2 pr-3">Player</th>
                      <th scope="col" className="py-2 pr-3">Agent</th>
                      <th scope="col" className="py-2 pr-3">Source</th>
                      <th scope="col" className="py-2 pr-3">HP / Shield</th>
                      <th scope="col" className="py-2 pr-3">Weapon</th>
                      <th scope="col" className="py-2 pr-3">Credits</th>
                      <th scope="col" className="py-2">K / D / A</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {matchState?.players.length ? (
                      matchState.players.map((p) => (
                        <tr key={p.playerId} className="hover:bg-slate-800/40">
                          <td className="py-2.5 pr-3 font-bold uppercase text-slate-300">
                            {matchState.teams[p.team].tricode}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-white">
                            {p.name}
                            {p.tag ? <span className="text-slate-500">#{p.tag}</span> : null}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">{p.agent}</td>
                          <td className="py-2.5 pr-3">
                            {p.hasCompanion ? (
                              <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 uppercase">
                                Enriched
                              </span>
                            ) : (
                              <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-400 uppercase">
                                Observer Fallback
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 font-mono-tabular text-slate-200">
                            {!p.alive
                              ? 'DEAD'
                              : p.hasCompanion && p.hp !== null
                                ? `${p.hp} HP / ${p.shield ?? 0}`
                                : `ALIVE (${p.shieldTier.toUpperCase()})`}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-200">{p.weapon}</td>
                          <td className="py-2.5 pr-3 font-mono-tabular text-emerald-300">
                            ¤{p.credits.toLocaleString()}
                          </td>
                          <td className="py-2.5 font-mono-tabular text-slate-300">
                            {p.kills}/{p.deaths}/{p.assists}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500">
                          No players in room yet. Click <strong>Start Simulator</strong> or <strong>Start Vision Bridge</strong> on the Live Studio tab.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 4: ROI CALIBRATOR */}
          {activeTab === 'calibrator' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/75 p-5">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-wide text-white uppercase">
                    Vision Bridge 1920x1080 ROI Calibrator
                  </h2>
                  <p className="text-xs text-slate-400">
                    Align pixel capture boxes once against a screenshot of your VALORANT custom-lobby Observer screen.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {studioStatus?.calibratorRunning ? (
                    <>
                      <a
                        href={studioStatus.calibratorUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold uppercase text-white hover:bg-slate-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Open in Browser
                      </a>
                      <button
                        type="button"
                        onClick={() => void callStudioPost('/api/studio/calibrator/stop', {}, 'Stopped ROI Calibrator')}
                        className="rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold uppercase text-rose-300"
                      >
                        Stop Calibrator
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void callStudioPost('/api/studio/calibrator/start', {}, 'Started ROI Calibrator')}
                      className="rounded-md bg-sky-500 px-4 py-2 text-xs font-bold uppercase text-slate-950 hover:bg-sky-400"
                    >
                      Launch ROI Calibrator
                    </button>
                  )}
                </div>
              </div>

              {studioStatus?.calibratorRunning && (
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
                  <iframe
                    title="Vision Bridge ROI Calibrator"
                    src={studioStatus.calibratorUrl}
                    className="h-[720px] w-full border-0"
                  />
                </div>
              )}
            </section>
          )}

          {/* TAB 5: SETUP & OBS GUIDE */}
          {activeTab === 'guide' && (
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {[
                {
                  step: '1. Add OBS Browser Source',
                  desc: 'In OBS Studio, add a Browser Source at 1920x1080 with empty Custom CSS.',
                  code: obsHudUrl,
                },
                {
                  step: '2. Enable OBS WebSocket v5 (For Live Game Vision)',
                  desc: 'In OBS Studio: Tools -> WebSocket Server Settings -> Enable WebSocket Server (port 4455).',
                  code: 'ws://127.0.0.1:4455',
                },
                {
                  step: '3. Calibrate Once on a Custom Lobby Screenshot',
                  desc: 'Open the ROI Calibrator tab, upload one 1920x1080 VALORANT Observer screenshot, and click Save calibration.json.',
                  code: studioStatus?.calibratorUrl ?? 'http://localhost:8090/calibrate',
                },
                {
                  step: '4. Go Live in 1 Click',
                  desc: 'In Live Studio, set your Team Names/Crests under Match & Teams, then click Start Vision Bridge (or Start Simulator for testing).',
                  code: obsSummaryUrl,
                },
              ].map((item) => (
                <div key={item.step} className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <h2 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                      {item.step}
                    </h2>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{item.desc}</p>
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950 px-3 py-2">
                    <code className="truncate font-mono-tabular text-xs text-sky-300">{item.code}</code>
                    <button
                      type="button"
                      onClick={() => void copyText(item.code, item.step)}
                      className="shrink-0 rounded bg-slate-800 px-2.5 py-1 text-[10px] font-bold uppercase text-white hover:bg-slate-700"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
