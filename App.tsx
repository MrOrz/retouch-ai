import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Upload, ArrowLeft, ArrowRight, Eye, EyeOff, RotateCcw, Download } from 'lucide-react';
import { BoundingBox, Version, Dimensions } from './types';
import { detectRetouchPoints, generateRetouchPreview, generateHighResExport } from './services/geminiService';
import { drawSchematic, normalizeRect, fileToBase64, loadImage } from './utils/canvasUtils';
import { ControlPanel } from './components/ControlPanel';

const App = () => {
  // State
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<Dimensions>({ width: 0, height: 0 });
  const [versions, setVersions] = useState<Version[]>([]);
  const [currentVersionIndex, setCurrentVersionIndex] = useState<number>(-1); // -1 means Original, 0 means V1...
  
  // Current Editing State
  const [currentBoxes, setCurrentBoxes] = useState<BoundingBox[]>([]);
  const [drawingBox, setDrawingBox] = useState<{x: number, y: number, w: number, h: number} | null>(null);
  
  // UI State
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [isComparing, setIsComparing] = useState(false);

  // Refs
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const startPosRef = useRef<{x: number, y: number} | null>(null);

  // --- Handlers ---

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      try {
        const base64 = await fileToBase64(e.target.files[0]);
        const img = await loadImage(base64);
        
        // Resize constraint for performance if excessively large, 
        // but generally we want to keep quality. Let's limit max dimension for display context.
        const maxDim = 1500;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        
        setImgDims({ width: w, height: h });
        setOriginalImage(base64);
        setVersions([]);
        setCurrentVersionIndex(-1);
        setCurrentBoxes([]);
      } catch (err) {
        console.error("Image load failed", err);
      }
    }
  };

  const handleAutoDetect = async () => {
    if (!originalImage) return;
    setIsProcessing(true);
    try {
      // Need to send the *current* view to detection? 
      // The prompt suggests we detect based on the portrait. 
      // If we are on V1, we should probably detect on V1.
      const imageToAnalyze = currentVersionIndex === -1 ? originalImage : versions[currentVersionIndex].imageUrl;
      
      const items = await detectRetouchPoints(imageToAnalyze);
      
      const newBoxes: BoundingBox[] = items.map((item, idx) => {
        const rect = normalizeRect(item.box, imgDims.width, imgDims.height);
        return {
          id: Date.now() + '-' + idx,
          x: rect.x,
          y: rect.y,
          width: rect.w,
          height: rect.h,
          prompt: item.label
        };
      });
      
      setCurrentBoxes(prev => [...prev, ...newBoxes]);
      setPanelOpen(true);
    } catch (e) {
      alert("Failed to auto-detect issues.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerate = async () => {
    if (currentBoxes.length === 0 || !originalImage) return;
    
    setIsProcessing(true);
    try {
      // 1. Branching Logic: If we are in history, slice the future
      let activeHistory = versions;
      if (currentVersionIndex < versions.length - 1) {
        activeHistory = versions.slice(0, currentVersionIndex + 1);
      }

      // 2. Create Schematic
      const schematicBase64 = await drawSchematic(originalImage, currentBoxes, imgDims);
      
      // 3. Call API
      const result = await generateRetouchPreview(
        originalImage, 
        activeHistory, 
        schematicBase64, 
        currentBoxes
      );

      // 4. Update State
      const newVersion: Version = {
        id: Date.now().toString(),
        timestamp: Date.now(),
        imageUrl: `data:image/png;base64,${result.imageBase64}`,
        base64Data: result.imageBase64,
        instructions: [...currentBoxes],
        summary: result.summary,
        ignored: false
      };

      const newVersions = [...activeHistory, newVersion];
      setVersions(newVersions);
      setCurrentVersionIndex(newVersions.length - 1);
      setCurrentBoxes([]); // Clear boxes for next turn
      setPanelOpen(false); // Auto collapse to see result
    } catch (e) {
      console.error(e);
      alert("Generation failed. Please check your API key or network.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExport = async () => {
    if (!originalImage) return;
    setIsExporting(true);
    try {
        const highResBase64 = await generateHighResExport(originalImage, versions);
        
        // Trigger download
        const link = document.createElement('a');
        link.href = `data:image/png;base64,${highResBase64}`;
        link.download = 'retouched-portrait-pro.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    } catch (e) {
        alert("High-res export failed.");
    } finally {
        setIsExporting(false);
    }
  };

  // --- Canvas Interactions ---
  
  const getCanvasCoords = (e: React.MouseEvent | React.TouchEvent) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    
    // Calculate scale ratio between CSS pixels and Canvas actual pixels
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (isProcessing) return;
    startPosRef.current = getCanvasCoords(e);
  };

  const moveDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!startPosRef.current) return;
    const current = getCanvasCoords(e);
    setDrawingBox({
      x: Math.min(startPosRef.current.x, current.x),
      y: Math.min(startPosRef.current.y, current.y),
      w: Math.abs(current.x - startPosRef.current.x),
      h: Math.abs(current.y - startPosRef.current.y)
    });
  };

  const endDraw = () => {
    if (!startPosRef.current || !drawingBox) {
        startPosRef.current = null;
        return;
    }
    
    // Ignore tiny boxes
    if (drawingBox.w > 20 && drawingBox.h > 20) {
      const newBox: BoundingBox = {
        id: Date.now().toString(),
        x: drawingBox.x,
        y: drawingBox.y,
        width: drawingBox.w,
        height: drawingBox.h,
        prompt: ''
      };
      setCurrentBoxes([...currentBoxes, newBox]);
      setPanelOpen(true);
    }
    
    setDrawingBox(null);
    startPosRef.current = null;
  };

  // --- Rendering ---

  const currentDisplayImage = isComparing 
    ? originalImage 
    : (currentVersionIndex === -1 ? originalImage : versions[currentVersionIndex].imageUrl);

  // Effect to draw canvas content
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentDisplayImage || imgDims.width === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.src = currentDisplayImage;
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, imgDims.width, imgDims.height);

      // Draw existing boxes
      currentBoxes.forEach((box, i) => {
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ef4444';
        ctx.strokeRect(box.x, box.y, box.width, box.height);
        
        // Label
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(box.x, box.y - 24, 24, 24);
        ctx.fillStyle = 'white';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(`${i + 1}`, box.x + 8, box.y - 6);
      });

      // Draw box currently being dragged
      if (drawingBox) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#3b82f6'; // Blue for active drawing
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(drawingBox.x, drawingBox.y, drawingBox.w, drawingBox.h);
        ctx.setLineDash([]);
      }
    };
  }, [currentDisplayImage, currentBoxes, drawingBox, imgDims, isComparing]);


  if (!originalImage) {
    return (
      <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center p-6">
        <div className="text-center space-y-6 max-w-md">
          <h1 className="text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-rose-400">
            RetouchAI
          </h1>
          <p className="text-zinc-400">
            Professional AI portrait refinement. Upload a photo to start detecting issues and applying fixes.
          </p>
          <label className="block w-full cursor-pointer group">
            <div className="border-2 border-dashed border-zinc-800 rounded-2xl p-10 group-hover:border-zinc-600 transition-colors flex flex-col items-center gap-4">
               <div className="w-16 h-16 bg-zinc-900 rounded-full flex items-center justify-center text-zinc-500 group-hover:text-zinc-300">
                 <Upload size={32} />
               </div>
               <span className="text-zinc-300 font-medium">Click to upload image</span>
            </div>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full bg-zinc-950 flex flex-col relative overflow-hidden">
        
      {/* Top Bar: Navigation & Tools */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-4 bg-gradient-to-b from-black/80 to-transparent pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2">
            <button 
              onClick={() => { setOriginalImage(null); setVersions([]); }}
              className="p-2 bg-black/50 backdrop-blur rounded-full text-white hover:bg-white/10"
            >
                <RotateCcw size={20} />
            </button>
            <div className="bg-black/50 backdrop-blur px-3 py-1 rounded-full text-xs text-zinc-300">
                {currentVersionIndex === -1 ? 'Original' : `Version ${currentVersionIndex + 1}`}
            </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
           <button
             onClick={() => {
                if (currentVersionIndex >= 0) {
                    const newVersions = [...versions];
                    newVersions[currentVersionIndex].ignored = !newVersions[currentVersionIndex].ignored;
                    setVersions(newVersions);
                }
             }}
             disabled={currentVersionIndex === -1}
             className={`p-2 rounded-full text-white transition-colors ${versions[currentVersionIndex]?.ignored ? 'bg-red-500/50' : 'bg-black/50 backdrop-blur hover:bg-white/10'} disabled:opacity-0`}
           >
              {versions[currentVersionIndex]?.ignored ? <EyeOff size={20} /> : <Eye size={20} />}
           </button>
        </div>
      </div>

      {/* Main Canvas Area */}
      <div 
        ref={containerRef}
        className="flex-1 flex items-center justify-center relative touch-none"
        onPointerDown={() => setIsComparing(true)}
        onPointerUp={() => setIsComparing(false)}
        onPointerLeave={() => setIsComparing(false)}
      >
        <canvas
            ref={canvasRef}
            width={imgDims.width}
            height={imgDims.height}
            className="max-w-full max-h-full object-contain shadow-2xl"
            onMouseDown={startDraw}
            onMouseMove={moveDraw}
            onMouseUp={endDraw}
            onTouchStart={startDraw}
            onTouchMove={moveDraw}
            onTouchEnd={endDraw}
        />
        
        {/* Swipe Controls (Visual Overlay) */}
        {currentVersionIndex > -1 && (
             <button 
                onClick={(e) => { e.stopPropagation(); setCurrentVersionIndex(c => Math.max(-1, c - 1)); }}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-3 bg-black/30 backdrop-blur rounded-full text-white hover:bg-black/60 transition-all pointer-events-auto"
             >
                <ArrowLeft size={24} />
             </button>
        )}
        {currentVersionIndex < versions.length - 1 && (
            <button 
                onClick={(e) => { e.stopPropagation(); setCurrentVersionIndex(c => Math.min(versions.length - 1, c + 1)); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-3 bg-black/30 backdrop-blur rounded-full text-white hover:bg-black/60 transition-all pointer-events-auto"
            >
                <ArrowRight size={24} />
            </button>
        )}
      </div>

      {/* Helper Text Overlay when empty */}
      {currentBoxes.length === 0 && !drawingBox && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-black/60 backdrop-blur px-4 py-2 rounded-full pointer-events-none transition-opacity duration-500 animate-in fade-in zoom-in">
             <span className="text-zinc-200 text-sm">Draw a box to add edits or hold to compare</span>
          </div>
      )}

      {/* Control Panel */}
      <ControlPanel
        boxes={currentBoxes}
        onDeleteBox={(id) => setCurrentBoxes(b => b.filter(x => x.id !== id))}
        onUpdateBox={(id, txt) => setCurrentBoxes(b => b.map(x => x.id === id ? { ...x, prompt: txt } : x))}
        onAutoDetect={handleAutoDetect}
        onGenerate={handleGenerate}
        onExport={handleExport}
        isProcessing={isProcessing}
        isExporting={isExporting}
        isOpen={panelOpen}
        setIsOpen={setPanelOpen}
        canGenerate={currentBoxes.length > 0 && currentBoxes.some(b => b.prompt.trim().length > 0)}
      />
    </div>
  );
};

export default App;
