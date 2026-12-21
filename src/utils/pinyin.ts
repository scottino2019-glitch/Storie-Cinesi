import { pinyin, html } from 'pinyin-pro';
import { Story, DisplaySettings, AudioSettings } from '../types';

export interface RubyToken {
  id: string;
  type: 'chinese' | 'punctuation' | 'whitespace' | 'other';
  char: string;
  pinyin?: string;
  polyphonic?: string[];
  isManual?: boolean;
}

export interface ChineseCharDetail {
  char: string;
  charIndex: number;
  chineseIndex: number;
  currentPinyin: string;
  autoPinyin: string;
  isManual: boolean;
  polyphonic: string[];
}

const CHINESE_CHAR_REGEX = /[\u4e00-\u9fa5]/;
const PUNCTUATION_REGEX = /[，。！？、“”‘’：；（）《》【】…—,\.!\?:"';\(\)\[\]\-]/;

/**
 * Converts a numbered pinyin syllable (e.g. "xiao3", "nv3", "de5")
 * into accented tone symbol pinyin (e.g. "xiǎo", "nǚ", "de").
 */
export function toneNumberToSymbol(syllable: string): string {
  if (!syllable) return '';
  const trimmed = syllable.trim();
  const toneMap: Record<string, string[]> = {
    a: ['ā', 'á', 'ǎ', 'à'],
    e: ['ē', 'é', 'ě', 'è'],
    i: ['ī', 'í', 'ǐ', 'ì'],
    o: ['ō', 'ó', 'ǒ', 'ò'],
    u: ['ū', 'ú', 'ǔ', 'ù'],
    v: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
    ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
  };

  const match = trimmed.match(/^([a-zA-ZüÜvV]+)([1-5])$/);
  if (!match) return trimmed;

  const word = match[1].toLowerCase().replace(/v/g, 'ü');
  const tone = parseInt(match[2], 10);
  if (tone === 5) return word;
  const toneIdx = tone - 1;

  if (word.includes('a')) return word.replace('a', toneMap.a[toneIdx]);
  if (word.includes('e')) return word.replace('e', toneMap.e[toneIdx]);
  if (word.includes('ou')) return word.replace('o', toneMap.o[toneIdx]);

  const vowels = word.match(/[aeiouvü]/g);
  if (vowels && vowels.length > 0) {
    const target = vowels[vowels.length - 1];
    if (toneMap[target]) {
      const lastIdx = word.lastIndexOf(target);
      return word.slice(0, lastIdx) + toneMap[target][toneIdx] + word.slice(lastIdx + 1);
    }
  }

  return word;
}

/**
 * Parses text containing inline bracketed pinyin such as:
 * "从(cóng)前(qián)，有(yǒu)一(yì)只(zhī)小(xiǎo)猫(māo)。" or "小[xiao3]猫[mao1]"
 * Returns clean Chinese characters and the extracted manual pinyin sequence.
 */
export function extractInlinePinyin(text: string): {
  hasInlinePinyin: boolean;
  cleanText: string;
  manualPinyin: string;
} {
  if (!text) return { hasInlinePinyin: false, cleanText: '', manualPinyin: '' };

  const regex = /([\u4e00-\u9fa5])\s*[\(\[（【]([a-zA-ZāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüvV0-9\s]+)[\)\]）】]/g;
  if (!regex.test(text)) {
    return { hasInlinePinyin: false, cleanText: text, manualPinyin: '' };
  }

  regex.lastIndex = 0;
  const pinyinList: string[] = [];
  const cleanText = text.replace(regex, (_, char, pinyinSyllable) => {
    pinyinList.push(toneNumberToSymbol(pinyinSyllable.trim()));
    return char;
  });

  return {
    hasInlinePinyin: true,
    cleanText,
    manualPinyin: pinyinList.join(' '),
  };
}

/**
 * Splits manual pinyin string into array of syllables, converting numbered tones.
 */
export function parseManualPinyinSyllables(manualPinyin?: string): string[] {
  if (!manualPinyin || !manualPinyin.trim()) return [];
  return manualPinyin
    .trim()
    .split(/[\s,，]+/)
    .map(toneNumberToSymbol)
    .filter(Boolean);
}

/**
 * Parses Chinese text into structured tokens with individual pinyin annotations.
 * Uses `pinyin(text, { type: 'all' })` for guaranteed 1-to-1 character alignment
 * without any punctuation drift, and applies manual pinyin overrides if provided.
 */
export function parseChineseRubyTokens(text: string, manualPinyin?: string): RubyToken[] {
  if (!text) return [];

  // Check if text has inline brackets like 汉(hàn)
  const inline = extractInlinePinyin(text);
  const targetText = inline.hasInlinePinyin ? inline.cleanText : text;
  const effectiveManualPinyin = inline.hasInlinePinyin
    ? inline.manualPinyin
    : manualPinyin;

  const manualList = parseManualPinyinSyllables(effectiveManualPinyin);

  // Use pinyin-pro with type: 'all' to get exact 1-to-1 tokens without punctuation offset
  const rawTokens = pinyin(targetText, {
    type: 'all',
    toneType: 'symbol',
  });

  const tokens: RubyToken[] = [];
  let zhIndex = 0;

  for (let i = 0; i < rawTokens.length; i++) {
    const item = rawTokens[i];
    const char = item.origin;

    if (item.isZh || CHINESE_CHAR_REGEX.test(char)) {
      let charPinyin = item.pinyin || '';
      let isManual = false;

      // Adverbial '地' heuristic: if preceded by adjective characters and not followed by noun/de, default to 'de'
      if (char === '地' && i > 0 && charPinyin === 'dì') {
        const prevChar = rawTokens[i - 1]?.origin || '';
        // Common adverbial adjectival endings: 认真地, 高兴地, 慢慢地, 轻轻地, 静静地, 飞快地, 满意地, 生气地, 渐渐地
        if (/[真兴快慢静轻细心急密急好早晚满生渐绝猛烈]/.test(prevChar)) {
          charPinyin = 'de';
        }
      }

      // If manual pinyin is specified for this Chinese character
      if (manualList.length > 0 && zhIndex < manualList.length && manualList[zhIndex]) {
        const override = manualList[zhIndex];
        if (override && override !== '-' && override !== '_') {
          charPinyin = override;
          isManual = charPinyin !== item.pinyin;
        }
      }

      tokens.push({
        id: `char-${i}-${char}`,
        type: 'chinese',
        char,
        pinyin: charPinyin,
        polyphonic: item.polyphonic && Array.isArray(item.polyphonic) ? item.polyphonic : [charPinyin],
        isManual,
      });
      zhIndex++;
    } else if (/^\s+$/.test(char)) {
      tokens.push({
        id: `space-${i}`,
        type: 'whitespace',
        char,
      });
    } else if (PUNCTUATION_REGEX.test(char)) {
      tokens.push({
        id: `punct-${i}`,
        type: 'punctuation',
        char,
      });
    } else {
      tokens.push({
        id: `other-${i}`,
        type: 'other',
        char,
      });
    }
  }

  return tokens;
}

/**
 * Returns detailed character-by-character breakdown for UI inspection and polyphonic correction.
 */
export function getChineseCharacterDetails(
  text: string,
  manualPinyin?: string
): ChineseCharDetail[] {
  if (!text) return [];

  const inline = extractInlinePinyin(text);
  const targetText = inline.hasInlinePinyin ? inline.cleanText : text;
  const effectiveManualPinyin = inline.hasInlinePinyin
    ? inline.manualPinyin
    : manualPinyin;

  const manualList = parseManualPinyinSyllables(effectiveManualPinyin);
  const rawTokens = pinyin(targetText, {
    type: 'all',
    toneType: 'symbol',
  });

  const result: ChineseCharDetail[] = [];
  let zhIndex = 0;

  for (let i = 0; i < rawTokens.length; i++) {
    const item = rawTokens[i];
    const char = item.origin;

    if (item.isZh || CHINESE_CHAR_REGEX.test(char)) {
      let autoPinyin = item.pinyin || '';
      if (char === '地' && i > 0 && autoPinyin === 'dì') {
        const prevChar = rawTokens[i - 1]?.origin || '';
        if (/[真兴快慢静轻细心急密急好早晚满生渐绝猛烈]/.test(prevChar)) {
          autoPinyin = 'de';
        }
      }

      let currentPinyin = autoPinyin;
      let isManual = false;

      if (manualList.length > 0 && zhIndex < manualList.length && manualList[zhIndex]) {
        const override = manualList[zhIndex];
        if (override && override !== '-' && override !== '_') {
          currentPinyin = override;
          isManual = currentPinyin !== autoPinyin;
        }
      }

      const polySet = new Set<string>();
      if (item.polyphonic && Array.isArray(item.polyphonic)) {
        item.polyphonic.forEach((p: string) => polySet.add(p));
      }
      if (autoPinyin) polySet.add(autoPinyin);
      if (currentPinyin) polySet.add(currentPinyin);

      result.push({
        char,
        charIndex: i,
        chineseIndex: zhIndex,
        currentPinyin,
        autoPinyin,
        isManual,
        polyphonic: Array.from(polySet),
      });

      zhIndex++;
    }
  }

  return result;
}

/**
 * Generates raw HTML ruby string for the text with optional manual pinyin
 */
export function getRubyHtml(text: string, manualPinyin?: string): string {
  if (!text) return '';
  const tokens = parseChineseRubyTokens(text, manualPinyin);
  return tokens
    .map((token) => {
      if (token.type === 'chinese') {
        return `<ruby>${token.char}<rt>${token.pinyin || ''}</rt></ruby>`;
      }
      return token.char;
    })
    .join('');
}

/**
 * Generates clean Pinyin line for title or subtitles (e.g. "Xiǎo māo diào yú")
 */
export function getPinyinSentence(text: string, manualPinyin?: string): string {
  if (manualPinyin && manualPinyin.trim()) {
    return manualPinyin.trim();
  }
  if (!text) return '';
  const tokens = parseChineseRubyTokens(text);
  return tokens
    .filter((t) => t.type === 'chinese' && t.pinyin)
    .map((t) => t.pinyin)
    .join(' ');
}

/**
 * Helper to escape HTML characters and format vocabulary notes
 */
function formatNotesHtml(notes: string): string {
  if (!notes) return '';
  const escaped = notes
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const lines = escaped.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return '';

  return lines
    .map((line) => {
      if (line.includes(';')) {
        const parts = line.split(/;\s*/).filter((p) => p.trim().length > 0);
        return `<div class="notes-tags-list">${parts
          .map((p) => `<span class="notes-chip">${p}</span>`)
          .join('')}</div>`;
      }
      return `<p class="notes-item">${line}</p>`;
    })
    .join('');
}

/**
 * Generates an interactive, illustrated digital storybook HTML file with embedded
 * Web Speech audio (Google Chinese voices), page-by-page flippable book mode,
 * click-to-pronounce characters, autoplay audiobook, study toggles, and print styling.
 */
export function generateStandaloneHtml(
  story: Story,
  settings?: Partial<DisplaySettings>,
  audioSettings?: Partial<AudioSettings>
): string {
  const pinyinColorMap = {
    vermilion: '#c2410c',
    blue: '#1d4ed8',
    neutral: '#57534e',
    green: '#15803d',
  };

  const selectedColor = settings?.pinyinColor || 'vermilion';
  const pinyinHex = pinyinColorMap[selectedColor] || '#c2410c';
  const initialRate = audioSettings?.rate || 0.9;
  const initialVoiceURI = audioSettings?.voiceURI || '';
  const hasAnyNotes = story.pages.some((p) => p.notes && p.notes.trim().length > 0);

  // Generate interactive ruby markup for each scene
  const pagesHtml = story.pages
    .map((page, idx) => {
      const interactiveRuby = parseChineseRubyTokens(page.chineseText, page.manualPinyin)
        .map((token) => {
          if (token.type === 'chinese') {
            return `<ruby class="ruby-char" data-char="${token.char}" onclick="speakSingleChar('${token.char}', this)" title="Clicca per ascoltare: ${token.char} (${token.pinyin || ''})"><span class="char-body">${token.char}</span><rt class="pinyin-rt">${token.pinyin || ''}</rt></ruby>`;
          } else if (token.type === 'punctuation') {
            return `<span class="punct-char">${token.char}</span>`;
          } else if (token.type === 'whitespace') {
            return `<span class="space-char"> </span>`;
          }
          return `<span class="other-char">${token.char}</span>`;
        })
        .join('');

      return `
      <section class="book-page-scene" id="scene-page-${idx + 1}" data-scene-index="${idx + 1}">
        <div class="scene-inner-card">
          <!-- Scene Top Header Bar -->
          <div class="scene-top-bar">
            <div class="scene-badge">
              <span class="scene-number">Scena ${idx + 1}</span>
              <span class="scene-total">di ${story.pages.length}</span>
              ${page.audioUrl ? `<span class="mp3-badge">MP3</span>` : ''}
            </div>
            <div class="scene-audio-actions">
              <button type="button" class="btn-scene-play ${page.audioUrl ? 'has-mp3' : ''}" data-default-label="${page.audioUrl ? 'Ascolta MP3' : 'Ascolta Scena'}" onclick="togglePlayScene(${idx + 1})" id="btn-play-scene-${idx + 1}">
                <svg class="icon-play" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
                <svg class="icon-pause" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style="display:none">
                  <rect x="6" y="4" width="4" height="16"></rect>
                  <rect x="14" y="4" width="4" height="16"></rect>
                </svg>
                <span class="play-label">${page.audioUrl ? 'Ascolta MP3' : 'Ascolta Scena'}</span>
              </button>
            </div>
          </div>

          <!-- Scene Layout: Illustration & Text -->
          <div class="scene-grid ${page.imageUrl ? 'has-image' : 'no-image'}">
            ${
              page.imageUrl
                ? `<div class="scene-image-column">
                    <div class="scene-image-frame">
                      <img src="${page.imageUrl}" alt="Illustrazione Scena ${idx + 1}" loading="lazy" />
                    </div>
                  </div>`
                : ''
            }
            <div class="scene-text-column">
              <!-- Interactive Chinese Ruby Box -->
              <div class="chinese-ruby-container">
                <div class="chinese-ruby-text" id="ruby-text-${idx + 1}">
                  ${interactiveRuby}
                </div>
              </div>

              <!-- Translation Box -->
              ${
                page.translation
                  ? `<div class="scene-translation-box" onclick="this.classList.toggle('revealed')">
                      <div class="trans-header">
                        <span class="trans-tag">Traduzione italiana</span>
                        <span class="trans-hint">(tocca per mostrare se sfocata)</span>
                      </div>
                      <p class="trans-content">${page.translation}</p>
                    </div>`
                  : ''
              }

              <!-- Vocabulary & Cultural Notes Box -->
              ${
                page.notes && page.notes.trim()
                  ? `<div class="scene-notes-box">
                      <div class="notes-header">
                        <span class="notes-tag">
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                          </svg>
                          Vocabolario &amp; Note
                        </span>
                      </div>
                      <div class="notes-content">
                        ${formatNotesHtml(page.notes)}
                      </div>
                    </div>`
                  : ''
              }
            </div>
          </div>

          <!-- Scene Footer Bar for Page Flipping -->
          <div class="scene-footer-bar">
            <button type="button" class="btn-nav btn-prev" onclick="goToPage(${idx})">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="15 18 9 12 15 6"></polyline>
              </svg>
              <span>${idx === 0 ? 'Copertina' : `Scena ${idx}`}</span>
            </button>
            <div class="scene-dots-progress">
              ${story.pages
                .map(
                  (_, dIdx) => `
                <button type="button" class="progress-dot ${dIdx === idx ? 'active' : ''}" onclick="goToPage(${dIdx + 1})" title="Vai a scena ${dIdx + 1}"></button>
              `
                )
                .join('')}
            </div>
            <button type="button" class="btn-nav btn-next ${idx === story.pages.length - 1 ? 'is-last' : ''}" onclick="${
              idx === story.pages.length - 1 ? 'goToPage(0)' : `goToPage(${idx + 2})`
            }">
              <span>${idx === story.pages.length - 1 ? 'Fine (Torna all\'inizio)' : `Scena ${idx + 2}`}</span>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </button>
          </div>
        </div>
      </section>
      `;
    })
    .join('\n');

  // Title ruby for cover
  const coverTitleRuby = parseChineseRubyTokens(story.title, story.titlePinyin)
    .map((token) => {
      if (token.type === 'chinese') {
        return `<ruby class="ruby-char" data-char="${token.char}" onclick="speakSingleChar('${token.char}', this)"><span class="char-body">${token.char}</span><rt class="pinyin-rt">${token.pinyin || ''}</rt></ruby>`;
      }
      return token.char;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="paper" data-size="large" data-pinyin="show" data-trans="show" data-notes="show">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${story.title} - ${story.titleTranslation || 'Libro Illustrato in Cinese'}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&family=Noto+Sans+SC:wght@400;500;700&family=Noto+Serif+SC:wght@400;600;700;900&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --font-display: 'Noto Serif SC', 'Songti SC', SimSun, serif;
      --font-calligraphy: 'Ma Shan Zheng', 'Noto Serif SC', cursive;
      --font-body: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      --pinyin-color: ${pinyinHex};

      /* Theme 1: Paper Warm / Avorio Elegante (Default) */
      --bg-canvas: #ebe3d5;
      --bg-book-card: #fffdf9;
      --bg-subtle: #f3ecde;
      --text-main: #141210;
      --text-muted: #4a433d;
      --border-color: #d1c4af;
      --ruby-box-bg: #faf5eb;
      --ruby-box-border: #ded2bd;
      --card-shadow: 0 14px 42px -8px rgba(45, 35, 20, 0.16), 0 0 0 1px rgba(75, 60, 40, 0.1);
      --accent-red: #b91c1c;
      --accent-red-hover: #991b1b;
      --trans-bg: #f6eee0;
      --trans-border: #b45309;
      --notes-bg: #f4ede0;
      --notes-border: #ded2bd;
      --notes-header: #854d0e;
      --notes-chip-bg: #fffbf5;
      --notes-chip-border: #d8cbb6;
      --notes-text: #292524;
      --pulse-bg: #fef08a;
      --pulse-color: #713f12;
      --pulse-glow: rgba(234, 179, 8, 0.35);
      --btn-hover-bg: #e5dac7;
      --char-size: 1.85rem;
      --pinyin-size: 0.52em;
    }

    /* Theme 2: White Studio / Bianco Nitido ad Alto Contrasto */
    [data-theme="white"] {
      --bg-canvas: #dbe2ea;
      --bg-book-card: #ffffff;
      --bg-subtle: #edf2f7;
      --text-main: #09090b;
      --text-muted: #334155;
      --border-color: #cbd5e1;
      --ruby-box-bg: #f8fafc;
      --ruby-box-border: #cbd5e1;
      --card-shadow: 0 14px 40px -8px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(15, 23, 42, 0.08);
      --accent-red: #dc2626;
      --accent-red-hover: #b91c1c;
      --trans-bg: #f1f5f9;
      --trans-border: #2563eb;
      --notes-bg: #f8fafc;
      --notes-border: #cbd5e1;
      --notes-header: #0284c7;
      --notes-chip-bg: #ffffff;
      --notes-chip-border: #cbd5e1;
      --notes-text: #0f172a;
      --pinyin-color: #dc2626;
      --pulse-bg: #fef08a;
      --pulse-color: #713f12;
      --pulse-glow: rgba(234, 179, 8, 0.4);
      --btn-hover-bg: #cbd5e1;
    }

    /* Theme 3: Sage Eye-Care / Verde Salvia Riposo */
    [data-theme="sage"] {
      --bg-canvas: #d6e2d8;
      --bg-book-card: #f4f8f5;
      --bg-subtle: #e5ede6;
      --text-main: #0f1d14;
      --text-muted: #334a3b;
      --border-color: #bfd0c3;
      --ruby-box-bg: #edf4ee;
      --ruby-box-border: #ccdcce;
      --card-shadow: 0 14px 40px -8px rgba(25, 45, 30, 0.14), 0 0 0 1px rgba(35, 60, 40, 0.1);
      --accent-red: #b91c1c;
      --accent-red-hover: #991b1b;
      --trans-bg: #e7f0e8;
      --trans-border: #15803d;
      --notes-bg: #ebf3ec;
      --notes-border: #bfd0c3;
      --notes-header: #15803d;
      --notes-chip-bg: #f6fbf7;
      --notes-chip-border: #bfd8c3;
      --notes-text: #0f1d14;
      --pinyin-color: #b91c1c;
      --pulse-bg: #bbf7d0;
      --pulse-color: #14532d;
      --pulse-glow: rgba(34, 197, 94, 0.4);
      --btn-hover-bg: #c9dacb;
    }

    /* Theme 4: Deep Dark OLED / Notturno ad Alta Leggibilità */
    [data-theme="dark"] {
      --bg-canvas: #090c14;
      --bg-book-card: #131927;
      --bg-subtle: #1d253a;
      --text-main: #ffffff;
      --text-muted: #cbd5e1;
      --border-color: #2e3a54;
      --ruby-box-bg: #0c101b;
      --ruby-box-border: #26334d;
      --card-shadow: 0 16px 44px -8px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.12);
      --accent-red: #ef4444;
      --accent-red-hover: #dc2626;
      --trans-bg: #1a2236;
      --trans-border: #38bdf8;
      --notes-bg: #111827;
      --notes-border: #2e3a54;
      --notes-header: #38bdf8;
      --notes-chip-bg: #1e293b;
      --notes-chip-border: #334155;
      --notes-text: #f1f5f9;
      --pinyin-color: #fb923c;
      --pulse-bg: #ea580c;
      --pulse-color: #ffffff;
      --pulse-glow: rgba(249, 115, 22, 0.6);
      --btn-hover-bg: #293652;
    }

    [data-size="medium"] {
      --char-size: 1.5rem;
      --pinyin-size: 0.5em;
    }
    [data-size="large"] {
      --char-size: 1.95rem;
      --pinyin-size: 0.52em;
    }
    [data-size="xlarge"] {
      --char-size: 2.35rem;
      --pinyin-size: 0.54em;
    }

    /* Pinyin Visibility */
    [data-pinyin="hide"] rt.pinyin-rt {
      display: none !important;
    }

    /* Translation Visibility */
    [data-trans="hide"] .scene-translation-box {
      display: none !important;
    }
    [data-trans="blur"] .scene-translation-box:not(.revealed) .trans-content {
      filter: blur(5px);
      user-select: none;
      transition: filter 0.2s ease;
    }

    /* Vocabulary & Notes Visibility */
    [data-notes="hide"] .scene-notes-box {
      display: none !important;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--bg-canvas);
      color: var(--text-main);
      font-family: var(--font-body);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      line-height: 1.5;
      transition: background-color 0.25s ease, color 0.25s ease;
    }

    /* Top Navigation Toolbar */
    .top-navbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: var(--bg-book-card);
      border-bottom: 1px solid var(--border-color);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
      padding: 0.6rem 1.25rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .brand-section {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .brand-stamp {
      width: 34px;
      height: 34px;
      background: #b91c1c;
      color: #ffffff;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-calligraphy);
      font-size: 1.25rem;
      box-shadow: 0 2px 4px rgba(185, 28, 28, 0.3);
      user-select: none;
    }
    .story-meta-title {
      font-family: var(--font-display);
      font-size: 1rem;
      font-weight: 700;
      color: var(--text-main);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 260px;
    }

    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .btn-tool {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.45rem 0.75rem;
      border-radius: 0.6rem;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text-main);
      background: var(--bg-subtle);
      border: 1px solid var(--border-color);
      cursor: pointer;
      transition: all 0.15s ease;
      user-select: none;
    }
    .btn-tool:hover {
      background: var(--border-color);
      transform: translateY(-1px);
    }
    .btn-tool.active {
      background: #b91c1c;
      color: #ffffff;
      border-color: #991b1b;
    }
    .btn-tool svg {
      width: 14px;
      height: 14px;
    }

    /* Selects */
    .select-tool {
      padding: 0.42rem 0.65rem;
      border-radius: 0.6rem;
      font-size: 0.8rem;
      font-weight: 500;
      color: var(--text-main);
      background: var(--bg-subtle);
      border: 1px solid var(--border-color);
      cursor: pointer;
      outline: none;
    }

    /* Main Book Stage */
    .book-stage {
      flex: 1;
      width: 100%;
      max-width: 1040px;
      margin: 0 auto;
      padding: 1.5rem 1rem 3rem;
    }

    /* View Modes */
    /* Mode: Paged Book (only active page visible) */
    .view-paged .book-page-scene,
    .view-paged .book-cover-page {
      display: none;
    }
    .view-paged .book-page-scene.current-page,
    .view-paged .book-cover-page.current-page {
      display: block;
      animation: pageTurnAnim 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    /* Mode: Continuous Scroll */
    .view-scroll .book-cover-page,
    .view-scroll .book-page-scene {
      display: block;
      margin-bottom: 2.5rem;
    }
    .view-scroll .scene-footer-bar {
      display: none;
    }

    @keyframes pageTurnAnim {
      from {
        opacity: 0;
        transform: translateY(8px) scale(0.99);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    /* Book Cover Card */
    .book-cover-page {
      background: var(--bg-book-card);
      border-radius: 1.5rem;
      border: 1px solid var(--border-color);
      box-shadow: var(--card-shadow);
      overflow: hidden;
      margin: 0 auto;
    }
    .cover-inner {
      padding: 3rem 2rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      position: relative;
    }
    .cover-inner::before {
      content: '';
      position: absolute;
      top: 1rem;
      left: 1rem;
      right: 1rem;
      bottom: 1rem;
      border: 1px dashed var(--border-color);
      border-radius: 1rem;
      pointer-events: none;
    }
    .cover-seal {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      background: rgba(185, 28, 28, 0.08);
      color: #b91c1c;
      border: 1px solid rgba(185, 28, 28, 0.2);
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      padding: 0.35rem 0.85rem;
      border-radius: 2rem;
      margin-bottom: 1.5rem;
    }
    .cover-title-ruby {
      font-family: var(--font-display);
      font-size: 2.5rem;
      line-height: 2.2;
      color: var(--text-main);
      margin-bottom: 0.75rem;
    }
    .cover-subtitle {
      font-size: 1.2rem;
      color: var(--text-muted);
      font-style: italic;
      margin-bottom: 2rem;
      max-width: 650px;
    }
    .cover-image-box {
      width: 100%;
      max-width: 580px;
      height: 340px;
      border-radius: 1.25rem;
      overflow: hidden;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
      margin-bottom: 2rem;
      border: 3px solid var(--bg-book-card);
      outline: 1px solid var(--border-color);
      background: var(--bg-subtle);
    }
    .cover-image-box img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .cover-action-buttons {
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
      justify-content: center;
      z-index: 2;
    }
    .btn-start-read {
      background: #b91c1c;
      color: #ffffff;
      padding: 0.85rem 1.75rem;
      border-radius: 1rem;
      font-size: 1rem;
      font-weight: 700;
      border: none;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
      box-shadow: 0 4px 14px rgba(185, 28, 28, 0.35);
      transition: all 0.2s ease;
    }
    .btn-start-read:hover {
      background: #991b1b;
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(185, 28, 28, 0.45);
    }
    .btn-start-audio {
      background: var(--bg-subtle);
      color: var(--text-main);
      padding: 0.85rem 1.5rem;
      border-radius: 1rem;
      font-size: 0.95rem;
      font-weight: 600;
      border: 1px solid var(--border-color);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
      transition: all 0.2s ease;
    }
    .btn-start-audio:hover {
      background: var(--border-color);
    }

    /* Scene Page Card (The Book Spread) */
    .book-page-scene {
      background: var(--bg-book-card);
      border-radius: 1.5rem;
      border: 1px solid var(--border-color);
      box-shadow: var(--card-shadow);
      overflow: hidden;
      margin: 0 auto;
    }
    .scene-inner-card {
      display: flex;
      flex-direction: column;
    }

    /* Scene Top Bar */
    .scene-top-bar {
      padding: 0.85rem 1.5rem;
      background: var(--bg-subtle);
      border-bottom: 1px solid var(--border-color);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .scene-badge {
      display: flex;
      align-items: baseline;
      gap: 0.35rem;
    }
    .scene-number {
      font-weight: 700;
      font-size: 0.95rem;
      color: var(--text-main);
    }
    .scene-total {
      font-size: 0.82rem;
      color: var(--text-muted);
    }

    .btn-scene-play {
      background: #b91c1c;
      color: #ffffff;
      border: none;
      padding: 0.45rem 0.9rem;
      border-radius: 0.65rem;
      font-size: 0.82rem;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      cursor: pointer;
      transition: all 0.15s ease;
      box-shadow: 0 2px 6px rgba(185, 28, 28, 0.25);
    }
    .btn-scene-play:hover {
      background: #991b1b;
      transform: translateY(-1px);
    }
    .btn-scene-play.playing {
      background: #15803d;
    }
    .btn-scene-play.has-mp3 {
      background: #047857;
      box-shadow: 0 2px 6px rgba(4, 120, 87, 0.25);
    }
    .btn-scene-play.has-mp3:hover {
      background: #065f46;
    }
    .btn-scene-play.has-mp3.playing {
      background: #b91c1c;
    }
    .mp3-badge {
      display: inline-block;
      margin-left: 0.35rem;
      padding: 0.1rem 0.45rem;
      font-size: 0.65rem;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #065f46;
      background: #d1fae5;
      border: 1px solid #a7f3d0;
      border-radius: 999px;
      vertical-align: middle;
    }

    /* Scene Grid Layout */
    .scene-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 2rem;
      padding: 2rem;
    }
    .scene-grid.has-image {
      grid-template-columns: 1fr;
    }
    @media (min-width: 820px) {
      .scene-grid.has-image {
        grid-template-columns: 42% 1fr;
        align-items: center;
      }
    }

    .scene-image-frame {
      width: 100%;
      height: 380px;
      border-radius: 1.25rem;
      overflow: hidden;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
      background: var(--bg-subtle);
      border: 1px solid var(--border-color);
    }
    .scene-image-frame img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .scene-text-column {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    /* Chinese Ruby Typography */
    .chinese-ruby-container {
      background: var(--ruby-box-bg);
      padding: 1.5rem;
      border-radius: 1.15rem;
      border: 1px solid var(--ruby-box-border);
      box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.04);
      transition: background-color 0.2s ease, border-color 0.2s ease;
    }
    .chinese-ruby-text {
      font-family: var(--font-display);
      font-size: var(--char-size);
      line-height: 2.35;
      color: var(--text-main);
      word-break: break-word;
    }

    ruby.ruby-char {
      ruby-align: center;
      ruby-position: over;
      display: inline-flex;
      flex-direction: column-reverse;
      vertical-align: bottom;
      margin: 0 0.12em 0.3em 0.12em;
      text-align: center;
      cursor: pointer;
      border-radius: 0.4rem;
      padding: 0.05em 0.15em;
      transition: all 0.15s ease;
      user-select: none;
    }
    ruby.ruby-char:hover {
      background-color: rgba(185, 28, 28, 0.14);
      transform: translateY(-2px);
    }
    [data-theme="dark"] ruby.ruby-char:hover {
      background-color: rgba(251, 146, 60, 0.22);
    }
    ruby.ruby-char.spoken-pulse {
      background-color: var(--pulse-bg) !important;
      color: var(--pulse-color) !important;
      transform: scale(1.1);
      box-shadow: 0 2px 10px var(--pulse-glow);
    }

    rt.pinyin-rt {
      font-family: var(--font-body);
      font-size: var(--pinyin-size);
      font-weight: 700;
      color: var(--pinyin-color);
      line-height: 1.15;
      user-select: none;
      letter-spacing: 0.02em;
    }
    .char-body {
      display: block;
      font-feature-settings: "palt";
      font-weight: 600;
    }
    .punct-char {
      margin: 0 0.1em;
      color: var(--text-main);
    }

    /* Translation Box */
    .scene-translation-box {
      background: var(--trans-bg);
      border-left: 4px solid var(--trans-border);
      border-top: 1px solid var(--border-color);
      border-right: 1px solid var(--border-color);
      border-bottom: 1px solid var(--border-color);
      border-radius: 0.85rem;
      padding: 1.1rem 1.35rem;
      position: relative;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .scene-translation-box:hover {
      background: var(--bg-subtle);
    }
    .trans-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 0.45rem;
    }
    .trans-tag {
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: var(--text-muted);
    }
    .trans-hint {
      font-size: 0.74rem;
      color: var(--text-muted);
      font-style: italic;
    }
    .trans-content {
      font-size: 1.08rem;
      color: var(--text-main);
      line-height: 1.65;
      font-weight: 500;
    }

    /* Vocabulary & Notes Box */
    .scene-notes-box {
      background: var(--notes-bg);
      border: 1px solid var(--notes-border);
      border-radius: 0.85rem;
      padding: 0.85rem 1.15rem;
      transition: all 0.2s ease;
    }
    .notes-header {
      display: flex;
      align-items: center;
      margin-bottom: 0.45rem;
    }
    .notes-tag {
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: var(--notes-header);
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }
    .notes-content {
      font-size: 0.95rem;
      color: var(--notes-text);
      line-height: 1.55;
    }
    .notes-tags-list {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .notes-chip {
      display: inline-block;
      background: var(--notes-chip-bg);
      border: 1px solid var(--notes-chip-border);
      padding: 0.25rem 0.65rem;
      border-radius: 0.55rem;
      font-size: 0.88rem;
      color: var(--notes-text);
      font-weight: 500;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
    }
    .notes-item {
      margin-bottom: 0.3rem;
    }
    .notes-item:last-child {
      margin-bottom: 0;
    }

    /* Scene Footer Navigation */
    .scene-footer-bar {
      padding: 1rem 1.5rem;
      background: var(--bg-subtle);
      border-top: 1px solid var(--border-color);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .btn-nav {
      background: var(--bg-book-card);
      border: 1px solid var(--border-color);
      color: var(--text-main);
      padding: 0.55rem 1.1rem;
      border-radius: 0.75rem;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      transition: all 0.15s ease;
    }
    .btn-nav:hover {
      background: #b91c1c;
      color: #ffffff;
      border-color: #991b1b;
      transform: translateY(-1px);
    }
    .btn-next.is-last {
      background: #15803d;
      color: #ffffff;
      border-color: #166534;
    }

    .scene-dots-progress {
      display: flex;
      align-items: center;
      gap: 0.45rem;
    }
    .progress-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--border-color);
      border: none;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .progress-dot:hover {
      background: var(--text-muted);
      transform: scale(1.2);
    }
    .progress-dot.active {
      background: #b91c1c;
      width: 24px;
      border-radius: 6px;
    }

    /* Audio Waves Indicator */
    .audio-waves {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      height: 14px;
      margin-left: 4px;
    }
    .audio-waves span {
      width: 3px;
      height: 100%;
      background: currentColor;
      border-radius: 2px;
      animation: wave 1s ease-in-out infinite alternate;
    }
    .audio-waves span:nth-child(2) { animation-delay: 0.2s; }
    .audio-waves span:nth-child(3) { animation-delay: 0.4s; }
    @keyframes wave {
      0% { height: 3px; }
      100% { height: 14px; }
    }

    /* Print Styles */
    @media print {
      body {
        background: #ffffff !important;
        color: #000000 !important;
        padding: 0 !important;
      }
      .top-navbar, .scene-footer-bar, .scene-audio-actions, .cover-action-buttons {
        display: none !important;
      }
      .book-stage {
        max-width: 100% !important;
        padding: 0 !important;
      }
      .book-cover-page, .book-page-scene {
        display: block !important;
        box-shadow: none !important;
        border: none !important;
        page-break-after: always;
        break-after: page;
        margin-bottom: 2rem !important;
      }
      .scene-grid.has-image {
        grid-template-columns: 35% 1fr !important;
      }
      .scene-image-frame {
        height: 260px !important;
      }
      .scene-notes-box {
        background: #f8f9fa !important;
        border: 1px solid #dee2e6 !important;
        color: #000000 !important;
        page-break-inside: avoid;
      }
      .notes-chip {
        background: #ffffff !important;
        border: 1px solid #ced4da !important;
        color: #000000 !important;
      }
    }
  </style>
</head>
<body class="view-paged">

  <!-- Top Sticky Navigation Bar -->
  <header class="top-navbar">
    <div class="brand-section">
      <div class="brand-stamp" title="Storie Cinesi con Ruby Pinyin">语</div>
      <div>
        <h1 class="story-meta-title">${story.title}</h1>
        <div style="font-size:0.75rem; color:var(--text-muted)">
          <span id="page-counter-badge">Copertina</span> • ${story.level || 'Lettura Cinese'}
        </div>
      </div>
    </div>

    <div class="toolbar-actions">
      <!-- Reading Mode: Book Flip vs Continuous Scroll -->
      <button type="button" class="btn-tool active" id="btn-mode-paged" onclick="setViewMode('paged')" title="Modalità Libro: Sfoglia pagina per pagina">
        📖 Libro
      </button>
      <button type="button" class="btn-tool" id="btn-mode-scroll" onclick="setViewMode('scroll')" title="Modalità Continua: Mostra tutte le scene a scorrimento">
        📜 Continua
      </button>

      <!-- Toggle Pinyin -->
      <button type="button" class="btn-tool" id="btn-toggle-pinyin" onclick="togglePinyin()" title="Mostra o nascondi il pinyin">
        拼 Pinyin
      </button>

      <!-- Toggle Translation -->
      <button type="button" class="btn-tool" id="btn-toggle-trans" onclick="cycleTranslationMode()" title="Traduzione: Mostra, Sfoca o Nascondi">
        <span id="label-trans-mode">IT: Mostra</span>
      </button>

      <!-- Toggle Vocabulary Notes -->
      ${
        hasAnyNotes
          ? `<button type="button" class="btn-tool" id="btn-toggle-notes" onclick="toggleNotes()" title="Mostra o nascondi le note e il vocabolario">
        📝 Note
      </button>`
          : ''
      }

      <!-- Autoplay Audiobook -->
      <button type="button" class="btn-tool" id="btn-autoplay-book" onclick="toggleAutoPlayBook()" title="Audiolibro: Ascolta tutto il libro in sequenza con volta-pagina automatico">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <polygon points="5 3 19 12 5 21 5 3"></polygon>
        </svg>
        <span id="autoplay-label">Audiolibro</span>
      </button>

      <!-- Speech Speed -->
      <select class="select-tool" id="select-speech-rate" onchange="changeSpeechRate(this.value)" title="Velocità audio vocale">
        <option value="0.75" ${initialRate === 0.75 ? 'selected' : ''}>0.75x Lento</option>
        <option value="0.9" ${initialRate === 0.9 ? 'selected' : ''}>0.9x Racconto</option>
        <option value="1.0" ${initialRate === 1.0 ? 'selected' : ''}>1.0x Normale</option>
        <option value="1.25" ${initialRate === 1.25 ? 'selected' : ''}>1.25x Veloce</option>
      </select>

      <!-- Voices dropdown -->
      <select class="select-tool" id="select-voice" onchange="changeVoice(this.value)" title="Seleziona voce Google o di sistema" style="max-width:140px">
        <option value="">Voce Cinese Automatica</option>
      </select>

      <!-- Theme Selector -->
      <select class="select-tool" id="select-theme" onchange="changeTheme(this.value)" title="Tema e contrasto di lettura">
        <option value="paper">📜 Carta Avorio (Bilanciato)</option>
        <option value="white">⚪ Bianco Studio (Alto Contrasto)</option>
        <option value="sage">🌿 Salvia (Riposo Visivo)</option>
        <option value="dark">🌙 Notte (Alta Leggibilità)</option>
      </select>

      <!-- Print -->
      <button type="button" class="btn-tool" onclick="window.print()" title="Stampa o Salva in PDF">
        🖨️ Stampa
      </button>
    </div>
  </header>

  <!-- Main Stage Container -->
  <main class="book-stage" id="book-container">

    <!-- Cover Page (Index 0) -->
    <section class="book-cover-page current-page" id="book-cover" data-scene-index="0">
      <div class="cover-inner">
        <div class="cover-seal">
          <span>🇨🇳</span>
          <span>${story.level || 'Racconto in Cinese'}</span>
          <span>• ${story.pages.length} Scene</span>
        </div>

        <h2 class="cover-title-ruby">${coverTitleRuby}</h2>
        <p class="cover-subtitle">${story.titleTranslation || ''}</p>

        <div class="cover-image-box">
          <img src="${story.coverImage || story.pages[0]?.imageUrl || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=1000'}" alt="${story.title}" />
        </div>

        <div class="cover-action-buttons">
          <button type="button" class="btn-start-read" onclick="goToPage(1)">
            <span>Inizia a Leggere</span>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
          <button type="button" class="btn-start-audio" onclick="startAudioFromBeginning()">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <polygon points="5 3 19 12 5 21 5 3"></polygon>
            </svg>
            <span>Ascolta dall'inizio</span>
          </button>
        </div>
      </div>
    </section>

    <!-- Scene Pages (Indices 1..N) -->
    ${pagesHtml}

  </main>

  <footer style="text-align: center; padding: 2rem 1rem; color: var(--text-muted); font-size: 0.85rem;">
    <p>Libro Interattivo con Ruby Pinyin e Sintesi Vocale • Clicca sui singoli caratteri per ascoltarne la pronuncia</p>
  </footer>

  <!-- Raw Story Data for Interactive Engine -->
  <script id="story-data" type="application/json">
    ${JSON.stringify(story).replace(/<\/script/gi, '<\\/script')}
  </script>

  <!-- Interactive Reader & Google Speech / Custom MP3 Audio Engine -->
  <script>
    // --- State & Config ---
    const STORY = JSON.parse(document.getElementById('story-data').textContent);
    let currentPageIndex = 0; // 0 = cover, 1..N = scenes
    let currentViewMode = 'paged'; // 'paged' | 'scroll'
    let isSpeaking = false;
    let currentAudio = null;
    let autoPlayingBook = false;
    let speechRate = ${initialRate};
    let selectedVoiceURI = "${initialVoiceURI}";
    let availableVoices = [];

    // --- Web Audio Soft Page Turn Sound ---
    const audioCtx = (window.AudioContext || window.webkitAudioContext) ? new (window.AudioContext || window.webkitAudioContext)() : null;
    function playPageTurnSound() {
      if (!audioCtx) return;
      try {
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const bufferSize = audioCtx.sampleRate * 0.08;
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 600;
        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        noise.start();
      } catch (e) {
        // audio muted or unsupported
      }
    }

    // --- Speech Synthesis Engine ---
    function loadVoices() {
      if (!('speechSynthesis' in window)) return;
      const allVoices = window.speechSynthesis.getVoices();
      availableVoices = allVoices.filter(v => v.lang.startsWith('zh') || v.lang.includes('cmn') || v.lang.includes('zho'));

      const select = document.getElementById('select-voice');
      if (!select) return;
      select.innerHTML = '<option value="">Voce Cinese Automatica</option>';

      availableVoices.forEach(v => {
        const isGoogle = v.name.toLowerCase().includes('google');
        const opt = document.createElement('option');
        opt.value = v.voiceURI;
        opt.textContent = (isGoogle ? '⭐ ' : '') + v.name;
        if (selectedVoiceURI && v.voiceURI === selectedVoiceURI) {
          opt.selected = true;
        } else if (!selectedVoiceURI && isGoogle && (v.lang === 'zh-CN' || v.lang.startsWith('zh'))) {
          opt.selected = true;
          selectedVoiceURI = v.voiceURI;
        }
        select.appendChild(opt);
      });
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
      loadVoices();
    }

    function getSelectedVoice() {
      if (!availableVoices.length && 'speechSynthesis' in window) {
        availableVoices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('zh'));
      }
      if (selectedVoiceURI) {
        const found = availableVoices.find(v => v.voiceURI === selectedVoiceURI);
        if (found) return found;
      }
      // Prioritize Google Chinese voice
      const googleVoice = availableVoices.find(v => v.name.toLowerCase().includes('google'));
      if (googleVoice) return googleVoice;
      return availableVoices[0] || null;
    }

    function stopCurrentSpeech() {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (currentAudio) {
        currentAudio.onended = null;
        currentAudio.onerror = null;
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio = null;
      }
      isSpeaking = false;
      document.querySelectorAll('.btn-scene-play').forEach(btn => {
        btn.classList.remove('playing');
        btn.querySelector('.icon-play').style.display = 'inline';
        btn.querySelector('.icon-pause').style.display = 'none';
        btn.querySelector('.play-label').textContent = btn.getAttribute('data-default-label') || 'Ascolta Scena';
      });
      document.getElementById('autoplay-label').textContent = 'Audiolibro';
      document.getElementById('btn-autoplay-book').classList.remove('active');
    }

    // Speak single character when clicked
    function speakSingleChar(char, el) {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();

      // Visual pulse
      if (el) {
        el.classList.add('spoken-pulse');
        setTimeout(() => el.classList.remove('spoken-pulse'), 500);
      }

      const utter = new SpeechSynthesisUtterance(char);
      utter.lang = 'zh-CN';
      utter.rate = speechRate * 0.9;
      const v = getSelectedVoice();
      if (v) utter.voice = v;
      window.speechSynthesis.speak(utter);
    }

    // Play or Stop Scene (supports custom MP3 or Google Speech TTS)
    function togglePlayScene(sceneNum) {
      const pageIndex = sceneNum - 1;
      const pageData = STORY.pages[pageIndex];
      if (!pageData) return;

      const playBtn = document.getElementById('btn-play-scene-' + sceneNum);

      if (isSpeaking && playBtn.classList.contains('playing')) {
        stopCurrentSpeech();
        return;
      }

      const wasAutoPlaying = autoPlayingBook;
      stopCurrentSpeech();
      if (wasAutoPlaying) {
        autoPlayingBook = true;
        document.getElementById('autoplay-label').textContent = 'Ferma Audiolibro';
        document.getElementById('btn-autoplay-book').classList.add('active');
      }

      const onSceneFinished = () => {
        isSpeaking = false;
        currentAudio = null;
        playBtn.classList.remove('playing');
        playBtn.querySelector('.icon-play').style.display = 'inline';
        playBtn.querySelector('.icon-pause').style.display = 'none';
        playBtn.querySelector('.play-label').textContent = playBtn.getAttribute('data-default-label') || 'Ascolta Scena';

        // Autoplay next scene if in audiobook mode
        if (autoPlayingBook) {
          if (sceneNum < STORY.pages.length) {
            setTimeout(() => {
              if (autoPlayingBook) {
                goToPage(sceneNum + 1);
                autoPlayingBook = true;
                document.getElementById('autoplay-label').textContent = 'Ferma Audiolibro';
                document.getElementById('btn-autoplay-book').classList.add('active');
                togglePlayScene(sceneNum + 1);
              }
            }, 900);
          } else {
            autoPlayingBook = false;
            document.getElementById('autoplay-label').textContent = 'Audiolibro';
            document.getElementById('btn-autoplay-book').classList.remove('active');
          }
        }
      };

      // Priority 1: Custom MP3 / Audio embedded or linked
      if (pageData.audioUrl && pageData.audioUrl.trim()) {
        const audio = new Audio(pageData.audioUrl);
        audio.playbackRate = Math.max(0.5, Math.min(2.0, speechRate));
        if ('preservesPitch' in audio) audio.preservesPitch = true;
        currentAudio = audio;
        isSpeaking = true;
        playBtn.classList.add('playing');
        playBtn.querySelector('.icon-play').style.display = 'none';
        playBtn.querySelector('.icon-pause').style.display = 'inline';
        playBtn.querySelector('.play-label').textContent = 'Interrompi';

        audio.onended = onSceneFinished;
        audio.onerror = () => {
          stopCurrentSpeech();
          alert('Impossibile riprodurre l\\'audio MP3 di questa scena.');
        };
        audio.play().catch(() => {
          stopCurrentSpeech();
        });
        return;
      }

      if (!('speechSynthesis' in window)) {
        alert('Sintesi vocale non supportata in questo browser.');
        return;
      }

      const utter = new SpeechSynthesisUtterance(pageData.chineseText);
      utter.lang = 'zh-CN';
      utter.rate = speechRate;
      const v = getSelectedVoice();
      if (v) utter.voice = v;

      utter.onstart = () => {
        isSpeaking = true;
        playBtn.classList.add('playing');
        playBtn.querySelector('.icon-play').style.display = 'none';
        playBtn.querySelector('.icon-pause').style.display = 'inline';
        playBtn.querySelector('.play-label').textContent = 'Interrompi';
      };

      utter.onend = onSceneFinished;

      utter.onerror = () => {
        stopCurrentSpeech();
      };

      window.speechSynthesis.speak(utter);
    }

    // Audiobook: Play entire book from current page or start
    function toggleAutoPlayBook() {
      if (autoPlayingBook) {
        autoPlayingBook = false;
        stopCurrentSpeech();
        return;
      }

      autoPlayingBook = true;
      document.getElementById('autoplay-label').textContent = 'Ferma Audiolibro';
      document.getElementById('btn-autoplay-book').classList.add('active');

      if (currentPageIndex === 0) {
        goToPage(1);
        setTimeout(() => togglePlayScene(1), 300);
      } else {
        togglePlayScene(currentPageIndex);
      }
    }

    function startAudioFromBeginning() {
      goToPage(1);
      setTimeout(() => {
        toggleAutoPlayBook();
      }, 350);
    }

    // --- Page Flipping & Navigation ---
    function goToPage(targetIndex) {
      stopCurrentSpeech();
      playPageTurnSound();

      currentPageIndex = Math.max(0, Math.min(STORY.pages.length, targetIndex));

      // Update badge
      const badge = document.getElementById('page-counter-badge');
      if (badge) {
        badge.textContent = currentPageIndex === 0 ? 'Copertina' : 'Scena ' + currentPageIndex + ' di ' + STORY.pages.length;
      }

      // If in paged mode, activate target card
      if (currentViewMode === 'paged') {
        document.querySelectorAll('.book-cover-page, .book-page-scene').forEach(card => {
          card.classList.remove('current-page');
        });

        if (currentPageIndex === 0) {
          document.getElementById('book-cover').classList.add('current-page');
        } else {
          const sceneCard = document.getElementById('scene-page-' + currentPageIndex);
          if (sceneCard) sceneCard.classList.add('current-page');
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        // Continuous scroll mode: scroll to element
        const targetEl = currentPageIndex === 0 ? document.getElementById('book-cover') : document.getElementById('scene-page-' + currentPageIndex);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }

    // Mode Switcher (Paged vs Scroll)
    function setViewMode(mode) {
      currentViewMode = mode;
      document.body.className = mode === 'paged' ? 'view-paged' : 'view-scroll';
      document.getElementById('btn-mode-paged').classList.toggle('active', mode === 'paged');
      document.getElementById('btn-mode-scroll').classList.toggle('active', mode === 'scroll');

      if (mode === 'paged') {
        goToPage(currentPageIndex);
      }
    }

    // Display Toggles
    function togglePinyin() {
      const current = document.documentElement.getAttribute('data-pinyin');
      const next = current === 'hide' ? 'show' : 'hide';
      document.documentElement.setAttribute('data-pinyin', next);
      document.getElementById('btn-toggle-pinyin').classList.toggle('active', next === 'hide');
    }

    let transModes = ['show', 'blur', 'hide'];
    let transIndex = 0;
    function cycleTranslationMode() {
      transIndex = (transIndex + 1) % transModes.length;
      const mode = transModes[transIndex];
      document.documentElement.setAttribute('data-trans', mode);
      const labels = { show: 'IT: Mostra', blur: 'IT: Sfoca', hide: 'IT: Nascondi' };
      document.getElementById('label-trans-mode').textContent = labels[mode];
    }

    function toggleNotes() {
      const current = document.documentElement.getAttribute('data-notes');
      const next = current === 'hide' ? 'show' : 'hide';
      document.documentElement.setAttribute('data-notes', next);
      const btn = document.getElementById('btn-toggle-notes');
      if (btn) btn.classList.toggle('active', next === 'hide');
    }

    function changeSpeechRate(val) {
      speechRate = parseFloat(val) || 0.9;
      if (currentAudio) {
        currentAudio.playbackRate = Math.max(0.5, Math.min(2.0, speechRate));
      }
    }

    function changeVoice(val) {
      selectedVoiceURI = val;
    }

    function changeTheme(val) {
      document.documentElement.setAttribute('data-theme', val);
    }

    // --- Keyboard Navigation ---
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (currentPageIndex < STORY.pages.length) goToPage(currentPageIndex + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (currentPageIndex > 0) goToPage(currentPageIndex - 1);
      } else if (e.key === ' ' && e.target === document.body) {
        e.preventDefault();
        if (currentPageIndex > 0) {
          togglePlayScene(currentPageIndex);
        } else {
          goToPage(1);
        }
      }
    });

    // --- Touch Swipe Navigation ---
    let touchStartX = 0;
    let touchStartY = 0;
    document.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
      touchStartY = e.changedTouches[0].screenY;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      const diffX = e.changedTouches[0].screenX - touchStartX;
      const diffY = e.changedTouches[0].screenY - touchStartY;
      if (Math.abs(diffX) > 60 && Math.abs(diffY) < 50 && currentViewMode === 'paged') {
        if (diffX < 0 && currentPageIndex < STORY.pages.length) {
          goToPage(currentPageIndex + 1); // Swipe left -> next page
        } else if (diffX > 0 && currentPageIndex > 0) {
          goToPage(currentPageIndex - 1); // Swipe right -> prev page
        }
      }
    }, { passive: true });
  </script>
</body>
</html>`;
}

