// app/custom/page.tsx
'use client';

import { Suspense, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useGameState } from '../../hooks/useGameState';
import { useGameProfilesSync } from '../../hooks/useGameProfilesSync';
import type { ActiveSession } from '../../hooks/useActiveSession';
import { clearStoredGameState } from '../../lib/activeGameState';
import { db } from '../../lib/firebase';
import { createGuestPlayerId, fetchCloudPlayersWithLegacy, formatFirstName, mergePlayersById, upsertCloudPlayer } from '../../lib/cloudPlayers';
import { normalizeProfileName, type GameProfile } from '../../lib/gameProfiles';
import { useActiveSession } from '../../hooks/useActiveSession';
import { buildCustomGameRecord, buildFarkleGameRecord, buildYahtzeeGameRecord, evaluateCustomGameEnd, saveGameRecordToCloud, upsertGameRecord, type GameRecord, type GameSettings } from '../../lib/gameHistory';
import PlayerSetupPanel from '../components/PlayerSetupPanel';
import ScoreEntrySheet from '../components/ScoreEntrySheet';
import ScoreGraph from '../components/ScoreGraph';
import PlayerIcon, { PickerIcon, PickerThemeNote } from '../components/PlayerIcon';
import { useTheme } from '../../hooks/useTheme';
import { getPlayerIcon, getPlayerIconPrefix } from '../../lib/playerIcons';
import ThemeIcon from '../components/ThemeIcon';

// --- Types ---
type Player = { id: string; name: string; emoji: string; isCloudUser?: boolean; photoURL?: string; useCustomEmoji?: boolean };
type Round = { roundId: number; scores: Record<string, number> };
type ActiveCell = { roundId: number; playerId: string } | null;

// --- Helpers ---
const EMOJIS = ['☞', '✂', '☂', '☎', '✈', '✉', '✍', '✎', '☕', '⚓', '⚙', '⌚', '⌛', '⚖', '⚒', '⚗', '⚐', '⚑', '♟', '♜'];
const getRandomEmoji = () => EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
const pseudoRandom = (seed: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

export default function CustomTracker() {
  return (
    <Suspense fallback={
      <main className="min-h-screen newsprint-page flex items-center justify-center">
        <div className="text-black/60">Loading...</div>
      </main>
    }>
      <CustomTrackerContent />
    </Suspense>
  );
}

function CustomTrackerContent() {
  const { theme } = useTheme();
  const [players, setPlayers] = useGameState<Player[]>('scorekeeper_players', []);
  const [globalRoster, setGlobalRoster] = useGameState<Player[]>('scorekeeper_global_roster', []);
  const [rounds, setRounds] = useGameState<Round[]>('scorekeeper_rounds', [{ roundId: 1, scores: {} }]);
  const [gameHistory, setGameHistory] = useGameState<GameRecord[]>('scorekeeper_history', []);
  
  const [settings, setSettings] = useGameState<GameSettings>('scorekeeper_settings', { target: 0, scoreDirection: 'UP' });
  const { gameProfiles, setGameProfiles } = useGameProfilesSync();
  const [activeGameName, setActiveGameName] = useGameState<string>('scorekeeper_gameName', 'Custom Game');
  const [sessionWinCondition, setSessionWinCondition] = useGameState<'HIGH' | 'LOW'>('scorekeeper_session_win_condition', 'HIGH');
  
  const [activeGameId, setActiveGameId] = useGameState<string | null>('scorekeeper_active_game_id', null);
  const [hasCelebrated, setHasCelebrated] = useGameState<boolean>('scorekeeper_has_celebrated', false);

  const [newPlayerName, setNewPlayerName] = useState('');
  const [isCreatingPlayer, setIsCreatingPlayer] = useState(false);
  const [activeCell, setActiveCell] = useState<ActiveCell>(null);
  const [inputValue, setInputValue] = useState('0');
  const [isSaved, setIsSaved] = useState(false);
  const [viewMode, setViewMode] = useState<'SETUP' | 'GRID' | 'GRAPH'>(() => {
    if (typeof window === 'undefined') {
      return 'GRID';
    }

    try {
      const storedPlayers = window.localStorage.getItem('scorekeeper_players');
      const parsedPlayers = storedPlayers ? JSON.parse(storedPlayers) : [];
      return parsedPlayers.length === 0 ? 'SETUP' : 'GRID';
    } catch {
      return 'GRID';
    }
  });
  const [activeEmojiPicker, setActiveEmojiPicker] = useState<string | null>(null);
  
  const [isCreatingGame, setIsCreatingGame] = useState(false);
  const [newGameInput, setNewGameInput] = useState('');
  const [isEditingGameName, setIsEditingGameName] = useState(false);
  const [editNameInput, setEditNameInput] = useState('');
  
  const [showCelebration, setShowCelebration] = useState(false);
  const [winnerEmoji, setWinnerEmoji] = useState<string>('🏆');
  const [gridEditVersion, setGridEditVersion] = useState(0);
  const [showSessionConflict, setShowSessionConflict] = useState(false);
  const hydratedSetupGameRef = useRef<string | null>(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  const gameIdFromUrl = searchParams?.get('gameId');
  const currentWinCondition = sessionWinCondition;
  const { activeSession, saveSession, clearSession } = useActiveSession();
  const currentSessionId = activeSession?.gameType === 'custom' ? activeSession.sessionId : undefined;
  
  const isGameStarted = rounds.length > 1 || Object.values(rounds[0]?.scores || {}).some(score => score !== undefined && score !== null);

// --- CLOUD MERGE LOGIC ---
  const [cloudPlayers, setCloudPlayers] = useState<Player[]>([]);

  useEffect(() => {
    async function fetchCloudRoster() {
      if (!db) {
        setCloudPlayers([]);
        return;
      }

      try {
        const users = await fetchCloudPlayersWithLegacy(db);
        setCloudPlayers(users as Player[]);
      } catch (error) {
        console.error("Error fetching cloud users:", error);
      }
    }
    fetchCloudRoster();
  }, []);

const allAvailablePlayers = useMemo(() => {
    // 1. We combine the local saved roster and cloud roster. 
    // MAKE SURE your local storage variable here is actually named 'globalRoster' 
    // (or whatever variable your 'scorekeeper_global_roster' useGameState uses!)
    const combined = mergePlayersById((globalRoster || []), cloudPlayers).filter(p => p && p.id);
    
    // 2. Safely deduplicate by ID so you don't get doubles
    return combined.sort((a, b) => {
      const nameA = a.name || '';
      const nameB = b.name || '';
      return nameA.localeCompare(nameB);
    });
  }, [globalRoster, cloudPlayers]); // <-- Dependencies must be globalRoster and cloudPlayers

  const applyProfileToSetup = useCallback((profile: GameProfile) => {
    setActiveGameName(profile.name);
    setSessionWinCondition(profile.winCondition);
    setSettings({
      target: profile.target,
      scoreDirection: profile.scoreDirection,
      endMode: profile.endMode,
      roundLimit: profile.roundLimit,
      endTiming: profile.endTiming
    });
  }, [setActiveGameName, setSessionWinCondition, setSettings]);

  const selectableGameProfiles = useMemo(
    () => gameProfiles.filter((profile) => normalizeProfileName(profile.name) !== 'Custom Game'),
    [gameProfiles]
  );

  useEffect(() => {
    if (viewMode !== 'SETUP' || isGameStarted) {
      return;
    }

    if (hydratedSetupGameRef.current === activeGameName) {
      return;
    }

    // A saved game profile is the source of truth for its settings; only games
    // without a profile fall back to whatever was used the last time they were played.
    const activeProfile = activeGameName !== 'Custom Game'
      ? gameProfiles.find((profile) => profile.name === activeGameName)
      : undefined;
    const lastPlayedOfThisType = gameHistory.find((g) => g.gameName === activeGameName);
    const nextSettings: GameSettings = activeProfile
      ? {
          target: activeProfile.target || 0,
          scoreDirection: activeProfile.scoreDirection || 'UP',
          endMode: activeProfile.endMode || 'TARGET',
          roundLimit: activeProfile.roundLimit || 0,
          endTiming: activeProfile.endTiming || 'FINISH_ROUND'
        }
      : lastPlayedOfThisType?.settings || { target: 0, scoreDirection: 'UP', endMode: 'TARGET', roundLimit: 0 };

    setSettings(nextSettings);

    const nextWinCondition = activeProfile?.winCondition || lastPlayedOfThisType?.winCondition || 'HIGH';
    setSessionWinCondition(nextWinCondition);
    hydratedSetupGameRef.current = activeGameName;
  }, [activeGameName, gameHistory, gameProfiles, isGameStarted, setSessionWinCondition, viewMode, setSettings]);

  // Load game from URL parameter for editing
  useEffect(() => {
    const id = gameIdFromUrl;
    if (!id) {
      return;
    }

    let gameToLoad = gameHistory.find(g => g.gameId === id);
    if (!gameToLoad && typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('scorekeeper_edit_game_record');
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed?.gameId === id) {
          gameToLoad = parsed as GameRecord;
        }
      } catch {
        // Ignore malformed handoff payload.
      }
    }

    if (!gameToLoad) {
      return;
    }

    // Load game state from the saved record
    const loadedPlayers = gameToLoad.playerSnapshots || [];
    const loadedRounds = gameToLoad.savedRounds || [{ roundId: 1, scores: {} }];
    
    // Map player snapshots back to full player objects for editing
    const mappedPlayers = loadedPlayers.map((snap: any) => ({
      id: snap.id,
      name: snap.name,
      emoji: snap.emoji,
      photoURL: snap.photoURL,
      isCloudUser: snap.isCloudUser,
      useCustomEmoji: snap.useCustomEmoji
    }));

    setPlayers(mappedPlayers);
    setRounds(loadedRounds);
    setActiveGameId(id);
    setActiveGameName(gameToLoad.gameName);
    
    // Load settings
    if (gameToLoad.settings) {
      setSettings(gameToLoad.settings);
    }
    setSessionWinCondition(gameToLoad.winCondition || 'HIGH');

    // Switch to grid view for editing
    setViewMode('GRID');
  }, [gameHistory, gameIdFromUrl, setActiveGameId, setActiveGameName, setPlayers, setRounds, setSessionWinCondition, setSettings]);

  useEffect(() => {
    if (!players.length) {
      return;
    }

    saveSession(
      'custom',
      players.filter((player) => player?.id).map((player) => player.id),
      { players, rounds, activeGameName, settings, activeGameId, winCondition: currentWinCondition },
      currentSessionId
    );
  }, [activeGameId, activeGameName, currentSessionId, currentWinCondition, players, rounds, saveSession, settings]);

// 1. First, strip out any null/ghost players
  const validPlayers = players.filter(p => p && p.id);

  const endState = evaluateCustomGameEnd({
    rounds,
    playerIds: validPlayers.map(p => p.id),
    settings,
    winCondition: currentWinCondition
  });

  const totals = endState.totals;
  const calculateTotal = (pId: string) => totals[pId] ?? 0;

  // 2. Only check if the valid players have finished the round
  const lastRound = rounds[rounds.length - 1];
  const isRoundComplete = Boolean(lastRound) && validPlayers.length > 0 && validPlayers.every(p => 
    lastRound.scores[p.id] !== undefined && lastRound.scores[p.id] !== null
  );

  const isGameOver = endState.isGameOver;
  const isFinalRound = endState.targetReached && !endState.isGameOver;
  const currentWinner = endState.winnerIds.length ? players.find(p => p.id === endState.winnerIds[0]) || null : null;

  const leadingScore = (() => {
    if (validPlayers.length === 0) {
      return null;
    }

    const playerTotals = validPlayers.map((player) => totals[player.id] ?? 0);
    return currentWinCondition === 'LOW' ? Math.min(...playerTotals) : Math.max(...playerTotals);
  })();

  useEffect(() => {
    if (validPlayers.length === 0 || rounds.length === 0 || isGameOver || !isRoundComplete) {
      return;
    }

    const timeout = setTimeout(() => {
      setRounds(prev => {
        const currentLastRound = prev[prev.length - 1];
        const shouldAppendRound = validPlayers.every(player => {
          const score = currentLastRound?.scores[player.id];
          return score !== undefined && score !== null;
        });

        if (!currentLastRound || !shouldAppendRound) {
          return prev;
        }

        return [...prev, { roundId: currentLastRound.roundId + 1, scores: {} }];
      });
    }, 300);

    return () => clearTimeout(timeout);
  }, [isGameOver, isRoundComplete, rounds.length, setRounds, validPlayers]);

  useEffect(() => {
    if (isGameOver && !hasCelebrated && currentWinner) {
      const celebrationStart = setTimeout(() => {
        setWinnerEmoji(theme === 'clean' ? '🏆' : getPlayerIcon(currentWinner, theme));
        setShowCelebration(true);
        setHasCelebrated(true);
      }, 0);
      const celebrationEnd = setTimeout(() => setShowCelebration(false), 5000);

      return () => {
        clearTimeout(celebrationStart);
        clearTimeout(celebrationEnd);
      };
    }
  }, [isGameOver, hasCelebrated, setHasCelebrated, currentWinner, theme]);

  const handleCreateGame = () => {
    const trimmed = newGameInput.trim();
    if (!trimmed) { setIsCreatingGame(false); return; }
    const normalizedName = normalizeProfileName(trimmed);
    if (!gameProfiles.find(p => p.name.toLowerCase() === normalizedName.toLowerCase())) {
      setGameProfiles((prevProfiles) => ([
        {
          name: normalizedName,
          winCondition: currentWinCondition,
          scoreDirection: settings.scoreDirection,
          endMode: settings.endMode || 'TARGET',
          target: settings.target || 0,
          roundLimit: settings.roundLimit || 0,
          endTiming: settings.endTiming || 'FINISH_ROUND',
          createdAt: new Date().toISOString(),
          lastModified: new Date().toISOString()
        },
        ...prevProfiles
      ]));
    }
    setActiveGameName(normalizedName);
    setNewGameInput('');
    setIsCreatingGame(false);
  };

  const handleEditGameName = () => {
    const trimmed = editNameInput.trim();
    if (!trimmed || trimmed === activeGameName) { setIsEditingGameName(false); return; }
    const normalizedName = normalizeProfileName(trimmed);
    
    setGameProfiles((prevProfiles) => prevProfiles.map((profile) => (
      profile.name === activeGameName
        ? { ...profile, name: normalizedName, lastModified: new Date().toISOString() }
        : profile
    )));
    setGameHistory(gameHistory.map(m => m.gameName === activeGameName ? { ...m, gameName: normalizedName } : m));
    setActiveGameName(normalizedName);
    setIsEditingGameName(false);
  };

  const clearSetup = () => {
    setPlayers([]);
    setRounds([{ roundId: 1, scores: {} }]);
    setActiveGameName('Custom Game');
    setSessionWinCondition('HIGH');
    setSettings({ target: 0, scoreDirection: 'UP' });
    setActiveCell(null);
    setInputValue('0');
    setActiveGameId(null);
    setHasCelebrated(false);
    if (activeSession?.gameType === 'custom') {
      clearSession();
    }
  };

  const addPlayer = async () => {
    const trimmedName = newPlayerName.trim();
    if (!trimmedName) { setIsCreatingPlayer(false); return; }

    const existingGlobal = globalRoster.find(p => p.name.toLowerCase() === trimmedName.toLowerCase());
    if (existingGlobal) {
      if (!players.find(p => p.id === existingGlobal.id)) setPlayers([...players, existingGlobal]);
    } else {
      const newPlayer = { id: createGuestPlayerId(), name: trimmedName, emoji: getRandomEmoji(), isCloudUser: true, isGuest: true };
      setGlobalRoster([...globalRoster, newPlayer]);
      setPlayers([...players, newPlayer]);

      if (db) {
        try {
          await upsertCloudPlayer(db, {
            id: newPlayer.id,
            name: newPlayer.name,
            emoji: newPlayer.emoji,
            isCloudUser: true,
            isGuest: true,
            isAuthUser: false
          });
        } catch (error) {
          console.error('Error syncing player to cloud:', error);
        }
      }
    }
    setNewPlayerName('');
    setIsCreatingPlayer(false);
  };

  const movePlayer = (index: number, direction: 'UP' | 'DOWN') => {
    const newPlayers = [...players];
    if (direction === 'UP' && index > 0) {
      [newPlayers[index - 1], newPlayers[index]] = [newPlayers[index], newPlayers[index - 1]];
    } else if (direction === 'DOWN' && index < newPlayers.length - 1) {
      [newPlayers[index + 1], newPlayers[index]] = [newPlayers[index], newPlayers[index + 1]];
    }
    setPlayers(newPlayers);
  };

  const updateEmoji = async (playerId: string, newEmoji: string) => {
    const updatedPlayers = players.map(p => p.id === playerId ? { ...p, emoji: newEmoji, useCustomEmoji: true } : p);
    setPlayers(updatedPlayers);
    setGlobalRoster(globalRoster.map(p => p.id === playerId ? { ...p, emoji: newEmoji, useCustomEmoji: true } : p));
    setGameHistory(gameHistory.map(game => ({
      ...game,
      playerSnapshots: game.playerSnapshots.map(p => p.id === playerId ? { ...p, emoji: newEmoji, useCustomEmoji: true } : p)
    })));

    const playerToUpdate = updatedPlayers.find(p => p.id === playerId);
    if (db && playerToUpdate) {
      try {
        await upsertCloudPlayer(db, {
          id: playerToUpdate.id,
          name: playerToUpdate.name,
          emoji: newEmoji,
          photoURL: playerToUpdate.photoURL,
          useCustomEmoji: true,
          isCloudUser: true,
          isGuest: !playerToUpdate.photoURL,
          isAuthUser: Boolean(playerToUpdate.photoURL)
        });
      } catch (error) {
        console.error('Error syncing emoji to cloud:', error);
      }
    }
  };

  const addRound = () => {
    const nextId = rounds.length > 0 ? rounds[rounds.length - 1].roundId + 1 : 1;
    setRounds([...rounds, { roundId: nextId, scores: {} }]);
  };

  const removeRound = (id: number) => {
    setActiveCell(null);
    if (rounds.length === 1) { setRounds([{ roundId: 1, scores: {} }]); return; }
    setRounds(rounds.filter(r => r.roundId !== id).map((r, i) => ({ ...r, roundId: i + 1 })));
  };

  const saveGame = () => {
    if (players.length === 0 || rounds.length === 0) return;

    const gameIdToUse = activeGameId || Date.now().toString();
    if (!activeGameId) setActiveGameId(gameIdToUse);

    const newGame = buildCustomGameRecord({
      players,
      rounds,
      activeGameName,
      settings,
      activeGameId: gameIdToUse,
      winCondition: currentWinCondition
    }, gameIdToUse);

    if (!newGame) {
      return;
    }

    setGameHistory(prev => upsertGameRecord(prev, newGame));
    if (db) {
      saveGameRecordToCloud(db, newGame).catch((error) => {
        console.error('Error saving custom game to cloud:', error);
      });
    }
    
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const handleShare = () => {
    const sortedPlayers = [...validPlayers].sort((a, b) => {
      const aTotal = calculateTotal(a.id);
      const bTotal = calculateTotal(b.id);
      return currentWinCondition === 'LOW' ? aTotal - bTotal : bTotal - aTotal;
    });
    const scoreLines = sortedPlayers.map((p, i) => `${i + 1}. ${getPlayerIconPrefix(p, theme)}${p.isCloudUser ? formatFirstName(p.name) : p.name}: ${calculateTotal(p.id)}`);
    const shareText = `🏆 ${activeGameName}\n${scoreLines.join('\n')}`;
    if (navigator.share) {
      navigator.share({ title: `${activeGameName} Results`, text: shareText }).catch(() => {});
    } else {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
  };

  // Auto-save on every round change so incomplete games appear in history
  useEffect(() => {
    if (viewMode !== 'GRID' || gridEditVersion === 0) return;
    const timer = setTimeout(() => {
      const gameIdToUse = activeGameId || `game_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const gameRecord = buildCustomGameRecord({
        players, rounds, activeGameName, settings,
        activeGameId: gameIdToUse, winCondition: currentWinCondition
      }, gameIdToUse);
      if (gameRecord) {
        if (!activeGameId) setActiveGameId(gameIdToUse);
        setGameHistory(prev => upsertGameRecord(prev, gameRecord));
        if (db) {
          saveGameRecordToCloud(db, gameRecord).catch((error) => {
            console.error('Error autosaving custom game to cloud:', error);
          });
        }
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [activeGameId, activeGameName, currentWinCondition, gridEditVersion, players, rounds, setActiveGameId, setGameHistory, settings, viewMode]);

  const handleStartNewGame = async () => {
    // Detect if we're editing an existing game (activeGameId exists in gameHistory)
    const isEditingExistingGame = activeGameId && gameHistory.some(g => g.gameId === activeGameId);
    const gameIdForRecord = isEditingExistingGame ? activeGameId : `game_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

    const completedGame = buildCustomGameRecord({
      players,
      rounds,
      activeGameName,
      settings,
      activeGameId: gameIdForRecord,
      winCondition: currentWinCondition
    }, gameIdForRecord, {
      markCompleted: true,
      completedReason: endState.completedReason ?? 'MANUAL_FINISH'
    });

    if (completedGame) {
      setGameHistory(prev => upsertGameRecord(prev, completedGame));
      if (db) {
        try {
          await saveGameRecordToCloud(db, completedGame);
        } catch (error) {
          console.error('Error saving completed game to cloud:', error);
        }
      }
    } else {
      saveGame();
    }

    setRounds([{ roundId: 1, scores: {} }]);
    setActiveGameId(null);
    setHasCelebrated(false);
    setActiveCell(null);
    setInputValue('0');
  };

  const persistSessionToHistory = async (session: ActiveSession) => {
    let gameRecord: GameRecord | null = null;

    if (session.gameType === 'custom') {
      gameRecord = buildCustomGameRecord(session.gameState, `game_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);
    }

    if (session.gameType === 'yahtzee') {
      gameRecord = buildYahtzeeGameRecord(session.gameState, `game_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);
    }

    if (session.gameType === 'farkle') {
      gameRecord = buildFarkleGameRecord(session.gameState, `game_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);
    }

    if (gameRecord) {
      setGameHistory(prev => upsertGameRecord(prev, gameRecord!));
      if (db) {
        try {
          await saveGameRecordToCloud(db, gameRecord);
        } catch (error) {
          console.error('Error saving replaced session to cloud:', error);
        }
      }
    }

    clearStoredGameState(session.gameType);
    clearSession();
  };

  const handleSaveAndClose = async () => {
    if (players.length === 0) {
      router.push('/');
      return;
    }

    // Detect if we're editing an existing game
    const isEditingExistingGame = activeGameId && gameHistory.some(g => g.gameId === activeGameId);
    const gameIdForRecord = isEditingExistingGame ? activeGameId : `game_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

    const gameRecord = buildCustomGameRecord({
      players,
      rounds,
      activeGameName,
      settings,
      activeGameId: gameIdForRecord,
      winCondition: currentWinCondition
    }, gameIdForRecord, {
      markCompleted: true,
      completedReason: endState.completedReason ?? 'MANUAL_FINISH'
    });

    if (!gameRecord) {
      router.push('/history');
      return;
    }

    setGameHistory(prev => upsertGameRecord(prev, gameRecord));

    if (db) {
      try {
        await saveGameRecordToCloud(db, gameRecord);
      } catch (error) {
        console.error('Error saving game to cloud:', error);
      }
    }

    setPlayers([]);
    setRounds([{ roundId: 1, scores: {} }]);
    setActiveGameId(null);
    setHasCelebrated(false);
    clearSession();
    clearStoredGameState('custom');
    router.push('/history');
  };

  // Keep the saved game profile in step with edits made on the setup screen, so the
  // next time this game is picked it loads the settings that were actually used.
  const syncActiveProfileWithSetup = () => {
    if (activeGameName === 'Custom Game') {
      return;
    }

    const profile = gameProfiles.find((item) => item.name === activeGameName);
    if (!profile) {
      return;
    }

    const next = {
      ...profile,
      winCondition: currentWinCondition,
      scoreDirection: settings.scoreDirection,
      endMode: settings.endMode || 'TARGET',
      target: settings.target || 0,
      roundLimit: settings.roundLimit || 0,
      endTiming: settings.endTiming || 'FINISH_ROUND'
    };
    const changed = (['winCondition', 'scoreDirection', 'endMode', 'target', 'roundLimit', 'endTiming'] as const)
      .some((key) => next[key] !== profile[key]);
    if (!changed) {
      return;
    }

    const updated = { ...next, lastModified: new Date().toISOString() };
    setGameProfiles((prevProfiles) => prevProfiles.map((item) => (item.name === activeGameName ? updated : item)));
  };

  const handleStartOrResumeGame = () => {
    if (players.length === 0) {
      return;
    }

    syncActiveProfileWithSetup();

    if (activeSession?.gameType && activeSession.gameType !== 'custom') {
      setShowSessionConflict(true);
      return;
    }

    setViewMode('GRID');
  };

  const resolveSessionConflict = async (action: 'save' | 'delete') => {
    if (activeSession?.gameType && activeSession.gameType !== 'custom') {
      if (action === 'save') {
        await persistSessionToHistory(activeSession);
      } else {
        clearStoredGameState(activeSession.gameType);
        clearSession();
      }
    }

    setShowSessionConflict(false);
    setViewMode('GRID');
  };

  const handleCellTap = (roundId: number, playerId: string) => {
    setActiveCell({ roundId, playerId });
    const existingScore = rounds.find(r => r.roundId === roundId)?.scores[playerId];
    setInputValue(existingScore !== undefined && existingScore !== null ? existingScore.toString() : '0');
  };

  const activeCellHasScore = Boolean(activeCell) && (() => {
    const existing = rounds.find(r => r.roundId === activeCell!.roundId)?.scores[activeCell!.playerId];
    return existing !== undefined && existing !== null;
  })();

  const clearActiveCell = () => {
    if (!activeCell) return;
    setRounds(rounds.map(r => {
      if (r.roundId !== activeCell.roundId) return r;
      const nextScores = { ...r.scores };
      delete nextScores[activeCell.playerId];
      return { ...r, scores: nextScores };
    }));
    setGridEditVersion((prev) => prev + 1);
    setActiveCell(null);
    setInputValue('0');
  };

  const submitScore = () => {
    if (!activeCell) return;
    const val = parseInt(inputValue, 10) || 0;
    setRounds(rounds.map(r => r.roundId === activeCell.roundId ? { ...r, scores: { ...r.scores, [activeCell.playerId]: val } } : r));
    setGridEditVersion((prev) => prev + 1);
    setActiveCell(null);
  };

  const rainDrops = useMemo(() => {
    const emojiSeed = winnerEmoji.codePointAt(0) || 0;
    return Array.from({ length: 40 }).map((_, i) => {
      const base = emojiSeed + i * 17;
      return {
        id: i,
        emoji: i % 3 === 0 ? winnerEmoji : (i % 2 === 0 ? '🏆' : '🎉'),
        left: `${(pseudoRandom(base) * 100).toFixed(2)}%`,
        animationDuration: `${(pseudoRandom(base + 1) * 2 + 2).toFixed(2)}s`,
        animationDelay: `${(pseudoRandom(base + 2) * 2).toFixed(2)}s`
      };
    });
  }, [winnerEmoji]);
  const gridWinConditionLabel = currentWinCondition === 'LOW' ? 'Lowest total wins' : 'Highest total wins';
  
  const gridEndLabel = settings.endMode === 'ROUNDS' && settings.roundLimit
    ? `Play to ${settings.roundLimit} round${settings.roundLimit === 1 ? '' : 's'}`
    : settings.target > 0
    ? `${settings.scoreDirection === 'DOWN' ? 'Start From' : 'Target'} ${settings.target.toLocaleString()}`
    : 'No target';
  
  const customHeaderSubtitle = settings.endMode === 'ROUNDS' && settings.roundLimit
    ? `${gridWinConditionLabel} • ${gridEndLabel} • Round ${Math.max(rounds.length, 1)} of ${settings.roundLimit}`
    : `${gridWinConditionLabel} • ${gridEndLabel} • Round ${Math.max(rounds.length, 1)}`;

  const graphLineStyles = useMemo(() => {
    const shades = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);
    const widths = [4, 3.5, 3.5, 3, 3, 2.5, 2.5, 2];
    const dashes = ['', '10 6', '4 4', '14 6 2 6', '2 4', '12 4', '8 3 2 3', '1 4'];

    return players.map((_, index) => ({
      stroke: shades[index % shades.length],
      strokeWidth: widths[index % widths.length],
      strokeDasharray: dashes[index % dashes.length]
    }));
  }, [players]);

  return (
    <main className={`min-h-screen newsprint-page text-black transition-colors ${viewMode === 'SETUP' ? 'pb-32' : ''}`}>
      
      {showCelebration && (
        <div className="fixed inset-0 z-[100] pointer-events-none overflow-hidden">
          <div className="absolute inset-0 bg-black/45 backdrop-blur-sm animate-in fade-in duration-500 flex items-center justify-center">
            <h2 className="text-5xl font-black text-white drop-shadow-2xl animate-bounce z-10 text-center px-4">
              {(currentWinner?.isCloudUser ? formatFirstName(currentWinner?.name) : currentWinner?.name)} Wins!
            </h2>
          </div>
          {rainDrops.map(drop => (
            <div 
              key={drop.id} 
              className="absolute text-4xl animate-fall drop-shadow-xl"
              style={{ left: drop.left, top: '-10%', animationDuration: drop.animationDuration, animationDelay: drop.animationDelay, animationFillMode: 'forwards' }}
            >
              {drop.emoji}
            </div>
          ))}
          <style dangerouslySetInnerHTML={{__html: `
            @keyframes fall {
              0% { transform: translateY(-10vh) rotate(0deg); opacity: 1; }
              100% { transform: translateY(110vh) rotate(360deg); opacity: 0; }
            }
            .animate-fall { animation-name: fall; animation-timing-function: linear; }
          `}} />
        </div>
      )}

      {viewMode === 'SETUP' && (
        <div className="max-w-screen-md mx-auto animate-in fade-in slide-in-from-bottom-2 pb-24">
          <div className="fixed top-0 left-0 right-0 h-16 bg-panel/95 backdrop-blur-md border-b border-black/20 z-40 flex items-center justify-between px-4 max-w-screen-md mx-auto">
            <h1 className="text-2xl font-black text-black font-display"><ThemeIcon name="custom" /> Game Setup</h1>
            <button 
              onClick={handleStartOrResumeGame} 
              disabled={players.length === 0}
              className={`disabled:bg-black/10 disabled:text-black/40 px-5 h-10 rounded-none font-bold active:scale-95 transition-all flex items-center justify-center text-sm border ${isGameStarted ? 'bg-black text-white border-black' : 'bg-white text-black border-black/25'}`}
            >
              {isGameStarted ? <><ThemeIcon name="go" /> Resume Game</> : <><ThemeIcon name="start" /> Start Game</>}
            </button>
          </div>
          
          <div className="p-6 pt-[88px]">
            <div className="flex justify-between items-end mb-2 ml-1">
               <h2 className="text-sm font-bold text-black/55 uppercase tracking-widest">Select Game</h2>
            </div>
            
            <div className="flex gap-2 overflow-x-auto pb-4 mb-2 scrollbar-hide">
              {selectableGameProfiles.map(profile => (
                <button 
                  key={profile.name} 
                  onClick={() => applyProfileToSetup(profile)} 
                  className={`whitespace-nowrap px-5 py-2.5 rounded-none text-sm font-bold transition-all border ${activeGameName === profile.name ? 'bg-black text-white border-black' : 'bg-white text-black/70 border-black/20 hover:border-black'}`}
                >
                  {profile.name}
                </button>
              ))}
              <button 
                onClick={() => setIsCreatingGame(true)} 
                className="whitespace-nowrap px-4 py-2.5 rounded-none text-sm font-black uppercase tracking-[0.08em] text-white bg-black border border-black transition-colors hover:bg-white hover:text-black"
              >
                + New
              </button>
            </div>

            {!isCreatingGame && (
              <div className="flex items-center gap-2 mb-6">
                 {isEditingGameName ? (
                    <div className="flex w-full gap-2 animate-in slide-in-from-left-2">
                      <input type="text" value={editNameInput} onChange={e => setEditNameInput(e.target.value)} className="border-2 border-black/20 p-3 rounded-none flex-grow focus:outline-none focus:border-black bg-white font-bold text-black" autoFocus />
                      <button onClick={handleEditGameName} className="bg-black text-white px-5 rounded-none font-bold">Save</button>
                      <button onClick={() => setIsEditingGameName(false)} className="bg-white border border-black/20 px-4 rounded-none font-bold text-black"><ThemeIcon name="close" /></button>
                    </div>
                 ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-black text-black px-2">{activeGameName}</span>
                      <button onClick={() => { setEditNameInput(activeGameName); setIsEditingGameName(true); }} className="text-black/45 hover:text-black transition"><ThemeIcon name="edit" /></button>
                    </div>
                 )}
              </div>
            )}

            {isCreatingGame && (
              <div className="flex gap-2 mb-6 animate-in slide-in-from-top-2">
                <input type="text" value={newGameInput} onChange={e => setNewGameInput(e.target.value)} placeholder="e.g. Uno, Darts..." className="border-2 border-black/20 bg-white p-3 rounded-none flex-grow focus:outline-none focus:border-black font-bold text-black" autoFocus />
                <button onClick={handleCreateGame} className="bg-black text-white px-5 rounded-none font-bold">Add</button>
                <button onClick={() => setIsCreatingGame(false)} className="bg-white text-black border border-black/25 px-4 rounded-none font-bold"><ThemeIcon name="close" /></button>
              </div>
            )}

            <h2 className="text-sm font-bold text-black/55 uppercase tracking-widest mb-2 ml-1 mt-6">Game Rules</h2>
            <div className="bg-panel border border-black/20 rounded-none p-5 mb-8 space-y-4">
              <label className="text-xs font-bold text-black/55 uppercase tracking-widest block">Win Condition</label>
              <div className="grid grid-cols-2 border border-black/20 bg-white">
                <button onClick={() => setSessionWinCondition('HIGH')} className={`py-2.5 text-sm font-bold transition-all border-r border-black/20 ${currentWinCondition === 'HIGH' ? 'bg-black text-white' : 'text-black/70 hover:bg-black/5'}`}>High Score</button>
                <button onClick={() => setSessionWinCondition('LOW')} className={`py-2.5 text-sm font-bold transition-all ${currentWinCondition === 'LOW' ? 'bg-black text-white' : 'text-black/70 hover:bg-black/5'}`}>Low Score</button>
              </div>

              <div>
                <label className="text-xs font-bold text-black/55 uppercase tracking-widest block mb-3">End Condition</label>
                <div className="grid grid-cols-2 border border-black/20 bg-white mb-4">
                  <button onClick={() => setSettings({ ...settings, endMode: 'TARGET' })} className={`py-2 text-sm font-bold transition-all border-r border-black/20 ${(settings.endMode || 'TARGET') === 'TARGET' ? 'bg-black text-white' : 'text-black/70 hover:bg-black/5'}`}>Target Score</button>
                  <button onClick={() => setSettings({ ...settings, endMode: 'ROUNDS', scoreDirection: 'UP' })} className={`py-2 text-sm font-bold transition-all ${settings.endMode === 'ROUNDS' ? 'bg-black text-white' : 'text-black/70 hover:bg-black/5'}`}>Num of Rounds</button>
                </div>

                {(settings.endMode || 'TARGET') === 'TARGET' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 border border-black/20 bg-white mb-3">
                      <button onClick={() => setSettings({ ...settings, scoreDirection: 'UP' })} className={`py-2 text-sm font-bold transition-all border-r border-black/20 ${settings.scoreDirection === 'UP' ? 'bg-black text-white' : 'text-black/70 hover:bg-black/5'}`}>Count Up</button>
                      <button onClick={() => setSettings({ ...settings, scoreDirection: 'DOWN' })} className={`py-2 text-sm font-bold transition-all ${settings.scoreDirection === 'DOWN' ? 'bg-black text-white' : 'text-black/70 hover:bg-black/5'}`}>Count Down</button>
                    </div>
                    <input 
                      type="number" 
                      value={settings.target || ''} 
                      onChange={e => setSettings({ ...settings, target: parseInt(e.target.value) || 0 })} 
                      placeholder={settings.scoreDirection === 'UP' ? 'Target Score (Optional)' : 'Starting Score (e.g. 501)'}
                      className="w-full bg-white border border-black/20 rounded-none p-3 font-bold text-black outline-none focus:border-black"
                    />
                    {settings.target > 0 && (
                      <div>
                        <label className="text-xs font-bold text-black/55 uppercase tracking-widest block mb-2 mt-3">
                          {settings.scoreDirection === 'DOWN' ? 'When someone hits 0' : 'When someone hits the target'}
                        </label>
                        <div className="grid grid-cols-2 border border-black/20 bg-white">
                          <button onClick={() => setSettings({ ...settings, endTiming: 'FINISH_ROUND' })} className={`py-2 text-sm font-bold transition-all border-r border-black/20 ${(settings.endTiming || 'FINISH_ROUND') === 'FINISH_ROUND' ? 'bg-black text-white' : 'text-black/70 hover:bg-black/5'}`}>Finish the Round</button>
                          <button onClick={() => setSettings({ ...settings, endTiming: 'IMMEDIATE' })} className={`py-2 text-sm font-bold transition-all ${settings.endTiming === 'IMMEDIATE' ? 'bg-black text-white' : 'text-black/70 hover:bg-black/5'}`}>End Immediately</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {settings.endMode === 'ROUNDS' && (
                  <input 
                    type="number" 
                    value={settings.roundLimit || ''} 
                    onChange={e => setSettings({ ...settings, roundLimit: parseInt(e.target.value) || 0 })} 
                    placeholder="Number of Rounds"
                    className="w-full bg-white border border-black/20 rounded-none p-3 font-bold text-black outline-none focus:border-black"
                  />
                )}
              </div>
            </div>
            
            <PlayerSetupPanel
              rosterPlayers={allAvailablePlayers.filter(gp => gp && gp.id && !players.some(p => p && p.id === gp.id))}
              activePlayers={players.filter(p => p && p.id)}
              isLoading={false}
              formatName={(p) => p.isCloudUser ? formatFirstName(p.name) : p.name}
              onAddFromRoster={(gp) => setPlayers([...players.filter(p => p && p.id), gp])}
              onRemove={(id) => setPlayers(players.filter(p => p && p.id !== id))}
              onMove={movePlayer}
              onEmojiClick={setActiveEmojiPicker}
              onNewPlayerClick={() => setIsCreatingPlayer(true)}
              onClearSetup={clearSetup}
              createPlayerSlot={
                isCreatingPlayer ? (
                  <div className="flex gap-2 mb-6 animate-in slide-in-from-top-2">
                    <input type="text" value={newPlayerName} onChange={e => setNewPlayerName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addPlayer()} placeholder="Player Name..." className="border-2 border-black/20 bg-white p-3 rounded-none flex-grow focus:outline-none focus:border-black font-bold" autoFocus />
                    <button onClick={addPlayer} className="bg-black text-white px-5 rounded-none font-bold">Add</button>
                    <button onClick={() => setIsCreatingPlayer(false)} className="bg-muted text-black/60 px-4 rounded-none font-bold"><ThemeIcon name="close" /></button>
                  </div>
                ) : undefined
              }
            />
          </div>

          {activeEmojiPicker && (
            <div className="fixed inset-0 bg-black/45 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
              <div className="bg-panel border border-black/20 rounded-none p-6 shadow-2xl w-full max-w-sm animate-in zoom-in-95 duration-200">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-xl font-black text-black">Choose Emoji</h3>
                  <button onClick={() => setActiveEmojiPicker(null)} className="w-8 h-8 flex items-center justify-center bg-white border border-black/20 rounded-none text-black/70 hover:text-black active:scale-95 transition-all"><ThemeIcon name="close" /></button>
                </div>
                <PickerThemeNote />
                <div className="grid grid-cols-5 gap-3">
                  {EMOJIS.map(emoji => (
                    <button 
                      key={emoji} 
                      onClick={() => { updateEmoji(activeEmojiPicker, emoji); setActiveEmojiPicker(null); }}
                      className="text-3xl aspect-square flex items-center justify-center bg-white border border-black/20 hover:bg-black/5 rounded-none active:scale-90 transition-all"
                    >
                      <PickerIcon wingding={emoji} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {showSessionConflict && activeSession?.gameType && (
            <div className="fixed inset-0 z-[110] flex items-center justify-center p-6">
              <div className="absolute inset-0 bg-black/45 backdrop-blur-sm animate-in fade-in" onClick={() => setShowSessionConflict(false)} />
              <div className="relative w-full max-w-sm bg-white border border-black/20 rounded-none p-6 shadow-2xl animate-in zoom-in-95 duration-200">
                <h3 className="text-xl font-black mb-2 text-black">Active Game Found</h3>
                <p className="text-sm text-black/60 mb-6 leading-relaxed">
                  A {activeSession.gameType === 'yahtzee' ? 'Yahtzee' : 'Custom Game'} session is already in progress. Save and close it, or delete it before starting this game.
                </p>
                <div className="flex flex-col gap-3">
                  <button onClick={() => void resolveSessionConflict('save')} className="w-full bg-black text-white py-3 rounded-none font-bold shadow-sm active:scale-95 transition-all">
                    Save & Close
                  </button>
                  <button onClick={() => void resolveSessionConflict('delete')} className="w-full bg-danger/10 text-danger border border-danger/30 py-3 rounded-none font-bold active:scale-95 transition-all">
                    Delete & Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {viewMode !== 'SETUP' && (
        <div className="max-w-screen-md mx-auto">
          <div className="fixed top-0 left-0 right-0 h-16 bg-panel/95 backdrop-blur-md border-b border-black/20 z-50 flex items-center justify-between px-4 max-w-screen-md mx-auto">
            <div className="min-w-0 pr-4">
              <h1 className="text-2xl font-black text-black truncate font-display">{activeGameName}</h1>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-black/55 truncate">
                {customHeaderSubtitle}
              </p>
            </div>
            <button onClick={() => setViewMode('SETUP')} className="h-10 px-3 bg-white border border-black/20 text-black rounded-none flex items-center justify-center text-sm font-bold active:scale-95 transition">Game Setup</button>
          </div>

          <div className="pt-16 px-4 flex flex-col h-[100dvh] pb-[calc(84px+env(safe-area-inset-bottom))]">
            <div className="shrink-0 pt-2 pb-3">
              <div className="flex bg-white border border-black/20 p-1 rounded-none">
                <button onClick={() => setViewMode('GRID')} className={`flex-1 py-2 rounded-none text-sm font-bold transition-all ${viewMode === 'GRID' ? 'bg-black text-white' : 'text-black/60 hover:bg-black/5'}`}>Score Grid</button>
                <button onClick={() => setViewMode('GRAPH')} className={`flex-1 py-2 rounded-none text-sm font-bold transition-all ${viewMode === 'GRAPH' ? 'bg-black text-white' : 'text-black/60 hover:bg-black/5'}`}>Live Graph</button>
              </div>
            </div>

            {viewMode === 'GRID' && (
              <>
                {isFinalRound && (
                  <div className="shrink-0 mb-3 border border-black bg-black px-3 py-2 text-center text-sm font-black uppercase tracking-[0.12em] text-white">
                    Final round! Finish the round to settle it.
                  </div>
                )}
                <div className="min-h-0 bg-white border border-black/20 rounded-none overflow-auto overscroll-contain scrollbar-hide">
                    <table className="w-full table-fixed min-w-max border-collapse">
                      <colgroup>
                        <col className="w-16" />
                        {validPlayers.map((p) => (
                          <col key={`${p.id}-col`} className="w-28" />
                        ))}
                      </colgroup>
                      <thead>
                        <tr>
                          <th className="w-16 sticky left-0 top-0 z-40 bg-canvas border border-black/10 py-3 text-xs font-bold text-black/55 uppercase tracking-wider">
                            Rnd
                          </th>
                          {validPlayers.map((p) => (
                            <th key={p.id} className="w-28 sticky top-0 z-20 bg-white/95 border border-black/10 p-3">
                              <div className="flex flex-col items-center gap-1">
                                <div className="w-10 h-10 bg-canvas border border-black/20 rounded-none flex items-center justify-center text-xl overflow-hidden">
                                  {p.isCloudUser && p.photoURL && !p.useCustomEmoji ? (
                                    <Image src={p.photoURL} alt={p.name} width={40} height={40} unoptimized className="w-full h-full object-cover rounded-none" />
                                  ) : (
                                    <PlayerIcon player={p} />
                                  )}
                                </div>
                                <div className="text-[11px] font-black text-black uppercase tracking-wide truncate w-full text-center">
                                  {p.isCloudUser ? formatFirstName(p.name) : p.name.split(' ')[0]}
                                </div>
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                    
                    <tbody>
                      {rounds.map(round => (
                        <tr key={round.roundId} className="bg-white">
                          <td className="w-16 p-2 border border-black/10 align-middle bg-canvas sticky left-0 z-10">
                            <div className="flex items-center justify-between px-1">
                              <span className="text-black/65 font-bold ml-1">{round.roundId}</span>
                              <button onClick={e => { e.stopPropagation(); removeRound(round.roundId); }} className="text-black/35 hover:text-black px-1"><ThemeIcon name="close" /></button>
                            </div>
                          </td>
                          {validPlayers.map(p => {
                            const isSelected = activeCell?.roundId === round.roundId && activeCell?.playerId === p.id;
                            return (
                              <td 
                                key={p.id} 
                                onClick={() => handleCellTap(round.roundId, p.id)} 
                                className={`w-28 p-4 text-xl font-medium text-center border border-black/10 ${isSelected ? 'bg-black/5 ring-2 ring-black ring-inset' : 'active:bg-black/5'}`}
                              >
                                {round.scores[p.id] !== undefined ? round.scores[p.id] : <span className="text-black/25">-</span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-black text-white border-t border-black">
                      <tr>
                        <td className="w-16 p-4 font-bold border-r border-white/10 text-xs uppercase text-white/60 text-center sticky left-0 bottom-0 z-30 bg-black">Tot</td>
                        {validPlayers.map((p) => {
                          const total = calculateTotal(p.id);
                          const isWinner = isRoundComplete && leadingScore !== null && total === leadingScore;
                          return (
                            <td key={p.id} className={`w-28 p-4 font-black text-xl text-center sticky bottom-0 z-20 bg-black ${isWinner ? 'text-white' : ''}`}>
                              {total}
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot></table>
                </div>

                <div className="shrink-0 mt-3 rounded-none border border-black/20 bg-canvas p-3">
                    <div className="flex flex-row gap-2">
                      {isGameOver ? (
                        <button
                          onClick={handleStartNewGame}
                          className="flex-1 bg-black text-white p-4 rounded-none font-black transition-colors"
                        >
                          <ThemeIcon name="restart" /> Start New
                        </button>
                      ) : (
                        <button onClick={addRound} className="flex-1 bg-white border-2 border-black/20 p-3.5 rounded-none font-bold active:bg-black/5 transition-colors">
                          + Round
                        </button>
                      )}
                      {isGameOver && (
                        <button
                          onClick={handleShare}
                          className="bg-white border border-black/20 text-black p-4 rounded-none font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                        >
                          <ThemeIcon name="share" /> Share
                        </button>
                      )}
                      <button
                        onClick={handleSaveAndClose}
                        className={`flex-1 p-4 rounded-none font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] bg-black text-white`}
                      >
                        Finish & Close
                      </button>
                    </div>
                </div>
              </>
            )}

            {viewMode === 'GRAPH' && (
              <div className="animate-in fade-in flex-1 min-h-0">
                <ScoreGraph
                  roundCount={Math.max(rounds.length, 1)}
                  series={players.map((p, index) => {
                    const isCountDown = settings.endMode !== 'ROUNDS' && settings.scoreDirection === 'DOWN';
                    let runningTotal = isCountDown ? settings.target : 0;
                    const points = [runningTotal];
                    rounds.forEach(r => {
                      runningTotal += isCountDown ? -(r.scores[p.id] || 0) : (r.scores[p.id] || 0);
                      points.push(runningTotal);
                    });
                    return {
                      id: p.id,
                      name: p.isCloudUser ? formatFirstName(p.name) : p.name.split(' ')[0] || p.name,
                      color: graphLineStyles[index]?.stroke || 'var(--series-1)',
                      strokeWidth: graphLineStyles[index]?.strokeWidth || 3,
                      strokeDasharray: graphLineStyles[index]?.strokeDasharray || '',
                      finalScore: runningTotal,
                      points
                    };
                  })}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <ScoreEntrySheet
        open={!!(activeCell && viewMode === 'GRID')}
        onClose={() => { setActiveCell(null); setInputValue('0'); }}
        title={
          activeCell
            ? `${(() => { const p = players.find(pl => pl.id === activeCell.playerId); return p ? (p.isCloudUser ? formatFirstName(p.name) : p.name) : 'Player'; })()} • Round ${activeCell.roundId}`
            : ''
        }
        displayValue={inputValue}
        onSubmit={submitScore}
        onClearCell={activeCellHasScore ? clearActiveCell : undefined}
      >
        <div className="grid grid-cols-3 gap-2 mb-3">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
            <button
              key={num}
              onClick={() => setInputValue(p => p === '0' ? num.toString() : p === '-' ? '-' + num : p + num)}
              className="border border-black/20 bg-white py-3 text-xl font-black transition-colors active:bg-black active:text-white"
            >
              {num}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => setInputValue(p => p === '0' ? '-' : p === '-' ? '0' : p.startsWith('-') ? p.substring(1) : '-' + p)}
            className="border border-black/20 bg-muted py-3 text-lg font-black text-black transition-colors active:bg-black active:text-white"
          >
            +/-
          </button>
          <button
            onClick={() => setInputValue(p => p === '0' || p === '-' ? p : p + '0')}
            className="border border-black/20 bg-white py-3 text-xl font-black transition-colors active:bg-black active:text-white"
          >
            0
          </button>
          <button
            onClick={() => setInputValue(p => p.slice(0, -1) || '0')}
            className="border border-black/20 bg-muted py-3 text-xl font-black text-black transition-colors active:bg-black active:text-white"
          >
            <ThemeIcon name="backspace" />
          </button>
        </div>
      </ScoreEntrySheet>
    </main>
  );
}