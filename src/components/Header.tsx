import React from 'react';
import { BookOpen, PlusCircle, Settings, Volume2, Sparkles, BookMarked } from 'lucide-react';
import { ViewMode, VoiceOption } from '../types';

interface HeaderProps {
  currentView: ViewMode;
  onViewChange: (view: ViewMode) => void;
  onOpenVoiceSettings: () => void;
  selectedVoice: VoiceOption | null;
  storiesCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onViewChange,
  onOpenVoiceSettings,
  selectedVoice,
  storiesCount,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-stone-50/95 backdrop-blur border-b border-stone-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo & App Title */}
        <div
          onClick={() => onViewChange('library')}
          className="flex items-center gap-3 cursor-pointer group"
          id="app-logo-brand"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-600 to-amber-600 flex items-center justify-center text-white shadow-sm shadow-red-200 group-hover:scale-105 transition-transform">
            <span className="font-chinese font-bold text-lg">语</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-stone-900 tracking-tight flex items-center gap-1.5">
                <span>Storie Cinesi</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold uppercase tracking-wider">
                  Ruby Pinyin
                </span>
              </h1>
            </div>
            <p className="text-xs text-stone-500 hidden sm:block">
              Racconti illustrati con pinyin e sintesi vocale
            </p>
          </div>
        </div>

        {/* View Navigation Switcher */}
        <div className="flex items-center gap-1.5 bg-stone-200/70 p-1 rounded-xl" id="nav-mode-switcher">
          <button
            id="nav-btn-library"
            onClick={() => onViewChange('library')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-all ${
              currentView === 'library'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/50'
            }`}
          >
            <BookMarked className="w-4 h-4 text-amber-700" />
            <span>Libreria</span>
            <span className="hidden sm:inline-block ml-1 text-xs px-1.5 py-0.2 bg-stone-100 text-stone-600 rounded-full font-semibold">
              {storiesCount}
            </span>
          </button>

          <button
            id="nav-btn-editor"
            onClick={() => onViewChange('editor')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-all ${
              currentView === 'editor'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/50'
            }`}
          >
            <PlusCircle className="w-4 h-4 text-red-600" />
            <span>Crea Storia</span>
          </button>
        </div>

        {/* Voice & Audio Controls Button */}
        <div className="flex items-center gap-2">
          <button
            id="btn-voice-settings"
            onClick={onOpenVoiceSettings}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 text-xs sm:text-sm font-medium transition-colors shadow-xs"
            title="Impostazioni voce e audio"
          >
            <Volume2 className="w-4 h-4 text-red-600" />
            <span className="hidden md:inline max-w-[130px] truncate text-stone-700">
              {selectedVoice ? selectedVoice.name.replace(/(Google|Microsoft|Apple)\s*/i, '') : 'Voci Google'}
            </span>
            {selectedVoice?.isGoogle && (
              <span className="hidden lg:inline text-[10px] bg-red-50 text-red-700 font-semibold px-1.5 py-0.5 rounded border border-red-200">
                Google
              </span>
            )}
            <Settings className="w-3.5 h-3.5 text-stone-400" />
          </button>
        </div>
      </div>
    </header>
  );
};
