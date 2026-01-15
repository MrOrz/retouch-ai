import React, { useState } from 'react';
import { BoundingBox } from '../types';
import { Wand2, Trash2 } from 'lucide-react';
import { refinePrompt } from '../services/geminiService';

interface Props {
  index: number;
  item: BoundingBox;
  onDelete: (id: string) => void;
  onUpdate: (id: string, newText: string) => void;
}

export const RetouchItem: React.FC<Props> = ({ index, item, onDelete, onUpdate }) => {
  const [isRefining, setIsRefining] = useState(false);

  const handleRefine = async () => {
    if (!item.prompt) return;
    setIsRefining(true);
    try {
      const refined = await refinePrompt(item.prompt);
      onUpdate(item.id, refined);
    } catch (e) {
      console.error(e);
    } finally {
      setIsRefining(false);
    }
  };

  return (
    <div className="flex gap-3 items-start p-3 bg-zinc-900 rounded-lg border border-zinc-800 animate-in fade-in slide-in-from-bottom-2">
      <div className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded bg-red-500 text-white font-bold text-xs mt-2">
        {index + 1}
      </div>
      
      <div className="flex-grow space-y-2">
        <textarea
          className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-500 resize-none focus:outline-none focus:ring-1 focus:ring-zinc-700 rounded p-1"
          rows={2}
          value={item.prompt}
          onChange={(e) => onUpdate(item.id, e.target.value)}
          placeholder="Describe the edit (e.g., remove blemish)..."
        />
        
        <div className="flex gap-2">
          <button
            onClick={handleRefine}
            disabled={isRefining || !item.prompt}
            className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 disabled:opacity-50 transition-colors"
          >
            <Wand2 size={12} className={isRefining ? "animate-spin" : ""} />
            {isRefining ? "Refining..." : "AI Refine"}
          </button>
        </div>
      </div>

      <button 
        onClick={() => onDelete(item.id)}
        className="text-zinc-500 hover:text-red-400 transition-colors p-1"
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
};
