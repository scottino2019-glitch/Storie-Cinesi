import React, { useState, useEffect } from 'react';
import {
  Save,
  Plus,
  Trash2,
  Image as ImageIcon,
  ArrowUp,
  ArrowDown,
  Play,
  Copy,
  Eye,
  Sparkles,
  Upload,
  ArrowLeft,
  FileText,
  HelpCircle,
  SplitSquareVertical,
  Music,
  Volume2,
  Pause,
} from 'lucide-react';
import { Story, StoryPage, DisplaySettings } from '../types';
import { RubyDisplay } from './RubyDisplay';
import { PinyinEditor } from './PinyinEditor';
import { extractInlinePinyin } from '../utils/pinyin';
import {
  speakSingleCharacter,
  speakWebSpeech,
  playCustomAudio,
  stopSpeech,
} from '../utils/speech';
import {
  saveAudioFile,
  duplicateAudioFile,
  resolvePageAudioSrc,
  formatAudioSize,
  hasCustomAudio,
} from '../utils/audioStorage';

interface StoryEditorProps {
  storyToEdit?: Story | null;
  onSave: (story: Story) => void;
  onCancel: () => void;
  voiceURI?: string;
  rate?: number;
}

export const StoryEditor: React.FC<StoryEditorProps> = ({
  storyToEdit,
  onSave,
  onCancel,
  voiceURI,
  rate = 1.0,
}) => {
  const [title, setTitle] = useState(storyToEdit?.title || '');
  const [titlePinyin, setTitlePinyin] = useState(storyToEdit?.titlePinyin || '');
  const [titleTranslation, setTitleTranslation] = useState(
    storyToEdit?.titleTranslation || ''
  );
  const [coverImage, setCoverImage] = useState(storyToEdit?.coverImage || '');
  const [level, setLevel] = useState<Story['level']>(
    storyToEdit?.level || 'Principiante (HSK 1-2)'
  );

  const [pages, setPages] = useState<StoryPage[]>(
    storyToEdit?.pages || [
      {
        id: 'p-' + Date.now(),
        chineseText: '',
        translation: '',
        imageUrl: '',
        notes: '',
      },
    ]
  );

  const [activePageIndex, setActivePageIndex] = useState(0);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchChineseText, setBatchChineseText] = useState('');
  const [batchTranslationText, setBatchTranslationText] = useState('');
  const [playingPageId, setPlayingPageId] = useState<string | null>(null);
  const [uploadingAudioPageId, setUploadingAudioPageId] = useState<string | null>(null);
  const [audioUploadError, setAudioUploadError] = useState<string | null>(null);
  const [activeAudioPreviewSrc, setActiveAudioPreviewSrc] = useState<string | null>(null);

  const activePage = pages[activePageIndex];

  useEffect(() => {
    let cancelled = false;
    setAudioUploadError(null);
    if (!activePage || !hasCustomAudio(activePage)) {
      setActiveAudioPreviewSrc(null);
      return;
    }
    resolvePageAudioSrc(activePage).then((src) => {
      if (!cancelled) {
        setActiveAudioPreviewSrc(src);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activePage?.id, activePage?.audioId, activePage?.audioUrl]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const previewDisplaySettings: DisplaySettings = {
    showPinyin: true,
    pinyinColor: 'vermilion',
    characterSize: 'large',
    fontFamily: 'serif',
    showTranslation: true,
    blurTranslation: false,
  };

  const handleAddPage = () => {
    const newPage: StoryPage = {
      id: 'p-' + Date.now(),
      chineseText: '',
      translation: '',
      imageUrl: '',
      notes: '',
    };
    setPages([...pages, newPage]);
    setActivePageIndex(pages.length);
  };

  const handleDuplicatePage = async (idx: number) => {
    const source = pages[idx];
    let duplicatedAudioId = source.audioId;
    if (source.audioId) {
      const cloned = await duplicateAudioFile(source.audioId);
      if (cloned) duplicatedAudioId = cloned;
    }
    const newPage: StoryPage = {
      ...source,
      id: 'p-' + Date.now(),
      audioId: duplicatedAudioId,
    };
    setPages((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, newPage);
      return next;
    });
    setActivePageIndex(idx + 1);
  };

  const handleDeletePage = (idx: number) => {
    if (pages.length <= 1) {
      alert('La storia deve contenere almeno una scena.');
      return;
    }
    const newPages = pages.filter((_, i) => i !== idx);
    setPages(newPages);
    setActivePageIndex(Math.max(0, Math.min(idx, newPages.length - 1)));
  };

  const handleMovePage = (idx: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= pages.length) return;
    const newPages = [...pages];
    const temp = newPages[idx];
    newPages[idx] = newPages[targetIdx];
    newPages[targetIdx] = temp;
    setPages(newPages);
    setActivePageIndex(targetIdx);
  };

  const handleUpdatePage = (idx: number, field: keyof StoryPage, value: string) => {
    const newPages = [...pages];
    newPages[idx] = {
      ...newPages[idx],
      [field]: value,
    };
    setPages(newPages);
  };

  // File upload for local images
  const handleImageFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    pageIndex?: number
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const result = uploadEvent.target?.result as string;
      if (pageIndex !== undefined) {
        handleUpdatePage(pageIndex, 'imageUrl', result);
      } else {
        setCoverImage(result);
      }
    };
    reader.readAsDataURL(file);
  };

  // File upload for local audio (MP3, WAV, M4A, OGG) stored in IndexedDB
  const handleAudioFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    pageIndex: number
  ) => {
    const file = e.target.files?.[0];
    // Reset input so re-uploading the same file triggers onChange
    e.target.value = '';
    if (!file) return;

    const targetPage = pages[pageIndex];
    if (!targetPage) return;

    if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|wav|ogg|aac|webm)$/i.test(file.name)) {
      setAudioUploadError('Seleziona un file audio valido (MP3, M4A, WAV o OGG).');
      return;
    }

    setAudioUploadError(null);
    setUploadingAudioPageId(targetPage.id);
    try {
      const saved = await saveAudioFile(file, file.name);
      setPages((prev) =>
        prev.map((p, i) =>
          i === pageIndex
            ? {
                ...p,
                audioId: saved.id,
                audioUrl: '',
                audioFileName: saved.name,
                audioSize: saved.size,
              }
            : p
        )
      );
    } catch (err: any) {
      setAudioUploadError(err?.message || 'Errore durante il salvataggio del file audio.');
    } finally {
      setUploadingAudioPageId(null);
    }
  };

  const handleRemovePageAudio = (pageIndex: number) => {
    const targetPage = pages[pageIndex];
    if (targetPage && playingPageId === targetPage.id) {
      stopSpeech();
      setPlayingPageId(null);
    }
    setAudioUploadError(null);
    setPages((prev) =>
      prev.map((p, i) =>
        i === pageIndex
          ? {
              ...p,
              audioId: undefined,
              audioUrl: '',
              audioFileName: undefined,
              audioSize: undefined,
            }
          : p
      )
    );
  };

  const handlePlaySceneAudio = async (page: StoryPage | undefined) => {
    if (!page) return;

    if (playingPageId === page.id) {
      stopSpeech();
      setPlayingPageId(null);
      return;
    }

    if (hasCustomAudio(page)) {
      const src = await resolvePageAudioSrc(page);
      if (src) {
        setPlayingPageId(page.id);
        playCustomAudio(
          src,
          { rate },
          {
            onEnd: () => setPlayingPageId(null),
            onError: () => {
              setPlayingPageId(null);
              setAudioUploadError('Impossibile riprodurre questo file o URL audio.');
            },
          }
        );
        return;
      }
    }

    if (!page.chineseText.trim()) return;

    setPlayingPageId(page.id);
    speakWebSpeech(
      page.chineseText,
      { voiceURI, rate },
      {
        onEnd: () => setPlayingPageId(null),
        onError: () => setPlayingPageId(null),
      }
    );
  };

  const handleBatchImport = () => {
    const chParagraphs = batchChineseText
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const trParagraphs = batchTranslationText
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (chParagraphs.length === 0) {
      alert('Inserisci almeno un paragrafo in cinese.');
      return;
    }

    const newPages: StoryPage[] = chParagraphs.map((rawText, idx) => {
      const inline = extractInlinePinyin(rawText);
      return {
        id: 'p-' + Date.now() + '-' + idx,
        chineseText: inline.hasInlinePinyin ? inline.cleanText : rawText,
        manualPinyin: inline.hasInlinePinyin ? inline.manualPinyin : undefined,
        translation: trParagraphs[idx] || '',
        imageUrl: '',
        notes: '',
      };
    });

    setPages(newPages);
    setActivePageIndex(0);
    setShowBatchModal(false);
    setBatchChineseText('');
    setBatchTranslationText('');
  };

  const handleSaveStory = () => {
    if (!title.trim()) {
      alert('Inserisci il titolo in cinese della storia.');
      return;
    }

    const story: Story = {
      id: storyToEdit?.id || 'story-' + Date.now(),
      title: title.trim(),
      titlePinyin: titlePinyin.trim() || undefined,
      titleTranslation: titleTranslation.trim(),
      coverImage: coverImage || pages[0]?.imageUrl || '',
      level,
      pages,
      createdAt: storyToEdit?.createdAt || Date.now(),
      updatedAt: Date.now(),
    };

    onSave(story);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Editor Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-stone-200/90 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={onCancel}
            className="p-2 rounded-xl text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors"
            title="Annulla"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-lg font-bold text-stone-900">
              {storyToEdit ? 'Modifica Storia' : 'Crea Nuova Storia Cinese'}
            </h2>
            <p className="text-xs text-stone-500">
              Incolla il testo in caratteri cinesi, l'immagine e la traduzione
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowBatchModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors"
            title="Incolla un testo lungo suddiviso automaticamente in scene"
          >
            <SplitSquareVertical className="w-4 h-4 text-amber-700" />
            <span>Incolla Racconto Intero</span>
          </button>

          <button
            onClick={handleSaveStory}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>Salva Storia</span>
          </button>
        </div>
      </div>

      {/* Main Metadata Section */}
      <div className="bg-white p-5 rounded-2xl border border-stone-200/90 shadow-xs space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
          <FileText className="w-4 h-4 text-red-600" />
          <span>Informazioni Generali della Storia</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Titolo in Cinese * (Genera Pinyin Ruby automatico)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Es. 小猫钓鱼"
              className="w-full px-3.5 py-2 text-base font-chinese border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            {title && (
              <div className="mt-2 space-y-2">
                <PinyinEditor
                  chineseText={title}
                  manualPinyin={titlePinyin}
                  onChangeManualPinyin={(val) => setTitlePinyin(val || '')}
                  onApplyInlineExtraction={(clean, pinyin) => {
                    setTitle(clean);
                    setTitlePinyin(pinyin);
                  }}
                  voiceURI={voiceURI}
                  label="Pinyin del Titolo"
                />
                <div className="p-2.5 bg-amber-50/60 rounded-xl border border-amber-200/60">
                  <span className="text-[10px] uppercase font-bold text-amber-800 tracking-wider block mb-1">
                    Anteprima Titolo Ruby:
                  </span>
                  <RubyDisplay
                    text={title}
                    manualPinyin={titlePinyin}
                    settings={previewDisplaySettings}
                    onCharClick={(char) => speakSingleCharacter(char, voiceURI)}
                    className="text-xl"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Traduzione Italiana del Titolo
            </label>
            <input
              type="text"
              value={titleTranslation}
              onChange={(e) => setTitleTranslation(e.target.value)}
              placeholder="Es. Il gattino va a pesca"
              className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
            />

            <div className="mt-2 flex items-center gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Livello di Difficoltà
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as any)}
                  className="w-full px-3 py-1.5 text-xs border border-stone-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  <option value="Principiante (HSK 1-2)">Principiante (HSK 1-2)</option>
                  <option value="Intermedio (HSK 3-4)">Intermedio (HSK 3-4)</option>
                  <option value="Avanzato (HSK 5+)">Avanzato (HSK 5+)</option>
                </select>
              </div>

              <div className="flex-1">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Immagine Copertina (URL o Carica)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 px-2.5 py-1.5 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-red-500"
                  />
                  <label className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium rounded-xl border border-stone-200 cursor-pointer flex items-center gap-1 shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageFileUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Scenes Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Scene Index List & Management */}
        <div className="lg:col-span-4 bg-white p-4 rounded-2xl border border-stone-200/90 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Scene della Storia ({pages.length})
            </h3>
            <button
              onClick={handleAddPage}
              className="flex items-center gap-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg border border-red-200 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuova Scena</span>
            </button>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {pages.map((page, idx) => (
              <div
                key={page.id}
                onClick={() => setActivePageIndex(idx)}
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                  activePageIndex === idx
                    ? 'border-red-500 bg-red-50/50 shadow-xs ring-1 ring-red-300'
                    : 'border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <span
                    className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                      activePageIndex === idx
                        ? 'bg-red-600 text-white'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="overflow-hidden">
                    <div className="flex items-center gap-1.5">
                      <p className="font-chinese text-xs font-semibold text-stone-900 truncate">
                        {page.chineseText || 'Scena vuota (incolla testo)'}
                      </p>
                      {hasCustomAudio(page) && (
                        <span
                          className="shrink-0 inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wide bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-200"
                          title={page.audioFileName || 'Audio MP3 personalizzato'}
                        >
                          <Music className="w-2.5 h-2.5" />
                          MP3
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-500 truncate">
                      {page.translation || 'Nessuna traduzione'}
                    </p>
                  </div>
                </div>

                {/* Quick actions on scene item */}
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => handleMovePage(idx, 'up')}
                    disabled={idx === 0}
                    className="p-1 text-stone-400 hover:text-stone-700 disabled:opacity-20"
                    title="Sposta su"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleMovePage(idx, 'down')}
                    disabled={idx === pages.length - 1}
                    className="p-1 text-stone-400 hover:text-stone-700 disabled:opacity-20"
                    title="Sposta giù"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDuplicatePage(idx)}
                    className="p-1 text-stone-400 hover:text-stone-700"
                    title="Duplica scena"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeletePage(idx)}
                    className="p-1 text-stone-400 hover:text-red-600"
                    title="Elimina scena"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Active Scene Editor & Real-Time Ruby Preview */}
        <div className="lg:col-span-8 bg-white p-6 rounded-2xl border border-stone-200/90 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-stone-900 text-white flex items-center justify-center font-bold text-xs">
                {activePageIndex + 1}
              </span>
              <h3 className="text-sm font-bold text-stone-900">
                Modifica Scena {activePageIndex + 1} di {pages.length}
              </h3>
            </div>

            {/* Test Audio Button for current scene */}
            <button
              onClick={() => handlePlaySceneAudio(pages[activePageIndex])}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                playingPageId === pages[activePageIndex]?.id
                  ? 'bg-red-600 text-white animate-pulse'
                  : hasCustomAudio(pages[activePageIndex])
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
              }`}
              title={
                hasCustomAudio(pages[activePageIndex])
                  ? 'Ascolta il tuo audio MP3 personalizzato'
                  : 'Ascolta con sintesi vocale Google'
              }
            >
              {playingPageId === pages[activePageIndex]?.id ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              <span>
                {playingPageId === pages[activePageIndex]?.id
                  ? 'Ferma'
                  : hasCustomAudio(pages[activePageIndex])
                  ? 'Prova MP3'
                  : 'Prova Audio'}
              </span>
            </button>
          </div>

          {/* Field 1: Chinese text */}
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
              1. Incolla il Testo del Racconto in Cinese *
            </label>
            <textarea
              rows={3}
              value={pages[activePageIndex]?.chineseText || ''}
              onChange={(e) =>
                handleUpdatePage(activePageIndex, 'chineseText', e.target.value)
              }
              placeholder="Incolla qui la frase o il paragrafo in caratteri cinesi (es. 森林里有一只聪明的小兔子...)"
              className="w-full px-4 py-3 text-lg font-chinese border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 leading-relaxed"
            />
          </div>

          {/* Pinyin Manager (Auto & Manual Overrides) */}
          {pages[activePageIndex]?.chineseText && (
            <PinyinEditor
              chineseText={pages[activePageIndex].chineseText}
              manualPinyin={pages[activePageIndex].manualPinyin}
              onChangeManualPinyin={(newPinyin) =>
                handleUpdatePage(activePageIndex, 'manualPinyin', newPinyin || '')
              }
              onApplyInlineExtraction={(clean, pinyin) => {
                handleUpdatePage(activePageIndex, 'chineseText', clean);
                handleUpdatePage(activePageIndex, 'manualPinyin', pinyin);
              }}
              voiceURI={voiceURI}
              label="Pronuncia & Pinyin della Scena"
            />
          )}

          {/* Real-time Ruby Pinyin Live Preview */}
          {pages[activePageIndex]?.chineseText && (
            <div className="p-4 bg-amber-50/40 rounded-2xl border border-amber-200/70">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-600" />
                  Anteprima Ruby Pinyin:
                </span>
                <span className="text-[11px] text-stone-500">
                  (Clicca su un carattere per provarne il suono)
                </span>
              </div>
              <RubyDisplay
                text={pages[activePageIndex].chineseText}
                manualPinyin={pages[activePageIndex].manualPinyin}
                settings={previewDisplaySettings}
                onCharClick={(char) => speakSingleCharacter(char, voiceURI)}
              />
            </div>
          )}

          {/* Field 2: Translation */}
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
              2. Incolla la Traduzione (Italiano)
            </label>
            <textarea
              rows={2}
              value={pages[activePageIndex]?.translation || ''}
              onChange={(e) =>
                handleUpdatePage(activePageIndex, 'translation', e.target.value)
              }
              placeholder="Incolla qui la traduzione in italiano della scena..."
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* Field 3: Image (Paste URL or Upload File) */}
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
              3. Immagine della Scena
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <ImageIcon className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={pages[activePageIndex]?.imageUrl || ''}
                  onChange={(e) =>
                    handleUpdatePage(activePageIndex, 'imageUrl', e.target.value)
                  }
                  placeholder="Incolla URL immagine (es. https://images.unsplash.com/...)"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <label className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold rounded-xl border border-stone-200 cursor-pointer flex items-center gap-1.5 transition-colors">
                <Upload className="w-3.5 h-3.5 text-stone-600" />
                <span>Carica dal Computer</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageFileUpload(e, activePageIndex)}
                  className="hidden"
                />
              </label>
            </div>

            {/* Image Preview */}
            {pages[activePageIndex]?.imageUrl && (
              <div className="mt-3 relative w-full h-40 rounded-xl overflow-hidden border border-stone-200 bg-stone-50">
                <img
                  src={pages[activePageIndex].imageUrl}
                  alt="Anteprima"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = 'none';
                  }}
                />
                <button
                  onClick={() => handleUpdatePage(activePageIndex, 'imageUrl', '')}
                  className="absolute top-2 right-2 p-1.5 bg-stone-900/70 hover:bg-stone-900 text-white rounded-lg text-xs"
                  title="Rimuovi immagine"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Field 4: Custom Audio MP3 (Upload or URL) */}
          <div className="p-4 bg-stone-50/80 rounded-2xl border border-stone-200/90 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-bold text-stone-700 uppercase tracking-wider flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-emerald-600" />
                <span>4. Audio Personalizzato MP3 (opzionale)</span>
              </label>
              <span className="text-[11px] text-stone-500">
                Se vuoto, usa la sintesi vocale Google
              </span>
            </div>

            <div className="flex gap-2 flex-col sm:flex-row">
              <div className="relative flex-1">
                <Volume2 className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={pages[activePageIndex]?.audioId ? '' : pages[activePageIndex]?.audioUrl || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAudioUploadError(null);
                    setPages((prev) =>
                      prev.map((p, i) =>
                        i === activePageIndex
                          ? {
                              ...p,
                              audioId: undefined,
                              audioUrl: val,
                              audioFileName: val.trim() ? val.trim().split('/').pop()?.split('?')[0] || 'Audio esterno' : undefined,
                              audioSize: undefined,
                            }
                          : p
                      )
                    );
                  }}
                  placeholder={
                    pages[activePageIndex]?.audioId
                      ? 'File locale caricato (incolla URL per sostituirlo)'
                      : 'Incolla URL diretto MP3 (es. https://.../scena1.mp3)'
                  }
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <label className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl cursor-pointer flex items-center justify-center gap-1.5 transition-colors shrink-0 shadow-xs">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingAudioPageId === pages[activePageIndex]?.id
                    ? 'Salvataggio...'
                    : 'Carica MP3'}
                </span>
                <input
                  type="file"
                  accept="audio/mpeg,audio/mp3,audio/*,.mp3,.m4a,.wav,.ogg"
                  onChange={(e) => handleAudioFileUpload(e, activePageIndex)}
                  className="hidden"
                  disabled={uploadingAudioPageId === pages[activePageIndex]?.id}
                />
              </label>
            </div>

            {audioUploadError && (
              <p className="text-xs text-red-600 font-medium">{audioUploadError}</p>
            )}

            {/* Loaded Custom Audio Preview */}
            {hasCustomAudio(pages[activePageIndex]) && (
              <div className="p-3 bg-white rounded-xl border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Music className="w-4 h-4" />
                    </div>
                    <div className="overflow-hidden">
                      <p className="text-xs font-semibold text-stone-900 truncate">
                        {pages[activePageIndex].audioFileName || 'Audio MP3 collegato'}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {pages[activePageIndex].audioId
                          ? `File salvato localmente${
                              pages[activePageIndex].audioSize
                                ? ` • ${formatAudioSize(pages[activePageIndex].audioSize)}`
                                : ''
                            }`
                          : 'Collegamento URL esterno'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePageAudio(activePageIndex)}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-200 transition-colors shrink-0"
                    title="Rimuovi questo audio MP3"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Rimuovi</span>
                  </button>
                </div>

                {activeAudioPreviewSrc && (
                  <audio
                    key={activeAudioPreviewSrc}
                    controls
                    preload="metadata"
                    src={activeAudioPreviewSrc}
                    className="w-full h-9"
                  />
                )}
              </div>
            )}
          </div>

          {/* Field 5: Optional Notes / Vocabulary */}
          <div>
            <label className="block text-xs font-semibold text-stone-500 mb-1">
              Note o Vocabolario Chiave (opzionale)
            </label>
            <input
              type="text"
              value={pages[activePageIndex]?.notes || ''}
              onChange={(e) =>
                handleUpdatePage(activePageIndex, 'notes', e.target.value)
              }
              placeholder="Es. 太阳 (tàiyáng) = sole; 寻找 (xúnzhǎo) = cercare"
              className="w-full px-3 py-1.5 text-xs border border-stone-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-red-500"
            />
          </div>
        </div>
      </div>

      {/* Batch Import Modal (for pasting whole story at once) */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl border border-stone-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <div className="flex items-center gap-2">
                <SplitSquareVertical className="w-5 h-5 text-red-600" />
                <h3 className="font-bold text-stone-900 text-sm">
                  Incolla Racconto Completo (Auto-Divisione)
                </h3>
              </div>
              <button
                onClick={() => setShowBatchModal(false)}
                className="text-stone-400 hover:text-stone-700"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <p className="text-xs text-stone-600 leading-relaxed">
                Incolla il testo completo del tuo racconto. Ogni riga o paragrafo
                verrà trasformato automaticamente in una scena separata con il suo
                ruby pinyin.
              </p>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Testo in Cinese (un paragrafo per riga)
                </label>
                <textarea
                  rows={5}
                  value={batchChineseText}
                  onChange={(e) => setBatchChineseText(e.target.value)}
                  placeholder="Prima riga in cinese...&#10;Seconda riga in cinese...&#10;Terza riga in cinese..."
                  className="w-full p-3 text-sm font-chinese border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Traduzione Italiana (opzionale, una riga per paragrafo)
                </label>
                <textarea
                  rows={4}
                  value={batchTranslationText}
                  onChange={(e) => setBatchTranslationText(e.target.value)}
                  placeholder="Prima riga in italiano...&#10;Seconda riga in italiano...&#10;Terza riga in italiano..."
                  className="w-full p-3 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="px-6 py-3 border-t border-stone-200 bg-stone-50 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowBatchModal(false)}
                className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-200 rounded-xl"
              >
                Annulla
              </button>
              <button
                onClick={handleBatchImport}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs"
              >
                Crea Scene Automaticamente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
