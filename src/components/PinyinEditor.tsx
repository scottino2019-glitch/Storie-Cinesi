import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Edit3,
  RotateCcw,
  Volume2,
  ChevronDown,
  ChevronUp,
  Info,
  Check,
} from 'lucide-react';
import {
  getChineseCharacterDetails,
  extractInlinePinyin,
  toneNumberToSymbol,
  parseManualPinyinSyllables,
} from '../utils/pinyin';
import { speakSingleCharacter } from '../utils/speech';

interface PinyinEditorProps {
  chineseText: string;
  manualPinyin?: string;
  onChangeManualPinyin: (newPinyin: string | undefined) => void;
  onApplyInlineExtraction?: (cleanText: string, extractedPinyin: string) => void;
  voiceURI?: string;
  label?: string;
}

export const PinyinEditor: React.FC<PinyinEditorProps> = ({
  chineseText,
  manualPinyin,
  onChangeManualPinyin,
  onApplyInlineExtraction,
  voiceURI,
  label = 'Pronuncia & Pinyin (Automatico e Manuale)',
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [editMode, setEditMode] = useState<'tiles' | 'raw'>('tiles');

  // Detect if the user pasted text with inline bracketed pinyin like 汉(hàn)
  const inlineDetection = useMemo(() => {
    return extractInlinePinyin(chineseText);
  }, [chineseText]);

  // Character breakdown with polyphones and current readings
  const charDetails = useMemo(() => {
    return getChineseCharacterDetails(chineseText, manualPinyin);
  }, [chineseText, manualPinyin]);

  const hasManualChanges = useMemo(() => {
    return Boolean(manualPinyin && manualPinyin.trim());
  }, [manualPinyin]);

  // Handle single character pinyin update
  const handleCharPinyinChange = (chineseIndex: number, newSyllable: string) => {
    const formatted = toneNumberToSymbol(newSyllable.trim().toLowerCase());
    const currentSyllables = charDetails.map((c) => c.currentPinyin);
    currentSyllables[chineseIndex] = formatted;

    onChangeManualPinyin(currentSyllables.join(' '));
  };

  // Handle continuous text pinyin change (converts tone numbers like xiao3 -> xiǎo)
  const handleRawPinyinChange = (val: string) => {
    // Convert numbered syllables when separated by space
    const converted = val
      .split(/(\s+)/)
      .map((part) => (/\s+/.test(part) ? part : toneNumberToSymbol(part)))
      .join('');
    onChangeManualPinyin(converted);
  };

  // Reset to automated default
  const handleResetToAuto = () => {
    onChangeManualPinyin(undefined);
  };

  if (!chineseText || charDetails.length === 0) {
    return null;
  }

  return (
    <div className="bg-stone-50 rounded-2xl border border-stone-200/90 overflow-hidden shadow-xs">
      {/* Inline Pinyin Detection Banner */}
      {inlineDetection.hasInlinePinyin && onApplyInlineExtraction && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-amber-900 font-medium">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Rilevato pinyin tra parentesi nel testo (es. <code>汉(hàn)</code>).
              Vuoi estrarlo e applicarlo automaticamente?
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onApplyInlineExtraction(
                inlineDetection.cleanText,
                inlineDetection.manualPinyin
              )
            }
            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg shadow-xs transition-colors text-xs flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Estrai e Applica Pinyin</span>
          </button>
        </div>
      )}

      {/* Header Bar */}
      <div className="px-4 py-3 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-stone-700">
            {label}
          </span>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
              hasManualChanges
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            {hasManualChanges ? '✏️ Pinyin Personalizzato' : '✨ Pinyin Automatico HSK'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {hasManualChanges && (
            <button
              type="button"
              onClick={handleResetToAuto}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors border border-stone-200"
              title="Reimposta la pronuncia predefinita calcolata automaticamente"
            >
              <RotateCcw className="w-3 h-3 text-stone-500" />
              <span>Ripristina Automatico</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5 text-stone-600" />
            <span>{isExpanded ? 'Nascondi Modifica' : 'Modifica Pinyin / Toni'}</span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 ml-0.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>
        </div>
      </div>

      {/* Quick Summary Line (when collapsed) */}
      {!isExpanded && (
        <div className="px-4 py-2.5 bg-stone-50/50 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
          <div className="flex items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
              Pinyin attuale:
            </span>
            <span className="font-mono text-xs text-stone-800 tracking-wide font-medium truncate">
              {charDetails.map((c) => c.currentPinyin).join(' ')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="text-[11px] text-amber-700 hover:underline font-semibold"
          >
            Correggi un carattere o tono &rarr;
          </button>
        </div>
      )}

      {/* Expanded Interactive Editor */}
      {isExpanded && (
        <div className="p-4 space-y-4">
          {/* Sub-mode selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-100 p-1 rounded-xl border border-stone-200 text-xs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setEditMode('tiles')}
                className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                  editMode === 'tiles'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Griglia Caratteri & Toni Multipli (Consigliato)
              </button>
              <button
                type="button"
                onClick={() => setEditMode('raw')}
                className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                  editMode === 'raw'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Testo Pinyin Continuo
              </button>
            </div>

            <div className="flex items-center gap-1 text-[11px] text-stone-500 pr-2">
              <Info className="w-3.5 h-3.5 text-stone-400" />
              <span>Supporta numeri per i toni (es. <code>xiao3</code> &rarr; <code>xiǎo</code>)</span>
            </div>
          </div>

          {/* Mode 1: Interactive Character Tiles */}
          {editMode === 'tiles' && (
            <div className="space-y-3">
              <p className="text-[11px] text-stone-500">
                Clicca su una pronuncia alternativa (多音字) o digita direttamente la sillaba desiderata sotto il rispettivo carattere. Clicca sull'icona audio per ascoltare la pronuncia.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {charDetails.map((detail) => {
                  const hasMultipleReadings = detail.polyphonic.length > 1;

                  return (
                    <div
                      key={`tile-${detail.chineseIndex}-${detail.char}`}
                      className={`p-2.5 rounded-xl border flex flex-col items-center text-center transition-all ${
                        detail.isManual
                          ? 'bg-amber-50/70 border-amber-300 ring-1 ring-amber-300/50'
                          : 'bg-white border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      {/* Character + Audio Audition Button */}
                      <div className="relative flex items-center justify-center w-full mb-1">
                        <span className="font-chinese text-3xl font-bold text-stone-900 select-all">
                          {detail.char}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakSingleCharacter(detail.char, voiceURI)}
                          className="absolute right-0 p-1 text-stone-400 hover:text-amber-700 hover:bg-stone-100 rounded-md transition-colors"
                          title={`Ascolta pronuncia: ${detail.char}`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Syllable Input */}
                      <div className="w-full mb-1.5">
                        <input
                          type="text"
                          value={detail.currentPinyin}
                          onChange={(e) =>
                            handleCharPinyinChange(detail.chineseIndex, e.target.value)
                          }
                          placeholder={detail.autoPinyin}
                          className="w-full text-center px-1.5 py-1 text-xs font-mono font-bold bg-stone-50 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white text-stone-900"
                        />
                      </div>

                      {/* Polyphonic Alternatives (if any) */}
                      {hasMultipleReadings ? (
                        <div className="w-full pt-1.5 border-t border-stone-100">
                          <span className="text-[10px] text-stone-400 block mb-1 font-medium">
                            Pronunce 多音字:
                          </span>
                          <div className="flex flex-wrap justify-center gap-1">
                            {detail.polyphonic.map((altPinyin) => {
                              const isSelected = detail.currentPinyin === altPinyin;
                              return (
                                <button
                                  key={altPinyin}
                                  type="button"
                                  onClick={() =>
                                    handleCharPinyinChange(detail.chineseIndex, altPinyin)
                                  }
                                  className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                                    isSelected
                                      ? 'bg-amber-600 text-white font-bold'
                                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                                  }`}
                                  title={`Seleziona ${altPinyin}`}
                                >
                                  {altPinyin}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[10px] text-stone-400 mt-auto">
                          {detail.isManual ? 'Personalizzato' : 'Tono Singolo'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mode 2: Raw Continuous Pinyin String */}
          {editMode === 'raw' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-stone-700">
                Pinyin Completo (Sillabe separate da spazio)
              </label>
              <textarea
                rows={3}
                value={
                  manualPinyin !== undefined
                    ? manualPinyin
                    : charDetails.map((c) => c.currentPinyin).join(' ')
                }
                onChange={(e) => handleRawPinyinChange(e.target.value)}
                placeholder="Es. cóng qián yǒu yì zhī kě ài de xiǎo māo..."
                className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
              />
              <p className="text-[11px] text-stone-500">
                Consiglio: ogni parola/sillaba deve corrispondere nell'ordine ai caratteri cinesi del testo ({charDetails.length} caratteri cinesi rilevati). Puoi digitare anche con i numeri dei toni (es. <code>xiao3 mao1 diao4 yu2</code>) e verranno tradotti con gli accenti corretti.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
