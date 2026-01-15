import React from 'react';
import { BoundingBox } from '../types';
import { RetouchItem } from './RetouchItem';
import { Sparkles, Play, Plus, ChevronUp, ChevronDown, Share, Loader2 } from 'lucide-react';

interface Props {
  boxes: BoundingBox[];
  onDeleteBox: (id: string) => void;
  onUpdateBox: (id: string, prompt: string) => void;
  onAutoDetect: () => void;
  onGenerate: () => void;
  onExport: () => void;
  isProcessing: boolean;
  isExporting: boolean;
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  canGenerate: boolean;
}

export const ControlPanel: React.FC<Props> = ({
  boxes,
  onDeleteBox,
  onUpdateBox,
  onAutoDetect,
  onGenerate,
  onExport,
  isProcessing,
  isExporting,
  isOpen,
  setIsOpen,
  canGenerate
}) => {
  return (
    <div 
      className={`fixed bottom-0 left-0 right-0 bg-zinc-950 border-t border-zinc-800 shadow-2xl transition-all duration-300 ease-in-out z-20 flex flex-col ${isOpen ? 'h-[60vh] md:h-[500px]' : 'h-24 md:h-20'}`}
    >
      {/* Header / Toggle Handle */}
      <div 
        className="flex items-center justify-between px-6 py-4 cursor-pointer hover:bg-zinc-900/50 transition-colors"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-zinc-100 uppercase tracking-wider">
            Edit Plan
          </h2>
          <span className="bg-zinc-800 text-zinc-400 text-xs px-2 py-0.5 rounded-full">
            {boxes.length} edits
          </span>
        </div>
        <div className="flex items-center gap-4 text-zinc-400">
           {isOpen ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
        </div>
      </div>

      {/* Content Area */}
      <div className={`flex-1 overflow-hidden flex flex-col ${!isOpen && 'hidden'}`}>
        
        {/* Scrollable List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {boxes.length === 0 ? (
            <div className="text-center text-zinc-500 py-10 flex flex-col items-center gap-3">
              <p>Draw a box on the image or use AI to find issues.</p>
              <button 
                onClick={(e) => { e.stopPropagation(); onAutoDetect(); }}
                disabled={isProcessing}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600/20 text-indigo-400 rounded-full hover:bg-indigo-600/30 transition-colors"
              >
                <Sparkles size={16} /> Auto-Detect
              </button>
            </div>
          ) : (
            boxes.map((box, idx) => (
              <RetouchItem
                key={box.id}
                index={idx}
                item={box}
                onDelete={onDeleteBox}
                onUpdate={onUpdateBox}
              />
            ))
          )}
        </div>

        {/* Action Bar */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-950 flex gap-3">
            <button
                onClick={(e) => { e.stopPropagation(); onAutoDetect(); }}
                disabled={isProcessing}
                className="p-3 rounded-xl bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-50"
                title="Auto Detect"
            >
                {isProcessing ? <Loader2 className="animate-spin" size={20} /> : <Sparkles size={20} />}
            </button>

            <button
                onClick={onGenerate}
                disabled={!canGenerate || isProcessing}
                className="flex-1 flex items-center justify-center gap-2 bg-white text-black font-semibold rounded-xl hover:bg-zinc-200 disabled:opacity-50 transition-colors"
            >
                {isProcessing ? (
                    <>
                        <Loader2 className="animate-spin" size={20} /> Processing...
                    </>
                ) : (
                    <>
                        <Play size={20} fill="currentColor" /> Generate Version
                    </>
                )}
            </button>

             <button
                onClick={onExport}
                disabled={isExporting}
                className="p-3 rounded-xl bg-green-900/30 text-green-400 hover:bg-green-900/50 disabled:opacity-50 border border-green-900/50"
                title="High-Res Export"
            >
                {isExporting ? <Loader2 className="animate-spin" size={20} /> : <Share size={20} />}
            </button>
        </div>
      </div>
    </div>
  );
};
