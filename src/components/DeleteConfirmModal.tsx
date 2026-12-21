import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { Story } from '../types';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  story: Story | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  story,
  onClose,
  onConfirm,
}) => {
  if (!isOpen || !story) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between bg-red-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-red-600 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">
                Elimina storia
              </h3>
              <p className="text-xs text-stone-500">
                Conferma di eliminazione
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 p-1.5 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <p className="text-sm text-stone-700 leading-relaxed">
            Sei sicuro di voler eliminare definitivamente la storia:
          </p>

          <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200">
            <p className="font-bold text-stone-900 text-base">
              {story.title}
            </p>
            {story.titleTranslation && (
              <p className="text-xs text-stone-600 italic mt-0.5">
                {story.titleTranslation}
              </p>
            )}
            <p className="text-[11px] text-stone-400 mt-2">
              {story.pages.length} {story.pages.length === 1 ? 'scena' : 'scene'} • {story.level || 'Livello non specificato'}
            </p>
          </div>

          <p className="text-xs text-red-600 font-medium">
            Questa operazione non potrà essere annullata. Tutti i testi e le immagini associate verranno rimossi.
          </p>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-stone-100 bg-stone-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-xl transition-colors"
          >
            Annulla
          </button>
          <button
            type="button"
            id="btn-confirm-delete-story"
            onClick={onConfirm}
            className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 active:scale-98 rounded-xl shadow-xs flex items-center gap-1.5 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Elimina definitivamente</span>
          </button>
        </div>
      </div>
    </div>
  );
};
