import React, { useMemo } from 'react';
import { parseChineseRubyTokens } from '../utils/pinyin';
import { DisplaySettings } from '../types';

interface RubyDisplayProps {
  text: string;
  manualPinyin?: string;
  settings: DisplaySettings;
  activeCharIndex?: number | null;
  onCharClick?: (char: string, pinyin?: string) => void;
  className?: string;
}

export const RubyDisplay: React.FC<RubyDisplayProps> = ({
  text,
  manualPinyin,
  settings,
  activeCharIndex,
  onCharClick,
  className = '',
}) => {
  const tokens = useMemo(
    () => parseChineseRubyTokens(text, manualPinyin),
    [text, manualPinyin]
  );

  const sizeClassMap = {
    medium: 'text-2xl leading-[2.6rem]',
    large: 'text-3xl sm:text-4xl leading-[3.2rem] sm:leading-[3.8rem]',
    xlarge: 'text-4xl sm:text-5xl leading-[4.2rem] sm:leading-[5rem]',
  };

  const fontClassMap = {
    serif: 'font-chinese',
    sans: 'font-chinese-sans',
    calligraphy: 'font-chinese-calligraphy',
  };

  const pinyinColorClass = `pinyin-${settings.pinyinColor || 'vermilion'}`;
  const hidePinyinClass = !settings.showPinyin ? 'hide-pinyin' : '';

  let chineseCharCounter = 0;

  return (
    <div
      className={`select-text transition-all ${fontClassMap[settings.fontFamily]} ${
        sizeClassMap[settings.characterSize]
      } ${pinyinColorClass} ${hidePinyinClass} ${className}`}
    >
      {tokens.map((token, idx) => {
        if (token.type === 'chinese') {
          const currentCharIndex = chineseCharCounter;
          chineseCharCounter++;
          const isSpeaking = activeCharIndex === currentCharIndex;

          return (
            <ruby
              key={token.id || idx}
              onClick={() => onCharClick?.(token.char, token.pinyin)}
              className={`interactive-char group ${isSpeaking ? 'active-speaking' : ''}`}
              title={`${token.char} [${token.pinyin || ''}] - Clicca per ascoltare`}
            >
              <span className="text-stone-900 group-hover:text-amber-800 transition-colors">
                {token.char}
              </span>
              <rt className="font-sans tracking-wide">
                {token.pinyin}
              </rt>
            </ruby>
          );
        }

        if (token.type === 'whitespace') {
          return (
            <span key={token.id || idx} className="inline-block w-2">
              {' '}
            </span>
          );
        }

        if (token.type === 'punctuation') {
          return (
            <span
              key={token.id || idx}
              className="chinese-punctuation text-stone-700 font-sans"
            >
              {token.char}
            </span>
          );
        }

        return (
          <span key={token.id || idx} className="text-stone-800 font-sans text-base inline-block mx-0.5">
            {token.char}
          </span>
        );
      })}
    </div>
  );
};
