import React, { useState, useEffect } from 'react';
import {
  Plus,
  BookOpen,
  Search,
  Filter,
  Download,
  Upload,
  RotateCcw,
  Sparkles,
  Volume2,
  BookMarked,
} from 'lucide-react';
import { Story, ViewMode, AudioSettings, VoiceOption } from './types';
import { DEFAULT_STORIES } from './data/defaultStories';
import { Header } from './components/Header';
import { StoryCard } from './components/StoryCard';
import { StoryReader } from './components/StoryReader';
import { StoryEditor } from './components/StoryEditor';
import { VoiceSettingsModal } from './components/VoiceSettingsModal';
import { ExportModal } from './components/ExportModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { getAvailableChineseVoices } from './utils/speech';
import {
  deleteAudioFile,
  duplicateAudioFile,
  dataUrlToBlob,
  saveAudioFile,
} from './utils/audioStorage';

const STORAGE_KEY_STORIES = 'chinese_ruby_stories_v1';
const STORAGE_KEY_AUDIO = 'chinese_ruby_audio_v1';

export default function App() {
  // Load stories from localStorage or default stories
  const [stories, setStories] = useState<Story[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_STORIES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error loading stories from localStorage:', e);
    }
    return DEFAULT_STORIES;
  });

  // Views & Navigation
  const [currentView, setCurrentView] = useState<ViewMode>('library');
  const [activeStoryId, setActiveStoryId] = useState<string>(
    stories[0]?.id || 'story-cat-fishing'
  );
  const [storyToEdit, setStoryToEdit] = useState<Story | null>(null);

  // Audio & Voices
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUDIO);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Error loading audio settings:', e);
    }
    return {
      voiceURI: '',
      rate: 0.9,
      pitch: 1.0,
      highlightWhileSpeaking: true,
      useGoogleCloud: false,
    };
  });

  // Modals
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [storyToExport, setStoryToExport] = useState<Story | null>(null);
  const [storyToDelete, setStoryToDelete] = useState<Story | null>(null);

  // Library Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');

  // Load browser speech voices on startup
  useEffect(() => {
    getAvailableChineseVoices().then((detectedVoices) => {
      setVoices(detectedVoices);
      // If no voice is currently selected or current selection is invalid,
      // select the primary Google voice if found
      if (!audioSettings.voiceURI && detectedVoices.length > 0) {
        const preferredGoogleVoice = detectedVoices.find((v) => v.isGoogle);
        const defaultURI = preferredGoogleVoice
          ? preferredGoogleVoice.voiceURI
          : detectedVoices[0].voiceURI;

        setAudioSettings((prev) => ({
          ...prev,
          voiceURI: defaultURI,
        }));
      }
    });
  }, []);

  // Save stories to localStorage whenever updated
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_STORIES, JSON.stringify(stories));
    } catch (e) {
      console.error('Error saving stories to localStorage:', e);
    }
  }, [stories]);

  // Save audio settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_AUDIO, JSON.stringify(audioSettings));
    } catch (e) {
      console.error('Error saving audio settings to localStorage:', e);
    }
  }, [audioSettings]);

  // Active Story Object
  const activeStory =
    stories.find((s) => s.id === activeStoryId) || stories[0] || DEFAULT_STORIES[0];

  // Active Voice Object
  const currentSelectedVoice =
    voices.find((v) => v.voiceURI === audioSettings.voiceURI) || null;

  // Handlers
  const handleOpenReader = (story: Story) => {
    setActiveStoryId(story.id);
    setCurrentView('reader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartCreate = () => {
    setStoryToEdit(null);
    setCurrentView('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditStory = (story: Story) => {
    setStoryToEdit(story);
    setCurrentView('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveStory = (savedStory: Story) => {
    const exists = stories.some((s) => s.id === savedStory.id);
    let updated: Story[];
    if (exists) {
      updated = stories.map((s) => (s.id === savedStory.id ? savedStory : s));
    } else {
      updated = [savedStory, ...stories];
    }
    setStories(updated);
    setActiveStoryId(savedStory.id);
    setCurrentView('reader');
  };

  const handleDeleteStory = (story: Story) => {
    setStoryToDelete(story);
  };

  const handleConfirmDelete = () => {
    if (!storyToDelete) return;
    const toDeleteId = storyToDelete.id;
    const updated = stories.filter((s) => s.id !== toDeleteId);

    // Clean up orphaned IndexedDB audio files no longer referenced by any remaining story
    const remainingAudioIds = new Set(
      updated.flatMap((s) => s.pages.map((p) => p.audioId).filter(Boolean) as string[])
    );
    storyToDelete.pages.forEach((p) => {
      if (p.audioId && !remainingAudioIds.has(p.audioId)) {
        deleteAudioFile(p.audioId);
      }
    });

    setStories(updated);
    setStoryToDelete(null);
    if (activeStoryId === toDeleteId) {
      if (updated.length > 0) {
        setActiveStoryId(updated[0].id);
      } else {
        setActiveStoryId('');
      }
      setCurrentView('library');
    }
  };

  const handleDuplicateStory = async (story: Story) => {
    const duplicatedPages = await Promise.all(
      story.pages.map(async (p) => {
        let clonedAudioId = p.audioId;
        if (p.audioId) {
          const newId = await duplicateAudioFile(p.audioId);
          if (newId) clonedAudioId = newId;
        }
        return {
          ...p,
          id: 'p-' + Math.random().toString(36).substr(2, 9),
          audioId: clonedAudioId,
        };
      })
    );

    const duplicated: Story = {
      ...story,
      id: 'story-' + Date.now(),
      title: `${story.title} (Copia)`,
      titleTranslation: `${story.titleTranslation || ''} (Copia)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pages: duplicatedPages,
    };
    setStories((prev) => [duplicated, ...prev]);
  };

  const handleResetDefaults = () => {
    if (
      window.confirm(
        'Vuoi ripristinare le storie predefinite? Le storie modificate verranno resettate.'
      )
    ) {
      setStories(DEFAULT_STORIES);
      setActiveStoryId(DEFAULT_STORIES[0].id);
      setCurrentView('library');
    }
  };

  // Import JSON File (extracts any embedded data:audio/* URLs into IndexedDB)
  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (json.title && Array.isArray(json.pages)) {
          const hydratedPages = await Promise.all(
            json.pages.map(async (p: any) => {
              if (typeof p.audioUrl === 'string' && p.audioUrl.startsWith('data:audio/')) {
                try {
                  const blob = await dataUrlToBlob(p.audioUrl);
                  const saved = await saveAudioFile(blob, p.audioFileName || 'audio.mp3');
                  return {
                    ...p,
                    audioId: saved.id,
                    audioUrl: '',
                    audioFileName: saved.name,
                    audioSize: saved.size,
                  };
                } catch (err) {
                  console.error('Impossibile estrarre audio dal JSON:', err);
                  return { ...p, audioUrl: '' };
                }
              }
              return p;
            })
          );

          const importedStory: Story = {
            ...json,
            id: 'story-' + Date.now(),
            createdAt: Date.now(),
            updatedAt: Date.now(),
            pages: hydratedPages,
          };
          setStories((prev) => [importedStory, ...prev]);
          handleOpenReader(importedStory);
        } else {
          alert('Formato file JSON non valido per la storia.');
        }
      } catch (err) {
        alert('Errore nella lettura del file JSON.');
      }
    };
    reader.readAsText(file);
  };

  // Filtered stories in library
  const filteredStories = stories.filter((story) => {
    const matchesSearch =
      story.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (story.titleTranslation &&
        story.titleTranslation.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesLevel =
      selectedLevel === 'all' || story.level === selectedLevel;

    return matchesSearch && matchesLevel;
  });

  return (
    <div className="min-h-screen bg-stone-100/40 text-stone-800 flex flex-col font-sans">
      {/* Top Application Header */}
      <Header
        currentView={currentView}
        onViewChange={(v) => {
          if (v === 'editor') handleStartCreate();
          else setCurrentView(v);
        }}
        onOpenVoiceSettings={() => setIsVoiceModalOpen(true)}
        selectedVoice={currentSelectedVoice}
        storiesCount={stories.length}
      />

      {/* Main View Area */}
      <main className="flex-1">
        {currentView === 'library' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            {/* Library Top Bar: Title & Creation Callout */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-stone-200/90 shadow-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase font-bold tracking-wider text-red-600 bg-red-50 px-2.5 py-0.5 rounded-md border border-red-200">
                    Sintesi Vocale Google & Ruby Pinyin
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
                  Storie Cinesi Illustrate
                </h2>
                <p className="text-stone-600 text-sm max-w-2xl leading-relaxed">
                  Crea e ascolta piccoli racconti in cinese. Incolla il testo per generare
                  automaticamente i caratteri con il pinyin stile ruby in HTML, aggiungi le tue immagini e traduzioni,
                  e ascolta la pronuncia con le voci di Google.
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                {/* Import JSON Story */}
                <label className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl cursor-pointer transition-colors border border-stone-200">
                  <Upload className="w-3.5 h-3.5 text-stone-600" />
                  <span>Importa JSON</span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleImportJsonFile}
                    className="hidden"
                  />
                </label>

                {/* Create Story Button */}
                <button
                  onClick={handleStartCreate}
                  id="btn-create-story-hero"
                  className="flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 active:scale-98 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Crea Nuova Storia</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-stone-200/80 shadow-xs">
              {/* Search input */}
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca storia o traduzione..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 bg-stone-50/50"
                />
              </div>

              {/* Level filters */}
              <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                {[
                  { id: 'all', label: 'Tutti i livelli' },
                  { id: 'Principiante (HSK 1-2)', label: 'Principiante' },
                  { id: 'Intermedio (HSK 3-4)', label: 'Intermedio' },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSelectedLevel(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                      selectedLevel === item.id
                        ? 'bg-stone-900 text-white shadow-xs'
                        : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Stories Grid */}
            {filteredStories.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredStories.map((story) => (
                  <StoryCard
                    key={story.id}
                    story={story}
                    onRead={handleOpenReader}
                    onEdit={handleEditStory}
                    onDelete={handleDeleteStory}
                    onDuplicate={handleDuplicateStory}
                    onExport={(s) => setStoryToExport(s)}
                    voiceURI={audioSettings.voiceURI}
                    rate={audioSettings.rate}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-16 bg-white rounded-3xl border border-stone-200 p-8 space-y-3">
                <BookMarked className="w-12 h-12 text-stone-300 mx-auto" />
                <h3 className="text-base font-bold text-stone-800">
                  Nessuna storia trovata
                </h3>
                <p className="text-xs text-stone-500 max-w-sm mx-auto">
                  Non ci sono storie corrispondenti alla ricerca o ai filtri selezionati.
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedLevel('all');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl"
                >
                  Azzera filtri
                </button>
              </div>
            )}

            {/* Bottom Utilities */}
            <div className="flex items-center justify-between text-xs text-stone-500 pt-4 border-t border-stone-200">
              <span>{stories.length} storie salvate localmente</span>
              <button
                onClick={handleResetDefaults}
                className="flex items-center gap-1 hover:text-stone-800 text-stone-500 transition-colors"
                title="Ripristina storie di esempio originali"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ripristina storie di esempio</span>
              </button>
            </div>
          </div>
        )}

        {currentView === 'reader' && (
          <StoryReader
            story={activeStory}
            onBack={() => setCurrentView('library')}
            onEdit={handleEditStory}
            onDelete={handleDeleteStory}
            onExport={(s) => setStoryToExport(s)}
            voices={voices}
            audioSettings={audioSettings}
            onUpdateAudioSettings={setAudioSettings}
            onOpenVoiceSettings={() => setIsVoiceModalOpen(true)}
          />
        )}

        {currentView === 'editor' && (
          <StoryEditor
            storyToEdit={storyToEdit}
            onSave={handleSaveStory}
            onCancel={() => {
              if (stories.length > 0) {
                setCurrentView('library');
              }
            }}
            voiceURI={audioSettings.voiceURI}
            rate={audioSettings.rate}
          />
        )}
      </main>

      {/* Voice Settings & Testing Modal */}
      <VoiceSettingsModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        voices={voices}
        audioSettings={audioSettings}
        onUpdateAudioSettings={setAudioSettings}
      />

      {/* Export Standalone HTML & Backup Modal */}
      <ExportModal
        isOpen={!!storyToExport}
        onClose={() => setStoryToExport(null)}
        story={storyToExport}
        audioSettings={audioSettings}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!storyToDelete}
        story={storyToDelete}
        onConfirm={handleConfirmDelete}
        onClose={() => setStoryToDelete(null)}
      />
    </div>
  );
}
