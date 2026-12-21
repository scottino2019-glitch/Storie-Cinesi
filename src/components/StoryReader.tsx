import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Type,
  Palette,
  Download,
  BookOpen,
  List,
  Sparkles,
  Settings,
  HelpCircle,
  Trash2,
  Music,
} from 'lucide-react';
import { Story, DisplaySettings, AudioSettings, VoiceOption } from '../types';
import { RubyDisplay } from './RubyDisplay';
import {
  speakWebSpeech,
  speakSingleCharacter,
  stopSpeech,
  speakGoogleCloudTTS,
  playCustomAudio,
  setActiveAudioRate,
  seekActiveAudio,
} from '../utils/speech';
import { resolvePageAudioSrc, hasCustomAudio } from '../utils/audioStorage';

interface StoryReaderProps {
  story: Story;
  onBack: () => void;
  onEdit: (story: Story) => void;
  onDelete?: (story: Story) => void;
  onExport: (story: Story) => void;
  voices: VoiceOption[];
  audioSettings: AudioSettings;
  onUpdateAudioSettings: (settings: AudioSettings) => void;
  onOpenVoiceSettings: () => void;
}

export const StoryReader: React.FC<StoryReaderProps> = ({
  story,
  onBack,
  onEdit,
  onDelete,
  onExport,
  voices,
  audioSettings,
  onUpdateAudioSettings,
  onOpenVoiceSettings,
}) => {
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [viewLayout, setViewLayout] = useState<'paged' | 'continuous'>('paged');
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [activeCharIndex, setActiveCharIndex] = useState<number | null>(null);
  const [audioProgress, setAudioProgress] = useState<{ currentTime: number; duration: number }>({
    currentTime: 0,
    duration: 0,
  });
  const [activeAudioError, setActiveAudioError] = useState<string | null>(null);
  const autoAdvanceRef = useRef(autoAdvance);
  autoAdvanceRef.current = autoAdvance;

  // Reader display preferences
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>({
    showPinyin: true,
    pinyinColor: 'vermilion',
    characterSize: 'large',
    fontFamily: 'serif',
    showTranslation: true,
    blurTranslation: false,
  });

  const [revealedTranslations, setRevealedTranslations] = useState<Record<string, boolean>>({});

  const currentPage = story.pages[currentPageIndex] || story.pages[0];
  const currentHasMp3 = hasCustomAudio(currentPage);

  const formatTime = (sec: number) => {
    if (!isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Stop audio when unmounting
  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  // Reset progress when changing page
  useEffect(() => {
    setAudioProgress({ currentTime: 0, duration: 0 });
    setActiveAudioError(null);
  }, [currentPageIndex]);

  const handlePlayPage = async (pageIndexToPlay: number, shouldAdvance = false) => {
    const page = story.pages[pageIndexToPlay];
    if (!page) return;

    stopSpeech();
    setIsPlaying(true);
    setActiveCharIndex(null);
    setActiveAudioError(null);
    setAudioProgress({ currentTime: 0, duration: 0 });

    const onComplete = () => {
      setIsPlaying(false);
      setActiveCharIndex(null);
      setAudioProgress((prev) => ({ ...prev, currentTime: 0 }));

      if (shouldAdvance && autoAdvanceRef.current && pageIndexToPlay < story.pages.length - 1) {
        setCurrentPageIndex(pageIndexToPlay + 1);
        // Small pause between scenes
        setTimeout(() => {
          if (autoAdvanceRef.current) {
            handlePlayPage(pageIndexToPlay + 1, true);
          }
        }, 900);
      }
    };

    // Priority 1: Custom MP3 uploaded locally (IndexedDB) or linked via URL
    if (hasCustomAudio(page)) {
      const src = await resolvePageAudioSrc(page);
      if (src) {
        playCustomAudio(
          src,
          { rate: audioSettings.rate },
          {
            onTimeUpdate: (currentTime, duration) => {
              setAudioProgress({ currentTime, duration });
            },
            onEnd: onComplete,
            onError: () => {
              setIsPlaying(false);
              setActiveAudioError('Impossibile riprodurre l’audio MP3 di questa scena.');
            },
          }
        );
        return;
      } else {
        setActiveAudioError('File MP3 locale non trovato. Ricaricalo nell’editor.');
      }
    }

    // Priority 2: Google Cloud TTS if configured
    if (audioSettings.useGoogleCloud && audioSettings.googleApiKey) {
      speakGoogleCloudTTS(
        page.chineseText,
        audioSettings.googleApiKey,
        audioSettings.voiceURI,
        audioSettings.rate,
        {
          onEnd: onComplete,
          onError: () => {
            setIsPlaying(false);
            setActiveCharIndex(null);
          },
        }
      );
    } else {
      // Priority 3: Browser Web Speech API
      speakWebSpeech(
        page.chineseText,
        {
          voiceURI: audioSettings.voiceURI,
          rate: audioSettings.rate,
          pitch: audioSettings.pitch,
        },
        {
          onEnd: onComplete,
          onError: () => {
            setIsPlaying(false);
            setActiveCharIndex(null);
          },
          onBoundary: (charIdx) => {
            setActiveCharIndex(charIdx);
          },
        }
      );
    }
  };

  const togglePlay = () => {
    if (isPlaying) {
      stopSpeech();
      setIsPlaying(false);
      setActiveCharIndex(null);
      setAudioProgress((prev) => ({ ...prev, currentTime: 0 }));
    } else {
      handlePlayPage(currentPageIndex, autoAdvance);
    }
  };

  const handleCharClick = (char: string) => {
    speakSingleCharacter(char, audioSettings.voiceURI);
  };

  const handleNextPage = () => {
    if (currentPageIndex < story.pages.length - 1) {
      stopSpeech();
      setIsPlaying(false);
      setCurrentPageIndex((prev) => prev + 1);
    }
  };

  const handlePrevPage = () => {
    if (currentPageIndex > 0) {
      stopSpeech();
      setIsPlaying(false);
      setCurrentPageIndex((prev) => prev - 1);
    }
  };

  const toggleTranslationReveal = (pageId: string) => {
    setRevealedTranslations((prev) => ({
      ...prev,
      [pageId]: !prev[pageId],
    }));
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col justify-between max-w-5xl mx-auto px-3 sm:px-6 py-4 pb-28">
      {/* Top Navigation & Controls Toolbar */}
      <div className="space-y-3 mb-5">
        {/* Back and Title Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 sm:p-4 rounded-2xl border border-stone-200/90 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                stopSpeech();
                onBack();
              }}
              className="p-2 rounded-xl text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors flex items-center gap-1.5 text-xs font-semibold"
              title="Torna alla libreria"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Libreria</span>
            </button>

            <div className="h-4 w-px bg-stone-200 hidden sm:block" />

            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-chinese font-bold text-xl sm:text-2xl text-stone-900 leading-tight">
                  {story.title}
                </h2>
                {story.level && (
                  <span className="text-[10px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-semibold hidden md:inline-block">
                    {story.level}
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 italic">
                {story.titleTranslation}
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => onExport(story)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors"
              title="Esporta Libro Interattivo con Audio per sfogliare, ascoltare offline o stampare"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Esporta Libro con Audio</span>
            </button>

            <button
              onClick={() => onEdit(story)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-700 bg-white hover:bg-stone-100 rounded-xl border border-stone-200 transition-colors"
            >
              <span>Modifica</span>
            </button>

            {onDelete && (
              <button
                onClick={() => onDelete(story)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors"
                title="Elimina questa storia"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Elimina</span>
              </button>
            )}
          </div>
        </div>

        {/* Display Settings Toolbar */}
        <div className="bg-stone-100/70 p-2.5 rounded-xl border border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Pinyin options */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-stone-500 uppercase tracking-wider text-[11px] mr-1">
              Pinyin:
            </span>

            {/* Toggle show/hide */}
            <button
              onClick={() =>
                setDisplaySettings((s) => ({ ...s, showPinyin: !s.showPinyin }))
              }
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition-all ${
                displaySettings.showPinyin
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'bg-white text-stone-700 border border-stone-200'
              }`}
            >
              {displaySettings.showPinyin ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>{displaySettings.showPinyin ? 'Mostra' : 'Nascondi'}</span>
            </button>

            {/* Pinyin colors */}
            {displaySettings.showPinyin && (
              <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-stone-200">
                {(['vermilion', 'blue', 'neutral', 'green'] as const).map((color) => {
                  const bgColors = {
                    vermilion: 'bg-red-600',
                    blue: 'bg-blue-600',
                    neutral: 'bg-stone-600',
                    green: 'bg-emerald-600',
                  };
                  return (
                    <button
                      key={color}
                      onClick={() =>
                        setDisplaySettings((s) => ({ ...s, pinyinColor: color }))
                      }
                      title={`Colore pinyin: ${color}`}
                      className={`w-4 h-4 rounded-full ${bgColors[color]} transition-transform ${
                        displaySettings.pinyinColor === color
                          ? 'ring-2 ring-stone-900 scale-110'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    />
                  );
                })}
              </div>
            )}

            {/* Character Size */}
            <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-stone-200 ml-1">
              {(['medium', 'large', 'xlarge'] as const).map((size) => (
                <button
                  key={size}
                  onClick={() =>
                    setDisplaySettings((s) => ({ ...s, characterSize: size }))
                  }
                  className={`px-2 py-0.5 rounded font-medium text-[11px] ${
                    displaySettings.characterSize === size
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {size === 'medium' ? 'Normale' : size === 'large' ? 'Grande' : 'Maxi'}
                </button>
              ))}
            </div>

            {/* Font style */}
            <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-stone-200">
              <button
                onClick={() =>
                  setDisplaySettings((s) => ({ ...s, fontFamily: 'serif' }))
                }
                className={`px-2 py-0.5 rounded font-medium text-[11px] font-chinese ${
                  displaySettings.fontFamily === 'serif'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600'
                }`}
                title="Carattere Calligrafico Songti/Kaiti"
              >
                Serif 宋体
              </button>
              <button
                onClick={() =>
                  setDisplaySettings((s) => ({ ...s, fontFamily: 'sans' }))
                }
                className={`px-2 py-0.5 rounded font-medium text-[11px] font-chinese-sans ${
                  displaySettings.fontFamily === 'sans'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600'
                }`}
                title="Carattere Moderno Heiti"
              >
                Sans 黑体
              </button>
            </div>
          </div>

          {/* Translation and layout toggles */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-stone-500 uppercase tracking-wider text-[11px] mr-1">
              Traduzione:
            </span>
            <button
              onClick={() =>
                setDisplaySettings((s) => ({
                  ...s,
                  showTranslation: !s.showTranslation,
                }))
              }
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                displaySettings.showTranslation
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white text-stone-700 border border-stone-200'
              }`}
            >
              {displaySettings.showTranslation ? 'Visibile' : 'Nascosta'}
            </button>

            {displaySettings.showTranslation && (
              <button
                onClick={() =>
                  setDisplaySettings((s) => ({
                    ...s,
                    blurTranslation: !s.blurTranslation,
                  }))
                }
                className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-all ${
                  displaySettings.blurTranslation
                    ? 'bg-stone-800 text-white border-stone-800'
                    : 'bg-white text-stone-700 border-stone-200'
                }`}
                title="Sfoca traduzione per indovinare prima di leggere"
              >
                {displaySettings.blurTranslation ? 'Sfocata (Test)' : 'Nitida'}
              </button>
            )}

            {/* Layout toggle (Paged / Continuous) */}
            <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-stone-200 ml-2">
              <button
                onClick={() => setViewLayout('paged')}
                className={`px-2 py-0.5 rounded font-medium text-[11px] flex items-center gap-1 ${
                  viewLayout === 'paged'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600'
                }`}
              >
                <BookOpen className="w-3 h-3" />
                <span>Pagine</span>
              </button>
              <button
                onClick={() => setViewLayout('continuous')}
                className={`px-2 py-0.5 rounded font-medium text-[11px] flex items-center gap-1 ${
                  viewLayout === 'continuous'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600'
                }`}
              >
                <List className="w-3 h-3" />
                <span>Tutto</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tip helper */}
      <div className="mb-4 flex items-center justify-between px-2 text-xs text-stone-500">
        <span className="flex items-center gap-1.5">
          <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
          <span>Fai clic su un singolo carattere cinese per ascoltarne la pronuncia immediata.</span>
        </span>
        {viewLayout === 'paged' && (
          <span className="font-semibold text-stone-700">
            Scena {currentPageIndex + 1} di {story.pages.length}
          </span>
        )}
      </div>

      {/* Main Reading Canvas */}
      {viewLayout === 'paged' ? (
        /* Paged View Mode */
        <div className="bg-white rounded-3xl border border-stone-200/90 shadow-sm overflow-hidden flex flex-col flex-1">
          {/* Illustration image if available */}
          {currentPage.imageUrl && (
            <div className="w-full h-64 sm:h-80 md:h-96 relative bg-stone-100 overflow-hidden border-b border-stone-200">
              <img
                src={currentPage.imageUrl}
                alt={`Scena ${currentPageIndex + 1}`}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = 'none';
                }}
              />
              <div className="absolute top-3 left-3 bg-stone-900/70 backdrop-blur-xs text-white text-xs font-semibold px-2.5 py-1 rounded-full">
                Scena {currentPageIndex + 1}
              </div>
            </div>
          )}

          {/* Reading Text Content */}
          <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
            <div>
              {/* Chinese text with Ruby Pinyin */}
              <div className="p-4 sm:p-6 bg-amber-50/20 rounded-2xl border border-amber-100/60 mb-6">
                <RubyDisplay
                  text={currentPage.chineseText}
                  manualPinyin={currentPage.manualPinyin}
                  settings={displaySettings}
                  activeCharIndex={isPlaying ? activeCharIndex : null}
                  onCharClick={handleCharClick}
                />
              </div>

              {/* Translation */}
              {displaySettings.showTranslation && currentPage.translation && (
                <div
                  onClick={() =>
                    displaySettings.blurTranslation &&
                    toggleTranslationReveal(currentPage.id)
                  }
                  className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-default ${
                    displaySettings.blurTranslation &&
                    !revealedTranslations[currentPage.id]
                      ? 'bg-stone-100 border-dashed border-stone-300 hover:bg-amber-50/50 cursor-pointer'
                      : 'bg-amber-50/60 border-amber-200/70 text-stone-800'
                  }`}
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-800/80 mb-1 flex items-center justify-between">
                    <span>Traduzione italiana</span>
                    {displaySettings.blurTranslation && (
                      <span className="text-[11px] font-normal text-stone-500 italic">
                        {revealedTranslations[currentPage.id]
                          ? 'Clicca per nascondere'
                          : 'Clicca per scoprire'}
                      </span>
                    )}
                  </div>

                  <p
                    className={`text-base sm:text-lg leading-relaxed text-stone-700 transition-all ${
                      displaySettings.blurTranslation &&
                      !revealedTranslations[currentPage.id]
                        ? 'blur-sm select-none opacity-40'
                        : ''
                    }`}
                  >
                    {currentPage.translation}
                  </p>
                </div>
              )}

              {/* Vocabulary Notes */}
              {currentPage.notes && (
                <div className="mt-4 p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs text-stone-600">
                  <span className="font-bold text-stone-800 mr-2">Vocabolario:</span>
                  {currentPage.notes}
                </div>
              )}
            </div>

            {/* Page Navigation Buttons */}
            <div className="flex items-center justify-between pt-6 mt-6 border-t border-stone-100">
              <button
                onClick={handlePrevPage}
                disabled={currentPageIndex === 0}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Precedente</span>
              </button>

              <div className="flex items-center gap-1">
                {story.pages.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      stopSpeech();
                      setIsPlaying(false);
                      setCurrentPageIndex(idx);
                    }}
                    className={`h-2 rounded-full transition-all ${
                      currentPageIndex === idx
                        ? 'w-6 bg-red-600'
                        : 'w-2 bg-stone-200 hover:bg-stone-300'
                    }`}
                    title={`Vai a scena ${idx + 1}`}
                  />
                ))}
              </div>

              <button
                onClick={handleNextPage}
                disabled={currentPageIndex === story.pages.length - 1}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all"
              >
                <span>Successiva</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Continuous Mode (All scenes in one continuous scrollable book) */
        <div className="space-y-8">
          {story.pages.map((page, idx) => (
            <div
              key={page.id}
              className="bg-white rounded-3xl border border-stone-200/90 shadow-xs overflow-hidden"
            >
              <div className="px-6 py-3 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Scena {idx + 1}
                  </span>
                  {hasCustomAudio(page) && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                      <Music className="w-2.5 h-2.5" />
                      MP3
                    </span>
                  )}
                </div>
                <button
                  onClick={() => handlePlayPage(idx, false)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    hasCustomAudio(page)
                      ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border-emerald-200'
                      : 'bg-red-50 text-red-700 hover:bg-red-100 border-red-200'
                  }`}
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>{hasCustomAudio(page) ? 'Ascolta MP3' : 'Ascolta questa scena'}</span>
                </button>
              </div>

              {page.imageUrl && (
                <div className="w-full max-h-80 overflow-hidden bg-stone-100">
                  <img
                    src={page.imageUrl}
                    alt={`Scena ${idx + 1}`}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
              )}

              <div className="p-6 sm:p-8">
                <div className="p-4 sm:p-5 bg-amber-50/20 rounded-2xl border border-amber-100/60 mb-5">
                  <RubyDisplay
                    text={page.chineseText}
                    manualPinyin={page.manualPinyin}
                    settings={displaySettings}
                    onCharClick={handleCharClick}
                  />
                </div>

                {displaySettings.showTranslation && page.translation && (
                  <div
                    onClick={() =>
                      displaySettings.blurTranslation &&
                      toggleTranslationReveal(page.id)
                    }
                    className={`p-4 rounded-xl border transition-all ${
                      displaySettings.blurTranslation &&
                      !revealedTranslations[page.id]
                        ? 'bg-stone-100 border-dashed border-stone-300 hover:bg-amber-50 cursor-pointer'
                        : 'bg-amber-50/60 border-amber-200/60'
                    }`}
                  >
                    <p
                      className={`text-stone-700 leading-relaxed ${
                        displaySettings.blurTranslation &&
                        !revealedTranslations[page.id]
                          ? 'blur-sm select-none opacity-40'
                          : ''
                      }`}
                    >
                      {page.translation}
                    </p>
                  </div>
                )}

                {/* Vocabulary Notes */}
                {page.notes && (
                  <div className="mt-3 p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs text-stone-600">
                    <span className="font-bold text-stone-800 mr-2">Vocabolario &amp; Note:</span>
                    {page.notes}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sticky Bottom Audio Player Bar */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[95%] max-w-3xl z-40 bg-stone-900/95 text-white backdrop-blur-md px-4 py-3 rounded-2xl shadow-xl border border-stone-800 space-y-2">
        {currentHasMp3 && isPlaying && audioProgress.duration > 0 && (
          <div className="flex items-center gap-2.5 text-[10px] text-stone-300 font-mono">
            <span>{formatTime(audioProgress.currentTime)}</span>
            <input
              type="range"
              min={0}
              max={audioProgress.duration}
              step={0.1}
              value={audioProgress.currentTime}
              onChange={(e) => {
                const next = parseFloat(e.target.value);
                seekActiveAudio(next);
                setAudioProgress((prev) => ({ ...prev, currentTime: next }));
              }}
              className="flex-1 h-1.5 accent-emerald-400 cursor-pointer"
            />
            <span>{formatTime(audioProgress.duration)}</span>
          </div>
        )}

        {activeAudioError && (
          <p className="text-[11px] text-red-300 font-medium px-1">{activeAudioError}</p>
        )}

        <div className="flex items-center justify-between gap-3">
          {/* Play / Pause / Replay Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={togglePlay}
              id="reader-play-button"
              className={`p-3 active:scale-95 text-white rounded-xl shadow-sm transition-all ${
                currentHasMp3
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : 'bg-red-600 hover:bg-red-500'
              }`}
              title={isPlaying ? 'Pausa' : currentHasMp3 ? 'Riproduci MP3' : 'Riproduci audio'}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              onClick={() => {
                stopSpeech();
                handlePlayPage(currentPageIndex, false);
              }}
              className="p-2 text-stone-300 hover:text-white hover:bg-stone-800 rounded-lg transition-colors"
              title="Ricomincia questa scena"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <div className="hidden sm:block">
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <span>
                  {isPlaying
                    ? currentHasMp3
                      ? 'Riproduzione MP3'
                      : 'Ascolto in corso'
                    : currentHasMp3
                    ? 'MP3 pronto'
                    : 'Audio pronto'}
                </span>
                {isPlaying && (
                  <span
                    className={`w-2 h-2 rounded-full animate-ping ${
                      currentHasMp3 ? 'bg-emerald-400' : 'bg-red-500'
                    }`}
                  />
                )}
              </div>
              <div className="text-[11px] text-stone-400 flex items-center gap-1.5">
                <span>
                  Scena {currentPageIndex + 1} di {story.pages.length}
                </span>
                {currentHasMp3 && currentPage.audioFileName && (
                  <span className="truncate max-w-[140px] text-emerald-300">
                    • {currentPage.audioFileName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Speed & Auto Advance */}
          <div className="flex items-center gap-2">
            {/* Speed Presets */}
            <div className="flex items-center bg-stone-800 p-0.5 rounded-lg text-xs font-semibold">
              {[0.7, 1.0, 1.25].map((rate) => (
                <button
                  key={rate}
                  onClick={() => {
                    onUpdateAudioSettings({ ...audioSettings, rate });
                    setActiveAudioRate(rate);
                  }}
                  className={`px-2 py-1 rounded transition-all ${
                    audioSettings.rate === rate
                      ? currentHasMp3
                        ? 'bg-emerald-600 text-white'
                        : 'bg-red-600 text-white'
                      : 'text-stone-300 hover:text-white'
                  }`}
                  title={`Velocità ${rate}x`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            {/* Auto advance toggle */}
            <button
              onClick={() => setAutoAdvance(!autoAdvance)}
              className={`hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                autoAdvance
                  ? 'bg-red-950/70 border-red-500 text-red-300'
                  : 'border-stone-700 text-stone-400 hover:text-stone-200'
              }`}
              title="Riproduci automaticamente tutte le scene in sequenza"
            >
              <Sparkles className="w-3 h-3" />
              <span>Tutte le scene</span>
            </button>

            {/* Voice Selector button */}
            <button
              onClick={onOpenVoiceSettings}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs font-medium text-stone-200 transition-colors"
              title="Cambia voce Google"
            >
              <Volume2 className="w-3.5 h-3.5 text-red-400" />
              <span className="hidden lg:inline text-stone-300 max-w-[120px] truncate">
                {audioSettings.useGoogleCloud ? 'Google Cloud' : 'Voce Google'}
              </span>
              <Settings className="w-3 h-3 text-stone-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
