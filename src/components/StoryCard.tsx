import React, { useState } from 'react';
import { Play, BookOpen, Edit, Trash2, Download, Copy, Eye, MoreVertical, Music } from 'lucide-react';
import { Story, DisplaySettings, VoiceOption } from '../types';
import { RubyDisplay } from './RubyDisplay';
import { speakSingleCharacter, speakWebSpeech, stopSpeech } from '../utils/speech';
import { hasCustomAudio } from '../utils/audioStorage';

interface StoryCardProps {
  story: Story;
  onRead: (story: Story) => void;
  onEdit: (story: Story) => void;
  onDelete: (story: Story) => void;
  onDuplicate: (story: Story) => void;
  onExport: (story: Story) => void;
  voiceURI?: string;
  rate?: number;
}

export const StoryCard: React.FC<StoryCardProps> = ({
  story,
  onRead,
  onEdit,
  onDelete,
  onDuplicate,
  onExport,
  voiceURI,
  rate = 1.0,
}) => {
  const [isPlayingTitle, setIsPlayingTitle] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const defaultDisplaySettings: DisplaySettings = {
    showPinyin: true,
    pinyinColor: 'vermilion',
    characterSize: 'medium',
    fontFamily: 'serif',
    showTranslation: true,
    blurTranslation: false,
  };

  const handlePlayTitle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPlayingTitle) {
      stopSpeech();
      setIsPlayingTitle(false);
      return;
    }

    setIsPlayingTitle(true);
    speakWebSpeech(
      story.title,
      { voiceURI, rate },
      {
        onEnd: () => setIsPlayingTitle(false),
        onError: () => setIsPlayingTitle(false),
      }
    );
  };

  return (
    <div
      className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden shadow-xs hover:shadow-md transition-all duration-200 flex flex-col group relative"
      id={`story-card-${story.id}`}
    >
      {/* Cover Image */}
      <div
        onClick={() => onRead(story)}
        className="relative h-44 sm:h-48 overflow-hidden bg-stone-100 cursor-pointer"
      >
        {story.coverImage ? (
          <img
            src={story.coverImage}
            alt={story.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            onError={(e) => {
              (e.currentTarget as HTMLElement).style.display = 'none';
            }}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-100/70 to-red-50 text-stone-700">
            <span className="font-chinese text-5xl opacity-40 font-bold">书</span>
            <span className="text-xs mt-2 text-stone-500 font-medium">Storia illustrata</span>
          </div>
        )}

        {/* Level badge */}
        {story.level && (
          <div className="absolute top-3 left-3 bg-stone-900/75 backdrop-blur-xs text-white text-[11px] font-medium px-2.5 py-1 rounded-full shadow-xs">
            {story.level}
          </div>
        )}

        {/* Page count & MP3 badges */}
        <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
          <div className="bg-white/90 backdrop-blur-xs text-stone-800 text-[11px] font-semibold px-2 py-0.5 rounded-md shadow-xs">
            {story.pages.length} {story.pages.length === 1 ? 'scena' : 'scene'}
          </div>
          {story.pages.some((p) => hasCustomAudio(p)) && (
            <div className="bg-emerald-600/95 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs flex items-center gap-1">
              <Music className="w-2.5 h-2.5" />
              <span>MP3</span>
            </div>
          )}
        </div>

        {/* Quick Play Audio Button */}
        <button
          onClick={handlePlayTitle}
          title="Ascolta titolo"
          className={`absolute bottom-3 right-3 p-2.5 rounded-full shadow-md backdrop-blur transition-all ${
            isPlayingTitle
              ? 'bg-red-600 text-white scale-110'
              : 'bg-white/95 text-stone-800 hover:bg-red-600 hover:text-white'
          }`}
        >
          <Play className={`w-4 h-4 ${isPlayingTitle ? 'animate-pulse fill-current' : 'fill-current'}`} />
        </button>
      </div>

      {/* Card Content */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Chinese Title with Ruby Pinyin */}
          <div className="mb-2">
            <RubyDisplay
              text={story.title}
              manualPinyin={story.titlePinyin}
              settings={defaultDisplaySettings}
              onCharClick={(char) => speakSingleCharacter(char, voiceURI)}
              className="text-xl font-bold tracking-tight"
            />
          </div>

          {/* Italian Translation */}
          <p className="text-stone-600 text-sm font-medium line-clamp-2 italic mb-3">
            {story.titleTranslation || 'Senza traduzione'}
          </p>
        </div>

        {/* Card Footer Actions */}
        <div className="pt-3 border-t border-stone-100 flex items-center justify-between mt-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onRead(story)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Leggi</span>
            </button>

            <button
              onClick={() => onEdit(story)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-medium rounded-xl transition-colors"
            >
              <Edit className="w-3.5 h-3.5 text-stone-500" />
              <span>Modifica</span>
            </button>
          </div>

          {/* Context menu toggle */}
          <div className="relative">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition-colors"
              title="Altre opzioni"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {showMenu && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowMenu(false)}
                />
                <div className="absolute right-0 bottom-full mb-1 w-44 bg-white rounded-xl shadow-lg border border-stone-200 py-1.5 z-30 text-xs text-stone-700">
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      onExport(story);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-stone-50 flex items-center gap-2 font-medium"
                  >
                    <Download className="w-3.5 h-3.5 text-stone-500" />
                    <span>Esporta Libro con Audio (.html)</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowMenu(false);
                      onDuplicate(story);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-stone-50 flex items-center gap-2"
                  >
                    <Copy className="w-3.5 h-3.5 text-stone-500" />
                    <span>Duplica storia</span>
                  </button>

                  <div className="border-t border-stone-100 my-1" />

                  <button
                    onClick={() => {
                      setShowMenu(false);
                      onDelete(story);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-red-50 text-red-600 flex items-center gap-2 font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Elimina</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
