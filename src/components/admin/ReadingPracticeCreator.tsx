import React, { useState, useRef, useEffect } from 'react';
import {
    parseReadingNotionResponse
} from '../../utils/importParsers';
import * as pdfjsLib from 'pdfjs-dist';
import { 
  Plus, Search, FileText, ChevronLeft, ChevronRight,
  Loader2, Check, Layers, Type, 
  RotateCcw, Database, Upload, Trash2, Zap
} from 'lucide-react';
import { getVerbForms, isVerb, getNounForms, isPreposition, type VerbForm, type VerbFormType } from '@/utils/verbUtils';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import {
  formatReadingPracticeModeLabel,
  isReadingPracticePlayQuestion,
  mapPracticeModeToInteractionType,
  questionMatchesPracticeMode,
  resolveStoredOrInferredPracticeMode,
  type ReadingPracticeMode,
} from '@/lib/reading/practiceMode';
import {
  extractPassageCropCategories,
  filterPassageCrops,
  formatPassageCropLabel,
  normalizePassageCropCoords,
  type PassageCropItem,
} from '@/lib/reading/inventorySource';
import { 
  DndContext, 
  closestCenter, 
  PointerSensor, 
  useSensor, 
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import { 
  SortableContext, 
  arrayMove, 
  horizontalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// Set up PDF.js worker using unpkg CDN since strict hosting environments block .mjs from vite assets
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

// @ts-ignore - Vite handled worker import
// import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

interface ReadingPdf {
  pageId: string;
  name: string;
  fileUrl?: string;
  day?: number | string | null;
}

interface ChunkOption {
  id: string;
  text: string;
  alternatives: { text: string; prefix?: string; type?: VerbFormType }[];
  mode?: 'verb' | 'noun' | 'preposition';
  selectedFormTypes?: VerbFormType[];
}

const preprocessLoadedChunks = (loadedChunks: any[]): ChunkOption[] => {
  const processed: ChunkOption[] = [];
  const skipped = new Set<number>();
  
  for (let i = 0; i < loadedChunks.length; i++) {
    if (skipped.has(i)) continue;
    
    const current = loadedChunks[i];
    
    // Normalize string to object
    const currentObj: ChunkOption = typeof current === 'string' 
      ? { id: crypto.randomUUID(), text: current, alternatives: [] }
      : {
          id: current.id || crypto.randomUUID(),
          text: current.text || '',
          alternatives: current.alternatives || [],
          mode: current.mode,
          selectedFormTypes: current.selectedFormTypes || []
        };
        
    if (currentObj.text.toLowerCase().trim() === 'will' && i + 1 < loadedChunks.length) {
      const next = loadedChunks[i + 1];
      const nextObj: ChunkOption = typeof next === 'string'
        ? { id: crypto.randomUUID(), text: next, alternatives: [] }
        : {
            id: next.id || crypto.randomUUID(),
            text: next.text || '',
            alternatives: next.alternatives || [],
            mode: next.mode,
            selectedFormTypes: next.selectedFormTypes || []
          };
          
      const cleanNext = nextObj.text.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim();
      if (nextObj.mode === 'verb' || isVerb(cleanNext)) {
        // Merge
        const combinedText = `will ${nextObj.text}`;
        let verbAlts = nextObj.alternatives || [];
        if (verbAlts.length === 0) {
          const forms = getVerbForms(cleanNext);
          verbAlts = forms.map(f => ({ text: f.text, prefix: f.prefix, type: f.type }));
        }
        processed.push({
          ...nextObj,
          text: combinedText,
          mode: 'verb',
          alternatives: verbAlts
        });
        skipped.add(i + 1);
        continue;
      }
    }
    processed.push(currentObj);
  }
  return processed;
};

interface NotionQuestion {
  id: string;
  question: string;
  answer: string;
  error_sentence?: string;
  error?: string;
  mode?: string;
  day?: string;
  page?: number;
}

type CreatorStep = 'select-pdf' | 'workspace';
type MaterialSource = 'inventory' | 'upload';

interface ReadingPracticeCreatorProps {
  onComplete?: (id: string) => void;
  onCancel?: () => void;
  initialPdfUrl?: string;
  initialTitle?: string;
  editId?: string;
}

// 1. Sortable Preview Chunk Item
const SortablePreviewChunk: React.FC<{ 
  chunk: ChunkOption;
  previewSelections: Record<string, string>;
  setPreviewSelections: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  previewPrefixes: Record<string, string>;
  setPreviewPrefixes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}> = ({ chunk, previewSelections, setPreviewSelections, previewPrefixes, setPreviewPrefixes }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: chunk.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 1,
    opacity: isDragging ? 0.6 : 1,
  };

  const hasOptions = chunk.alternatives.length > 0;
  
  if (!hasOptions) {
    return (
      <div 
        ref={setNodeRef} 
        style={style} 
        {...attributes} 
        {...listeners}
        className="px-5 py-3 bg-white border-2 border-slate-100 rounded-2xl shadow-sm text-sm font-black text-slate-700 cursor-grab active:cursor-grabbing hover:border-indigo-300 transition-all"
      >
        {chunk.text}
      </div>
    );
  }

  const options = [{ text: chunk.text }, ...chunk.alternatives];
  const uniqueOptions = Array.from(new Map(options.map(o => [`${o.prefix || ''}:${o.text}`, o])).values());
  
  const selectedAlt = chunk.alternatives.find(a => a.text === previewSelections[chunk.id]);
  const showPrefix = !!selectedAlt?.prefix;

  return (
    <div 
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="flex items-center gap-2 p-1 bg-white rounded-[1.5rem] border border-slate-200 shadow-sm transition-all hover:shadow-md hover:border-indigo-300 cursor-grab active:cursor-grabbing"
    >
      {showPrefix && (
        <input
          type="text"
          placeholder="..."
          value={previewPrefixes[chunk.id] || ''}
          onChange={(e) => setPreviewPrefixes(prev => ({ ...prev, [chunk.id]: e.target.value }))}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()} // Prevent drag start when typing
          className="w-16 h-10 px-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-700 outline-none focus:ring-2 focus:ring-amber-500/20 cursor-text"
        />
      )}
      <div className="relative" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        <select
          value={previewSelections[chunk.id] || ''}
          onChange={(e) => setPreviewSelections(prev => ({ ...prev, [chunk.id]: e.target.value }))}
          className="h-10 px-4 bg-white border-none rounded-xl text-sm font-black text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer hover:bg-slate-50 transition-all appearance-none pr-8 relative bg-no-repeat bg-[right_0.5rem_center]"
          style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")` }}
        >
          {uniqueOptions.map((opt, i) => (
            <option key={i} value={opt.text}>{opt.text}</option>
          ))}
        </select>
      </div>
    </div>
  );
};

export const ReadingPracticeCreator: React.FC<ReadingPracticeCreatorProps> = ({ 
  onComplete, 
  onCancel,
  initialPdfUrl,
  initialTitle,
  editId
}) => {
  const { user, session } = useAuth();
  const [step, setStep] = useState<CreatorStep>(editId ? 'workspace' : 'select-pdf');
  
  // PDF State
  const [pdfs, setPdfs] = useState<ReadingPdf[]>([]);
  const [selectedPdf, setSelectedPdf] = useState<ReadingPdf | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [pageNumInput, setPageNumInput] = useState('1');
  const [numPages, setNumPages] = useState(0);
  
  // App Logic State
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(initialTitle || '');
  
  // Question Selection State
  const [questionsOnPage, setQuestionsOnPage] = useState<NotionQuestion[]>([]);
  const [fetchError, setFetchError] = useState<{ message: string; hint?: string; found?: string[] } | null>(null);
  const [selectedQuestion, setSelectedQuestion] = useState<NotionQuestion | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [practiceCategory, setPracticeCategory] = useState(() => localStorage.getItem('aplus_practice_category') || '');
  const [existingCategories, setExistingCategories] = useState<string[]>([]);
  
  const [bankMode, setBankMode] = useState<'Unscramble' | 'Proofreading' | 'Advance'>('Unscramble');
  const [modeLocked, setModeLocked] = useState(Boolean(editId));
  const lockedPracticeMode: ReadingPracticeMode =
    bankMode === 'Proofreading' ? 'proofreading' : bankMode === 'Advance' ? 'advanced' : 'unscramble';
  const lockedModeLabel = formatReadingPracticeModeLabel(lockedPracticeMode);
  const [tempSelectedPdf, setTempSelectedPdf] = useState<ReadingPdf | null>(null);
  const [materialSource, setMaterialSource] = useState<MaterialSource>('inventory');
  const [passageCrops, setPassageCrops] = useState<PassageCropItem[]>([]);
  const [loadingCrops, setLoadingCrops] = useState(false);
  const [cropsError, setCropsError] = useState<string | null>(null);
  const [selectedInventoryCrop, setSelectedInventoryCrop] = useState<PassageCropItem | null>(null);
  const [cropCategoryFilter, setCropCategoryFilter] = useState<string>('all');
  const [cropSearch, setCropSearch] = useState('');
  const inventoryCropPinnedRef = useRef(false);
  const [activePreviewUrl, setActivePreviewUrl] = useState<string | null>(null);
  // Fix: Initialize questionsDbId synchronously so it's never empty on first render
  const [questionsDbId, setQuestionsDbId] = useState(() => {
    const saved = localStorage.getItem('aplus_questions_db_id');
    if (saved) return saved;
    const savedUnscramble = localStorage.getItem('aplus_questions_db_id_unscramble');
    if (savedUnscramble) {
      localStorage.setItem('aplus_questions_db_id', savedUnscramble);
      return savedUnscramble;
    }
    return '3249baca6fa381f18526ca44ce27447c'; // Default fallback
  });

  // Keep a ref in sync so fetchQuestionsForPage always reads the latest value
  const questionsDbIdRef = useRef(questionsDbId);
  useEffect(() => { questionsDbIdRef.current = questionsDbId; }, [questionsDbId]);

  // Load Notion database config from system_config on mount
  useEffect(() => {
    const loadNotionDbConfig = async () => {
      try {
        const { data, error } = await supabase
          .from('system_config' as any)
          .select('value')
          .eq('key', 'notion_database_ids')
          .single();
        if (error) {
          if (error.code !== 'PGRST116') {
            console.error('Error fetching notion database config:', error);
          }
          return;
        }
        if (data?.value) {
          const config = JSON.parse(data.value);
          if (config.reading_comprehension_db_id) {
            setQuestionsDbId(config.reading_comprehension_db_id);
            localStorage.setItem('aplus_questions_db_id', config.reading_comprehension_db_id);
          }
        }
      } catch (err) {
        console.error('Failed to load database IDs from system_config:', err);
      }
    };
    loadNotionDbConfig();
  }, []);

  // Reuse the same Passage Crops Inventory query as ReadingManagementPage
  const fetchPassageCrops = async () => {
    setLoadingCrops(true);
    setCropsError(null);
    try {
      const { data, error } = await supabase
        .from('reading_questions')
        .select('*')
        .eq('interaction_type', 'passage-crop')
        .is('practice_id', null)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const crops = (data || []) as unknown as PassageCropItem[];
      setPassageCrops(crops);
      setExistingCategories(extractPassageCropCategories(crops));
    } catch (err: any) {
      console.error('[ReadingCreator] Error fetching passage crops:', err);
      setCropsError(err?.message || 'Failed to load passage crops inventory.');
    } finally {
      setLoadingCrops(false);
    }
  };

  useEffect(() => {
    fetchPassageCrops();
  }, []);

  const filteredPassageCrops = React.useMemo(
    () => filterPassageCrops(passageCrops, cropCategoryFilter, cropSearch),
    [passageCrops, cropCategoryFilter, cropSearch],
  );

  // Auto-fetch passage crop when selectedDay or category changes
  useEffect(() => {
    if (inventoryCropPinnedRef.current && selectedInventoryCrop) {
      const pinnedDay = selectedInventoryCrop.metadata?.day !== null && selectedInventoryCrop.metadata?.day !== undefined
        ? String(selectedInventoryCrop.metadata.day)
        : null;
      if (!selectedDay || !pinnedDay || selectedDay === pinnedDay) {
        return;
      }
      inventoryCropPinnedRef.current = false;
    }

    if (selectedDay) {
      const checkPassageCrop = async () => {
        try {
          console.log('[ReadingCreator] Fetching pre-defined crop for day:', selectedDay, 'and category:', practiceCategory);
          
          let query = supabase
            .from('reading_questions')
            .select('*')
            .eq('interaction_type', 'passage-crop')
            .is('practice_id', null)
            .eq('metadata->>day', selectedDay);

          if (practiceCategory) {
            query = query.eq('category', practiceCategory);
          }

          const { data: crops, error } = await query.limit(1);

          if (error) throw error;

          if (crops && crops.length > 0) {
            const crop = crops[0];
            console.log('[ReadingCreator] Found matching passage crop for day:', selectedDay, crop.id);
            
            // Apply coordinates
            if (crop.evidence_coords) {
              const coords = crop.evidence_coords as any;
              setCropStart({ x: coords.x, y: coords.y });
              setCropEnd({ x: coords.x + coords.w, y: coords.y + coords.h });
              
              // If it's on a different page than currently showing, jump there
              if (coords.page && coords.page !== pageNum && selectedPdf?.pageId !== 'inventory') {
                setPageNum(coords.page);
                setPageNumInput(coords.page.toString());
              }
            }
            
            // Apply image preview
            if ((crop as any).question_image_url) {
              const cropImgUrl = (crop as any).question_image_url as string;
              setAutoFetchedCrop({ image_url: cropImgUrl, coords: crop.evidence_coords });
            }
          } else {
            setAutoFetchedCrop(null);
            setCropStart(null);
            setCropEnd(null);
          }
        } catch (err) {
          console.error('[ReadingCreator] Error fetching passage crop:', err);
          setAutoFetchedCrop(null);
        }
      };
      checkPassageCrop();
    } else {
      setAutoFetchedCrop(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDay, practiceCategory]);

  // When bankMode changes: clear stale questions and re-fetch for the new mode
  const bankModeRef = useRef(bankMode);
  useEffect(() => {
    const isInitialRender = bankModeRef.current === bankMode;
    bankModeRef.current = bankMode;

    if (isInitialRender) return;

    // Clear the question list when switching modes to avoid mixing up bank items
    setQuestionsOnPage([]);
    if (!editId) {
      setSelectedQuestion(null);
      setSelectedDay(null);
    }

    // Re-fetch only if we're already in the workspace with a Notion PDF
    if (step === 'workspace' && selectedPdf && selectedPdf.pageId !== 'local') {
      fetchQuestionsForPage();
    }
  }, [bankMode]);
  
  // Chunking State
  const [chunks, setChunks] = useState<ChunkOption[]>([]);
  const [selectedChunkIds, setSelectedChunkIds] = useState<string[]>([]);
  
  // Cropping state
  const [isCropping, setIsCropping] = useState(false);
  const [cropStart, setCropStart] = useState<{ x: number; y: number } | null>(null);
  const [cropEnd, setCropEnd] = useState<{ x: number; y: number } | null>(null);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const cropStartRef = useRef<{ x: number; y: number } | null>(null);
  const cropEndRef = useRef<{ x: number; y: number } | null>(null);
  
  // Preview Selection State
  const [previewSelections, setPreviewSelections] = useState<Record<string, string>>({});
  const [previewPrefixes, setPreviewPrefixes] = useState<Record<string, string>>({});
  const [previewChunkOrder, setPreviewChunkOrder] = useState<string[]>([]);

  // DND Sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  // Multi-Question State
  const [localQuestions, setLocalQuestions] = useState<{
    id: string;
    question: NotionQuestion;
    chunks: ChunkOption[];
    coords: { x: number; y: number; w: number; h: number; page: number };
    imageBlob: Blob;
    previewUrl: string;
    randomizedIds: string[];
  }[]>([]);
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [autoFetchedCrop, setAutoFetchedCrop] = useState<{ image_url: string; coords: any } | null>(null);


  useEffect(() => {
    // Collapse navigation when entering
    window.dispatchEvent(new CustomEvent('toggle-navigation', { detail: false }));
    
    return () => {
      // Restore navigation when leaving
      window.dispatchEvent(new CustomEvent('toggle-navigation', { detail: true }));
    };
  }, []);

  useEffect(() => {
    fetchPdfs();
    if (initialPdfUrl && !editId) {
      handleRemotePdf(initialPdfUrl, initialTitle || 'Untitled');
    }
  }, []);

  useEffect(() => {
    if (editId) {
      fetchPracticeForEditing();
    }
  }, [editId]);

  const fetchPracticeForEditing = async () => {
    if (!editId) return;
    setLoading(true);
    try {
      // 1. Fetch practice metadata
      const { data: practice, error: practiceError } = await supabase
        .from('reading_practices')
        .select('*')
        .eq('id', editId)
        .single();

      if (practiceError) throw practiceError;
      if (practice.title) setTitle(practice.title);
      
      // 2. Fetch associated questions
      const { data: questions, error: questionsError } = await supabase
        .from('reading_questions')
        .select('*')
        .eq('practice_id', editId)
        .order('order_index', { ascending: true });

      if (questionsError) throw questionsError;

      const playQuestions = (questions || []).filter((q: any) =>
        isReadingPracticePlayQuestion(q.interaction_type),
      );
      const resolvedMode = resolveStoredOrInferredPracticeMode(
        (practice as { practice_mode?: string | null }).practice_mode,
        playQuestions,
      );
      setBankMode(
        resolvedMode === 'proofreading' ? 'Proofreading' : resolvedMode === 'advanced' ? 'Advance' : 'Unscramble',
      );
      setModeLocked(true);

      if (!(practice as { practice_mode?: string | null }).practice_mode) {
        await supabase
          .from('reading_practices')
          .update({ practice_mode: resolvedMode } as any)
          .eq('id', editId);
      }

      const matchingQuestions = (questions || []).filter((q: any) =>
        isReadingPracticePlayQuestion(q.interaction_type)
        && questionMatchesPracticeMode(q.interaction_type, resolvedMode),
      );

      // 3. Map to localQuestions format
      const mappedQuestions = matchingQuestions.map((q: any) => {
        const processedChunks = preprocessLoadedChunks(q.metadata?.chunks || []);
        return {
          id: q.id,
          question: {
            id: q.metadata?.notion_question_id || q.id,
            question: q.question_text,
            answer: q.correct_answer,
            error_sentence: q.error_sentence,
            error: q.error,
            day: q.metadata?.day,
          },
          chunks: processedChunks,
          coords: q.evidence_coords,
          imageBlob: new Blob(), // We use the existing URL instead of re-capturing
          previewUrl: q.question_image_url,
          randomizedIds: q.metadata?.randomized_ids || [],
          metadata: {
            ...q.metadata,
            chunks: processedChunks.map(c => ({ id: c.id, text: c.text, alternatives: c.alternatives, mode: c.mode }))
          }
        };
      });

      setLocalQuestions(mappedQuestions);

      // Select first question by default
      if (mappedQuestions.length > 0) {
        const firstQ = mappedQuestions[0];
        setSelectedQuestion(firstQ.question);
        setChunks([...firstQ.chunks]);
        setActivePreviewUrl(firstQ.previewUrl || null);
        setEditingLocalId(firstQ.id);
        if (firstQ.coords?.page) {
          setPageNum(firstQ.coords.page);
          setPageNumInput(firstQ.coords.page.toString());
        }
      }

      // Restore selectedDay from the first question if available
      const firstDay = (mappedQuestions[0]?.question as any)?.day || (mappedQuestions[0] as any)?.metadata?.day;
      if (firstDay) {
        setSelectedDay(firstDay);
      }

      // 4. Restore Context
      const firstMetadata = (mappedQuestions[0] as any)?.metadata;
      if (firstMetadata?.questions_db_id) {
        setQuestionsDbId(firstMetadata.questions_db_id);
      }
      
      // 5. Handle PDF loading if source exists
      if (practice.source_pdf_url) {
        // Try to find full context for Day restoration
        const fullContext = pdfs.find(p => p.fileUrl === practice.source_pdf_url);
        const restoredPdf = fullContext || { 
          pageId: 'remote', 
          name: practice.title || 'Untitled', 
          fileUrl: practice.source_pdf_url 
        };
        setSelectedPdf(restoredPdf);
      } else {
        setSelectedPdf({ pageId: 'inventory', name: 'Passage Crops (Inventory Mode)' });
      }
    } catch (err) {
      console.error('Error fetching practice for editing:', err);
      alert('Failed to load practice for editing.');
    } finally {
      setLoading(false);
    }
  };

  // 1.5 Restore Activity Context if PDF URL matches known activity
  useEffect(() => {
    if (pdfs.length > 0 && selectedPdf && selectedPdf.pageId === 'remote' && selectedPdf.fileUrl) {
      const match = pdfs.find(p => p.fileUrl === selectedPdf.fileUrl);
      if (match && match.pageId !== selectedPdf.pageId) {
        console.log('[ReadingCreator] Restored Activity Context:', match.name);
        setSelectedPdf(match);
      }
    }
  }, [pdfs, selectedPdf]);

  // Restore crop coordinates when canvas is initialized or page/question changes
  useEffect(() => {
    if (canvasRef.current && editingLocalId && step === 'workspace') {
      const lq = localQuestions.find(q => q.id === editingLocalId);
      if (lq && lq.coords) {
        const canvas = canvasRef.current;
        const restoredStart = { x: lq.coords.x * canvas.width, y: lq.coords.y * canvas.height };
        const restoredEnd = { 
          x: (lq.coords.x + lq.coords.w) * canvas.width, 
          y: (lq.coords.y + lq.coords.h) * canvas.height 
        };
        setCropStart(restoredStart);
        setCropEnd(restoredEnd);
        cropStartRef.current = restoredStart;
        cropEndRef.current = restoredEnd;
      }
    }
  }, [pdfDoc, pageNum, editingLocalId, step, localQuestions]);

  // Sync Preview state and Shuffle Chunks
  useEffect(() => {
    if (step === 'workspace') {
      const selections: Record<string, string> = { ...previewSelections };
      const prefixes: Record<string, string> = { ...previewPrefixes };

      chunks.forEach(c => {
        if (c.alternatives.length > 0 && !selections[c.id]) {
          let defaultOpt = c.alternatives[0];
          if (c.mode === 'verb') {
            const base = c.alternatives.find(a => a.type === 'base');
            if (base) defaultOpt = base;
          } else if (c.mode === 'noun') {
            const singular = c.alternatives.find(a => a.type === 'singular');
            if (singular) defaultOpt = singular;
          } else if (c.mode === 'preposition') {
            // Sort custom options and correct text alphabetically to find default
            const allOpts = Array.from(new Set([{ text: c.text }, ...c.alternatives].map(o => o.text)));
            allOpts.sort((a, b) => a.localeCompare(b));
            const first = c.alternatives.find(a => a.text === allOpts[0]);
            if (first) defaultOpt = first;
            else defaultOpt = { text: allOpts[0] };
          }
          if (defaultOpt) {
            selections[c.id] = defaultOpt.text;
            if (defaultOpt.prefix) prefixes[c.id] = '';
          }
        }
      });

      setPreviewSelections(selections);
      setPreviewPrefixes(prefixes);
      
      // Shuffle chunks for preview
      if (chunks.length > 0) {
        setPreviewChunkOrder(chunks.map(c => c.id).sort(() => Math.random() - 0.5));
      }
    }
  }, [step, chunks]);

  const fetchPdfs = async () => {
    setLoading(true);
    try {
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const { data, error } = await supabase.functions.invoke('reading-api', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: { action: 'list-activities' }
      });
      
      if (error) throw error;
      const results = (data?.results || []).map((item: any) => ({
        ...item,
        day: item.day
      })).sort((a: any, b: any) => (Number(a.day) || 0) - (Number(b.day) || 0));
      setPdfs(results);
    } catch (err) {
      console.error('Error fetching PDFs:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRemotePdf = async (url: string, name: string, fullContext?: ReadingPdf) => {
    setTempSelectedPdf(fullContext || { pageId: 'notion', name, fileUrl: url });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const f = e.target.files[0];
      inventoryCropPinnedRef.current = false;
      setSelectedInventoryCrop(null);
      setMaterialSource('upload');
      setFile(f);
      setSelectedPdf({ pageId: 'local', name: f.name });
      setTitle(f.name.replace(/\.[^/.]+$/, ""));
    }
  };

  // 2. Load PDF document
  useEffect(() => {
    const loadPdfDoc = async () => {
      if (!selectedPdf) return;
      if (selectedPdf.pageId === 'inventory') {
        setPdfDoc(null);
        setNumPages(0);
        return;
      }
      setLoading(true);
      try {
        let arrayBuffer: ArrayBuffer;
        
        if (selectedPdf.pageId === 'local' && file) {
          arrayBuffer = await file.arrayBuffer();
        } else if (selectedPdf.fileUrl) {
          const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
          const proxyUrl = `${supabaseUrl}/functions/v1/reading-api?action=proxy-reading-pdf&url=${encodeURIComponent(selectedPdf.fileUrl)}`;
          const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
          const response = await fetch(proxyUrl, {
            headers: {
              'Authorization': `Bearer ${session?.access_token || anonKey}`,
              'apikey': anonKey
            }
          });
          if (!response.ok) throw new Error('Failed to fetch PDF');
          arrayBuffer = await response.arrayBuffer();
        } else {
          return;
        }

        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const doc = await loadingTask.promise;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNum(1);
        setPageNumInput('1');
        
        // Advance to next step if we have a proper PDF
        setStep('workspace');
        fetchQuestionsForPage();
      } catch (error) {
        console.error('Error loading PDF:', error);
        alert('Failed to load PDF.');
      } finally {
        setLoading(false);
      }
    };

    loadPdfDoc();
  }, [selectedPdf, file]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || step !== 'workspace') return;

    let renderTask: any = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = canvasRef.current!;
        const context = canvas.getContext('2d');
        
        if (!context) return;
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        
        renderTask = page.render({ canvasContext: context, viewport, canvas });
        await renderTask.promise;
      } catch (err: any) {
        if (err.name === 'RenderingCancelledException') {
          // Ignore cancellation errors
          return;
        }
        console.error('Render error:', err);
      }
    };

    renderPage();

    return () => {
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pdfDoc, pageNum, step]);

  const fetchQuestionsForPage = async (forceParam?: boolean | any) => {
    const force = forceParam === true;
    if (!selectedPdf && !force) {
      setQuestionsOnPage([]);
      return;
    }
    setLoading(true);
    setFetchError(null);
    try {
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      // Use notion-api directly — the same proven pattern as Spaced Repetition's NotionImporter
      // Fix: Use ref to always read the latest questionsDbId (avoids stale closure)
      const currentDbId = questionsDbIdRef.current;
      console.log('[ReadingPractice] Fetching Notion DB with ID:', currentDbId);
      const { data, error } = await supabase.functions.invoke('notion-api', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: { 
          databaseId: currentDbId,
          action: 'query-mcq-database'
        }
      });
      
      if (error) {
        console.error('[ReadingPractice] notion-api invocation error detail:', JSON.stringify(error, null, 2), error);
        setFetchError({
          message: error.message || 'Failed to fetch from Notion',
          hint: 'Make sure the database is shared with the integration and ID is correct.'
        });
        setQuestionsOnPage([]);
        return;
      }

      if (data?.error) {
        console.error('[ReadingPractice] notion-api returned error in body:', data.error, data);
        setFetchError({ message: data.error });
        setQuestionsOnPage([]);
        return;
      }

      if (!data?.results || data.results.length === 0) {
        console.warn('[ReadingPractice] No questions found in database results:', data);
        setFetchError({ message: 'No questions found in this Notion database.' });
        setQuestionsOnPage([]);
        return;
      }
      // Parse raw Notion results on the frontend (same as Spaced Repetition)
      const allQuestions = parseReadingNotionResponse(data.results);
      console.log('ReadingPracticeCreator: Parsed questions from Notion:', allQuestions);
      setQuestionsOnPage(allQuestions);
      
      // Sort by Day then Page ascending
      allQuestions.sort((a, b) => {
        const dayA = Number(a.day) || 0;
        const dayB = Number(b.day) || 0;
        if (dayA !== dayB) return dayA - dayB;
        return (a.page || 0) - (b.page || 0);
      });

      console.log(`[ReadingPractice] Fetched ${allQuestions.length} total questions from Notion.`);
      setQuestionsOnPage(allQuestions);
      
      const uniqueDays = Array.from(new Set(allQuestions.map(q => q.day).filter(Boolean))) as string[];
      if (uniqueDays.length > 0 && !selectedDay) {
        setSelectedDay(uniqueDays[0]);
      }
    } catch (err: any) {
      console.error('[ReadingPractice] Exception in fetchQuestionsForPage:', err);
      setFetchError({ message: err?.message || 'Connection error. Please check your Notion configuration.' });
      setQuestionsOnPage([]);
    } finally {
      setLoading(false);
    }
  };

  // 4. Cropping Logic
  const handleMouseDown = (e: React.MouseEvent) => {
    if (step !== 'workspace' || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const pos = { x, y };
    cropStartRef.current = pos;
    cropEndRef.current = pos;
    setCropStart(pos);
    setCropEnd(pos);
    setIsCropping(true);

    // Immediate visual reset for the overlay
    if (overlayRef.current) {
      overlayRef.current.style.display = 'block';
      overlayRef.current.style.left = `${x}px`;
      overlayRef.current.style.top = `${y}px`;
      overlayRef.current.style.width = '0px';
      overlayRef.current.style.height = '0px';
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isCropping || !canvasRef.current || !overlayRef.current || !cropStartRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Direct DOM update for performance
    const startX = cropStartRef.current.x;
    const startY = cropStartRef.current.y;
    
    cropEndRef.current = { x, y };
    
    const left = Math.min(startX, x);
    const top = Math.min(startY, y);
    const width = Math.abs(startX - x);
    const height = Math.abs(startY - y);
    
    overlayRef.current.style.left = `${left}px`;
    overlayRef.current.style.top = `${top}px`;
    overlayRef.current.style.width = `${width}px`;
    overlayRef.current.style.height = `${height}px`;
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (step !== 'workspace' || !isCropping || !canvasRef.current) return;
    
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const pos = { x, y };
    cropEndRef.current = pos;
    
    // Final state sync for React components
    setCropEnd(pos);
    setIsCropping(false);
  };

  // State Management Transitions
  const handleSelectQuestion = (q: NotionQuestion) => {
    setSelectedQuestion(q);
    // Title defaults to question text if not set
    if (!title || title.startsWith('Question from')) {
      setTitle(q.question);
    }
    initializeChunks(q.answer || '');
    
    // Auto-jump to page if available in properties
    if (q.page && q.page >= 1 && q.page <= numPages && q.page !== pageNum) {
      setPageNum(q.page);
      setPageNumInput(q.page.toString());
      fetchQuestionsForPage();
    }

    if (q.day) {
      setSelectedDay(q.day);
    } else if (!inventoryCropPinnedRef.current) {
      setAutoFetchedCrop(null);
    }

    // Auto-scroll to PDF canvas area
    setTimeout(() => {
      const canvasElement = canvasRef.current;
      if (canvasElement) {
        canvasElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  };


  const initializeChunks = (text: string) => {
    const words = text.split(/\s+/).filter(w => w.length > 0);
    const processedWords: string[] = [];
    const skippedIndices = new Set<number>();
    
    for (let i = 0; i < words.length; i++) {
      if (skippedIndices.has(i)) continue;
      
      const currentWord = words[i];
      const cleanCurrent = currentWord.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").toLowerCase();
      
      if (cleanCurrent === 'will' && i + 1 < words.length) {
        const nextWord = words[i + 1];
        const cleanNext = nextWord.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "");
        if (isVerb(cleanNext)) {
          processedWords.push(`${currentWord} ${nextWord}`);
          skippedIndices.add(i + 1);
          continue;
        }
      }
      processedWords.push(currentWord);
    }

    const initialChunks: ChunkOption[] = processedWords.map(w => {
      const verbForms = getVerbForms(w);
      const isV = isVerb(w);
      const isPrep = isPreposition(w);
      
      let mode: 'verb' | 'preposition' | undefined = undefined;
      let selectedFormTypes: VerbFormType[] = [];
      let alternatives: { text: string; prefix?: string; type?: VerbFormType }[] = [];
      
      if (isPrep) {
        mode = 'preposition';
        selectedFormTypes = [];
        alternatives = [];
      } else if (isV) {
        mode = 'verb';
        selectedFormTypes = ['base'];
        alternatives = verbForms.filter(f => f.type === 'base').map(vf => ({ text: vf.text, prefix: vf.prefix, type: vf.type }));
      }
      return {
        id: crypto.randomUUID(),
        text: w,
        mode,
        selectedFormTypes,
        alternatives
      };
    });
    setChunks(initialChunks);
  };

  const toggleChunkSelection = (id: string) => {
    setSelectedChunkIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const combineChunks = () => {
    if (selectedChunkIds.length < 2) return;
    const selectedIndices = chunks
      .map((c, i) => selectedChunkIds.includes(c.id) ? i : -1)
      .filter(i => i !== -1);
    
    const isContiguous = selectedIndices.every((val, i) => i === 0 || val === selectedIndices[i-1] + 1);
    if (!isContiguous) {
      alert('Please select contiguous words to combine.');
      return;
    }

    const firstIdx = selectedIndices[0];
    const lastIdx = selectedIndices[selectedIndices.length - 1];
    const chunksToCombine = chunks.slice(firstIdx, lastIdx + 1);
    const allVariations = chunksToCombine.map(c => [c.text, ...c.alternatives.map(a => a.text)]);
    
    let combinations: string[] = [""];
    for (const variations of allVariations) {
      const next: string[] = [];
      for (const current of combinations) {
        for (const v of variations) {
          next.push((current + " " + v).trim());
        }
      }
      combinations = next;
    }

    const finalAlternatives = Array.from(new Set(combinations)).slice(0, 4);
    
    // Auto-enhance with verb forms if the combined text is a verb
    const combinedText = finalAlternatives[0];
    let alternatives: { text: string; prefix?: string }[] = finalAlternatives.slice(1).map(a => ({ text: a }));
    
    if (isVerb(combinedText)) {
      const verbForms = getVerbForms(combinedText);
      if (verbForms.length > 0) {
        alternatives = verbForms.map((vf: any) => ({ text: vf.text, prefix: vf.prefix }));
      }
    }

    const newChunk: ChunkOption = {
      id: crypto.randomUUID(),
      text: combinedText,
      alternatives
    };

    setChunks([...chunks.slice(0, firstIdx), newChunk, ...chunks.slice(lastIdx + 1)]);
    setSelectedChunkIds([]);
  };

  const handleToggleMode = (id: string) => {
    setChunks(prev => prev.map(c => {
      if (c.id !== id) return c;
      let newMode: 'verb' | 'noun' | 'preposition' | undefined;
      if (!c.mode) newMode = 'verb';
      else if (c.mode === 'verb') newMode = 'noun';
      else if (c.mode === 'noun') newMode = 'preposition';
      else newMode = undefined;

      let newAlts: any[] = [];
      let selectedTypes: VerbFormType[] = [];
      
      if (newMode === 'noun') {
        const nounForms = getNounForms(c.text);
        newAlts = nounForms.map(vf => ({ text: vf.text, type: vf.type }));
        selectedTypes = nounForms.map(vf => vf.type);
      } else if (newMode === 'verb') {
        const verbForms = getVerbForms(c.text);
        newAlts = verbForms.filter(f => f.type === 'base').map(vf => ({ text: vf.text, prefix: vf.prefix, type: vf.type }));
        selectedTypes = ['base'];
      } else if (newMode === 'preposition') {
        newAlts = [];
      }
      return { ...c, mode: newMode, alternatives: newAlts, selectedFormTypes: selectedTypes };
    }));
  };

  const handleToggleVerbForm = (chunkId: string, form: VerbForm) => {
    setChunks(prev => prev.map(c => {
      if (c.id !== chunkId) return c;
      
      const currentTypes = c.selectedFormTypes || [];
      const isSelected = currentTypes.includes(form.type);
      
      let nextTypes: VerbFormType[];
      if (isSelected) {
        nextTypes = currentTypes.filter(t => t !== form.type);
      } else {
        nextTypes = [...currentTypes, form.type];
      }
      
      // Update alternatives based on selected types
      const allPossibleForms = c.mode === 'noun' ? getNounForms(c.text) : getVerbForms(c.text);
      const nextAlts = allPossibleForms
        .filter(f => nextTypes.includes(f.type))
        .map(f => ({ text: f.text, prefix: f.prefix, type: f.type }));
        
      return { ...c, selectedFormTypes: nextTypes, alternatives: nextAlts };
    }));
  };


  const handleAddQuestion = async (randomizedIds: string[]) => {
    const isInventoryMode = selectedPdf?.pageId === 'inventory' || !pdfDoc;
    // Check if we can use an auto-fetched crop (either because we are in inventory mode or because the manual crop matches it)
    if (autoFetchedCrop && autoFetchedCrop.image_url && selectedQuestion) {
      const coords = autoFetchedCrop.coords as any;
      const matched = cropStart ? (Math.abs(cropStart.x - coords.x) < 0.01 && Math.abs(cropStart.y - coords.y) < 0.01) : false;
      
      if (isInventoryMode || matched) {
        console.log('[ReadingCreator] Using auto-fetched crop instead of canvas capture');
        const newId = crypto.randomUUID(); // ALWAYS generate a new ID for Add
        const newLocalQuestion = {
          id: newId,
          question: selectedQuestion,
          chunks: [...chunks],
          coords: { ...coords },
          imageBlob: new Blob(),
          previewUrl: autoFetchedCrop.image_url,
          randomizedIds
        };

        // ALWAYS append on Add
        setLocalQuestions(prev => [...prev, newLocalQuestion]);
        setActivePreviewUrl(autoFetchedCrop.image_url);
        // After adding, detach so the next addition is completely fresh
        setEditingLocalId(null);
        return;
      }
    }

    if (!pdfDoc || !cropStart || !cropEnd || !selectedQuestion) {
      alert('Please select a question and draw a crop selection on the PDF first.');
      return;
    }
    
    const pxW = Math.abs(cropStart.x - cropEnd.x);
    const pxH = Math.abs(cropStart.y - cropEnd.y);
    
    if (pxW < 10 || pxH < 10) {
      alert('Crop selection is too small. Please draw a larger area.');
      return;
    }
    
    try {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error('Canvas not ready');
      
      const pxX = Math.min(cropStart.x, cropEnd.x);
      const pxY = Math.min(cropStart.y, cropEnd.y);

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = pxW;
      cropCanvas.height = pxH;
      const cropCtx = cropCanvas.getContext('2d');
      if (!cropCtx) throw new Error('Could not create crop canvas context');
      cropCtx.drawImage(canvas, pxX, pxY, pxW, pxH, 0, 0, pxW, pxH);
      
      const blob = await new Promise<Blob | null>(resolve => cropCanvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Failed to capture selection as image.');
      
      const previewUrl = URL.createObjectURL(blob);
      const newId = crypto.randomUUID(); // ALWAYS generate a new ID for Add
      
      const newLocalQuestion = {
        id: newId,
        question: selectedQuestion,
        chunks: [...chunks],
        coords: { 
          x: pxX / canvas.width, 
          y: pxY / canvas.height, 
          w: pxW / canvas.width, 
          h: pxH / canvas.height, 
          page: pageNum 
        },
        imageBlob: blob,
        previewUrl,
        randomizedIds
      };

      // ALWAYS append on Add
      setLocalQuestions(prev => [...prev, newLocalQuestion]);
      setActivePreviewUrl(previewUrl);
      // After adding, detach so the next addition is completely fresh
      setEditingLocalId(null);

    } catch (err: any) {
      console.error('[ReadingCreator] Add error:', err);
      alert(`Failed to add question: ${err.message || 'Unknown error'}`);
    }
  };

  const handleUpdateQuestion = async (randomizedIds: string[]) => {
    if (!editingLocalId) return;

    // Check if we can use an auto-fetched crop (either because it matches or because we are in inventory/no-pdf mode)
    const isInventoryMode = selectedPdf?.pageId === 'inventory' || !pdfDoc;
    if (autoFetchedCrop && autoFetchedCrop.image_url && selectedQuestion) {
      const coords = autoFetchedCrop.coords as any;
      const matched = cropStart ? (Math.abs(cropStart.x - coords.x) < 0.01 && Math.abs(cropStart.y - coords.y) < 0.01) : false;
      
      if (isInventoryMode || matched) {
        console.log('[ReadingCreator] Using auto-fetched crop instead of canvas capture');
        const updatedLocalQuestion = {
          id: editingLocalId,
          question: selectedQuestion,
          chunks: [...chunks],
          coords: { ...coords },
          imageBlob: new Blob(),
          previewUrl: autoFetchedCrop.image_url,
          randomizedIds
        };
        setLocalQuestions(prev => prev.map(lq => lq.id === editingLocalId ? updatedLocalQuestion : lq));
        setActivePreviewUrl(autoFetchedCrop.image_url);
        return;
      }
    }

    if (!pdfDoc || !cropStart || !cropEnd || !selectedQuestion) {
      alert('Please select a question and draw a crop selection on the PDF first.');
      return;
    }

    const pxW = Math.abs(cropStart.x - cropEnd.x);
    const pxH = Math.abs(cropStart.y - cropEnd.y);
    
    if (pxW < 10 || pxH < 10) {
      alert('Crop selection is too small. Please draw a larger area.');
      return;
    }

    try {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error('Canvas not ready');
      
      const pxX = Math.min(cropStart.x, cropEnd.x);
      const pxY = Math.min(cropStart.y, cropEnd.y);

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = pxW;
      cropCanvas.height = pxH;
      const cropCtx = cropCanvas.getContext('2d');
      if (!cropCtx) throw new Error('Could not create crop canvas context');
      cropCtx.drawImage(canvas, pxX, pxY, pxW, pxH, 0, 0, pxW, pxH);
      
      const blob = await new Promise<Blob | null>(resolve => cropCanvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Failed to capture selection as image.');
      
      const previewUrl = URL.createObjectURL(blob);
      
      const updatedLocalQuestion = {
        id: editingLocalId,
        question: selectedQuestion,
        chunks: [...chunks],
        coords: { 
          x: pxX / canvas.width, 
          y: pxY / canvas.height, 
          w: pxW / canvas.width, 
          h: pxH / canvas.height, 
          page: pageNum 
        },
        imageBlob: blob,
        previewUrl,
        randomizedIds
      };

      setLocalQuestions(prev => prev.map(lq => lq.id === editingLocalId ? updatedLocalQuestion : lq));
      setActivePreviewUrl(previewUrl);
      // Keep attached after update to allow further continuous editing
    } catch (err: any) {
      console.error('[ReadingCreator] Update error:', err);
      alert(`Failed to update question: ${err.message || 'Unknown error'}`);
    }
  };

  const handleRemoveLocalQuestion = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setLocalQuestions(prev => prev.filter(lq => lq.id !== id));
  };

  const handleLoadFromQueue = (lq: typeof localQuestions[0]) => {
    // 1. Restore question and chunks
    setSelectedQuestion(lq.question);
    setChunks(preprocessLoadedChunks(lq.chunks));
    setActivePreviewUrl(lq.previewUrl || null);
    
    // 2. Restore PDF Page
    if (lq.coords.page !== pageNum) {
      setPageNum(lq.coords.page);
      setPageNumInput(lq.coords.page.toString());
      fetchQuestionsForPage();
    }
    
    // 3. Restore Crop Coordinates (scaled back to current canvas pixels)
    if (canvasRef.current) {
      const canvas = canvasRef.current;
      const restoredStart = { x: lq.coords.x * canvas.width, y: lq.coords.y * canvas.height };
      const restoredEnd = { 
        x: (lq.coords.x + lq.coords.w) * canvas.width, 
        y: (lq.coords.y + lq.coords.h) * canvas.height 
      };
      
      setCropStart(restoredStart);
      setCropEnd(restoredEnd);
      cropStartRef.current = restoredStart;
      cropEndRef.current = restoredEnd;
    }

    // 4. Set as active editing item
    setEditingLocalId(lq.id);
    
    // 5. Scroll to workspace area
    containerRef.current?.scrollTo({ top: 300, behavior: 'smooth' });
  };

  const handleStartNewQuestion = () => {
    setIsResetting(true);
    setEditingLocalId(null);
    setSelectedQuestion(null);
    setChunks([]);
    setActivePreviewUrl(null);
    setSelectedChunkIds([]);
    setPreviewSelections({});
    setPreviewPrefixes({});
    setPreviewChunkOrder([]);
    setCropStart(null);
    setCropEnd(null);
    cropStartRef.current = null;
    cropEndRef.current = null;
    setIsCropping(false);
    
    // Scroll to Top
    containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });

    // End transition
    setTimeout(() => {
      setIsResetting(false);
    }, 400);
  };

  const handlePrepareNewCard = () => {
    // This is the "Templating" reset: only clear the editing ID 
    // so the purple button becomes "Add as NEW" again, but keep data.
    setEditingLocalId(null);
    containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };


  const handlePreviewDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setPreviewChunkOrder((items) => {
        const oldIndex = items.indexOf(active.id as string);
        const newIndex = items.indexOf(over.id as string);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleSavePractice = async () => {
    if (localQuestions.length === 0) {
      alert('Please add at least one question to the practice.');
      return;
    }
    
    setSaving(true);
    try {
      // 1. Create the Reading Practice record
      // Use the first question as a base for the title if not set
      const practiceTitle = title || localQuestions[0].question.question.substring(0, 50);
      console.log('[ReadingCreator] Saving practice record:', practiceTitle, editId ? `(Editing: ${editId})` : '(New)');
      
      let coverUrl = localQuestions[0].previewUrl;

      // If it's a new image (from an actual blob), upload it
      if (localQuestions[0].imageBlob.size > 0) {
        const fileName = `${user?.id || 'guest'}_p_${Date.now()}.png`;
        const { error: uploadError } = await supabase.storage.from('reading-passages').upload(fileName, localQuestions[0].imageBlob);
        if (uploadError) throw uploadError;
        const { data: { publicUrl } } = supabase.storage.from('reading-passages').getPublicUrl(fileName);
        coverUrl = publicUrl;
      }

      const practicePayload = {
        title: practiceTitle,
        passage_image_url: coverUrl,
        created_by: user?.id,
        source_pdf_url: selectedPdf?.fileUrl || null,
        reward_coins: 0,
        practice_mode: lockedPracticeMode,
        is_deleted: false // Ensure it's not deleted if we're editing
      };

      let practiceId = editId;

      if (editId) {
        const { error: dbError } = await supabase
          .from('reading_practices')
          .update(practicePayload)
          .eq('id', editId);
        if (dbError) throw dbError;
      } else {
        const { data: practiceData, error: dbError } = await supabase
          .from('reading_practices')
          .insert(practicePayload)
          .select()
          .single();
        if (dbError) throw dbError;
        practiceId = practiceData.id;
      }

      // 2. Replace only questions that belong to the locked mode.
      // Hidden leftover questions from other modes stay untouched.
      if (editId) {
        const { data: existingQuestions, error: existingError } = await supabase
          .from('reading_questions')
          .select('id, interaction_type')
          .eq('practice_id', editId);
        if (existingError) throw existingError;

        const matchingIds = (existingQuestions || [])
          .filter((question: { interaction_type?: string | null }) =>
            isReadingPracticePlayQuestion(question.interaction_type)
            && questionMatchesPracticeMode(question.interaction_type, lockedPracticeMode),
          )
          .map((question: { id: string }) => question.id);

        if (matchingIds.length > 0) {
          const { error: deleteError } = await supabase
            .from('reading_questions')
            .delete()
            .in('id', matchingIds);
          if (deleteError) throw deleteError;
        }
      }

      const questionPromises = localQuestions.map(async (lq, index) => {
        let imageUrl = lq.previewUrl;
        
        // If it's a new image (from an actual blob), upload it
        if (lq.imageBlob.size > 0) {
          const fileName = `${user?.id || 'guest'}_q_${Date.now()}_${index}.png`;
          const { error: uploadError } = await supabase.storage.from('reading-passages').upload(fileName, lq.imageBlob);
          if (uploadError) throw uploadError;
          const { data: { publicUrl } } = supabase.storage.from('reading-passages').getPublicUrl(fileName);
          imageUrl = publicUrl;
        }

        const interactionType = mapPracticeModeToInteractionType(lockedPracticeMode);

        const insertData = {
          practice_id: practiceId,
          question_text: lq.question.question,
          correct_answer: lq.question.answer,
          error_sentence: lq.question.error_sentence,
          error: lq.question.error,
          interaction_type: interactionType,
          level: lq.question.page || 1,
          evidence_coords: lq.coords,
          question_image_url: imageUrl,
          order_index: index,
          category: practiceCategory || null, // Sync category to saved questions
          metadata: {
            chunks: lq.chunks.map(c => ({ id: c.id, text: c.text, alternatives: c.alternatives, mode: c.mode })),
            randomized_ids: lq.randomizedIds,
            source_pdf_id: selectedPdf?.pageId,
            notion_question_id: lq.question.id,
            questions_db_id: questionsDbId,
            day: lq.question.day,
          }
        };

        // 3. Sync to Notion: update the 'Mode' property
        try {
          console.log('[ReadingCreator] Syncing to Notion for page:', lq.question.id);
          const { error: notionError } = await supabase.functions.invoke('notion-api', {
            body: {
              action: 'update-page-properties',
              pageId: lq.question.id,
              properties: {
                'Mode': {
                  select: { name: bankMode }
                }
              }
            }
          });
          if (notionError) {
            console.error('[ReadingCreator] Notion sync failed for page:', lq.question.id, notionError);
          }
        } catch (nErr) {
          console.error('[ReadingCreator] Notion sync exception:', nErr);
          // Don't throw here, we still want to save the practice even if Notion sync fails for one item
        }

        console.log('ReadingPracticeCreator: Saving question:', insertData);
        return supabase.from('reading_questions').insert(insertData).select();
      });

      const results = await Promise.all(questionPromises);
      const errors = results.filter(r => r.error);
      if (errors.length > 0) {
        throw new Error(`Failed to save some questions: ${errors[0].error?.message}`);
      }

      console.log('[ReadingCreator] Save complete!');
      alert(editId ? 'Reading practice updated successfully!' : 'Reading practice saved successfully!');
      
      // Cleanup preview URLs (only for new blobs)
      localQuestions.forEach(q => {
        if (q.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(q.previewUrl);
        }
      });
      
      if (onComplete) onComplete('success');
      else if (onCancel) onCancel();
    } catch (err: any) {
      console.error('[ReadingCreator] Save error:', err);
      alert(`Failed to save: ${err.message || 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  // Rendering Helpers
  const renderStepIndicator = () => {
    const steps: { key: CreatorStep; label: string }[] = [
      { key: 'select-pdf', label: 'PDF' },
      { key: 'workspace', label: 'Workspace' }
    ];
    return (
      <div className="flex items-center justify-center gap-2 mb-4">
        {steps.map((s, i) => (
          <React.Fragment key={s.key}>
            <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-bold transition-all ${
              step === s.key ? 'bg-indigo-600 text-white shadow-sm' : 
              steps.findIndex(x => x.key === step) > i ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-400'
            }`}>
              <div className={`w-4 h-4 rounded-full flex items-center justify-center text-[8px] ${
                step === s.key ? 'bg-white text-indigo-600' : 
                steps.findIndex(x => x.key === step) > i ? 'bg-indigo-500 text-white' : 'bg-slate-200 text-slate-500'
              }`}>
                {steps.findIndex(x => x.key === step) > i ? <Check className="w-2.5 h-2.5" /> : (i + 1)}
              </div>
              {s.label}
            </div>
            {i < steps.length - 1 && <div className="w-3 h-px bg-slate-200" />}
          </React.Fragment>
        ))}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 overflow-hidden" ref={containerRef}>
      {/* Header */}
      <div className="p-3 sm:p-4 bg-white border-b flex flex-wrap items-center justify-between gap-3 sm:gap-4 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-slate-800 uppercase tracking-tighter text-sm">{editId ? 'Edit' : 'Universal'} Reading Creator</h2>
            <div className="flex items-center gap-2">
              <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded font-bold uppercase">{step}</span>
              {selectedPdf && <span className="text-[10px] text-blue-500 font-bold truncate max-w-xs">{selectedPdf.name}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {step === 'workspace' && (
            <button
              onClick={handleSavePractice}
              disabled={saving || localQuestions.length === 0}
              className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-bold text-sm shadow-md transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {editId ? 'Save Changes' : 'Save Practice'}
            </button>
          )}
          {onCancel && (
            <button onClick={onCancel} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg font-bold">Exit</button>
          )}
          {step !== 'select-pdf' && (
            <button 
              onClick={() => {
                if (step === 'workspace') setStep('select-pdf');
              }}
              className="px-4 py-2 text-sm text-blue-600 hover:bg-blue-50 rounded-lg font-bold flex items-center gap-2"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
          )}
        </div>
      </div>

      <div className={`flex-1 flex flex-col lg:flex-row overflow-hidden transition-all duration-300 ${isResetting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}`}>
        {/* LEFT: NOTION BANK SIDEBAR (20% W on desktop, stacked on mobile/tablet) */}
        {step === 'workspace' && (
          <div className="w-full max-h-[38vh] lg:max-h-none lg:w-1/5 lg:min-w-[220px] border-b lg:border-b-0 lg:border-r bg-white flex flex-col shadow-[4px_0_15px_rgba(0,0,0,0.02)] z-10 transition-all duration-300 overflow-hidden shrink-0">
            <div className="px-5 py-4 border-b flex flex-col gap-3 bg-slate-50/80 backdrop-blur-sm sticky top-0 z-10 w-full">
              <div className="flex flex-col gap-2.5">
                <h3 className="font-black text-slate-800 text-[10px] uppercase tracking-[0.2em] flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-indigo-600" /> Practice Info
                </h3>
                
                {/* Practice Title Input */}
                <div className="flex flex-col gap-1">
                  <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Practice Title</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter practice title..."
                    className="w-full text-[9px] px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-bold transition-all focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <h3 className="font-black text-slate-800 text-[10px] uppercase tracking-[0.2em] flex items-center gap-2 mt-2 pt-2 border-t border-slate-100">
                  <Database className="w-3.5 h-3.5 text-indigo-600" /> Notion Bank
                </h3>
                
                {/* Questions Database ID Input */}
                <div className="flex flex-col gap-1">
                  <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Database ID</span>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={questionsDbId}
                      onChange={(e) => {
                        const newId = e.target.value.trim();
                        setQuestionsDbId(newId);
                        localStorage.setItem('aplus_questions_db_id', newId);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          fetchQuestionsForPage();
                        }
                      }}
                      placeholder="Questions DB ID..."
                      className="w-full text-[9px] px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-bold transition-all focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
                    />
                    <button
                      onClick={fetchQuestionsForPage}
                      disabled={loading || !questionsDbId}
                      className="p-1.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 disabled:opacity-50 rounded-xl transition-all shrink-0 flex items-center justify-center border border-indigo-100"
                      title="Fetch Questions"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>
                
                {/* Category Selector */}
                <div className="flex flex-col gap-1">
                  <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Category</span>
                  <select
                    value={practiceCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPracticeCategory(val);
                      localStorage.setItem('aplus_practice_category', val);
                    }}
                    className="w-full text-[9px] px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-bold transition-all cursor-pointer focus:bg-white"
                  >
                    <option value="">All Categories</option>
                    {existingCategories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                
                {/* THE SWITCH TOGGLE (Stacked for sidebar) */}
                <div className="relative flex flex-col bg-slate-200/50 p-1 rounded-2xl w-full gap-1 border border-slate-100 shadow-inner">
                  {[
                    { id: 'Unscramble', label: 'UNSCRAMBLE', color: 'bg-indigo-600' },
                    { id: 'Proofreading', label: 'PROOFREADING', color: 'bg-amber-500' },
                    { id: 'Advance', label: 'ADVANCED', color: 'bg-emerald-500' }
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      disabled
                      className={`relative py-1.5 rounded-xl text-[7px] font-black tracking-wider ${
                        bankMode === m.id ? `${m.color} text-white shadow-sm` : 'hidden'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-[8px] font-bold text-slate-400">
                  {`Locked: ${lockedModeLabel}`}
                </p>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
              <div className="flex flex-col gap-4 h-full">
                {loading ? (
                  <div className="flex flex-col gap-3 w-full">{[...Array(6)].map((_, i) => <div key={i} className="w-full h-12 bg-slate-50 rounded-xl animate-pulse" />)}</div>
                ) : fetchError ? (
                  <div className="w-full p-4 bg-red-50 rounded-xl border border-red-100 text-center">
                    <p className="text-[9px] font-black uppercase text-red-600">Sync Failed</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4 h-full min-h-0">
                    {/* Day Selection (Horizontal scroll in sidebar) */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none shrink-0 border-b border-slate-50">
                      {Array.from(new Set(questionsOnPage.map(q => q.day).filter(Boolean)))
                        .sort((a, b) => {
                          const dayA = parseInt(a!.replace(/\D/g, '')) || 0;
                          const dayB = parseInt(b!.replace(/\D/g, '')) || 0;
                          return dayA - dayB;
                        })
                        .map(day => (
                          <button
                            key={day}
                            onClick={() => setSelectedDay(day!)}
                            className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-all font-black text-[9px] shrink-0 ${
                              selectedDay === day 
                                ? 'bg-indigo-600 text-white shadow-md' 
                                : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                            }`}
                          >
                            {day}
                          </button>
                        ))}
                    </div>

                    {/* Question List */}
                    <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar">
                      {questionsOnPage
                        .filter(q => q.day === selectedDay)
                        .filter(q => {
                          const qMode = q.mode?.toLowerCase() || '';
                          if (bankMode === 'Advance') return qMode.startsWith('advanc');
                          if (bankMode === 'Proofreading') return qMode.startsWith('proof');
                          return qMode.startsWith('unscrambl') || qMode.startsWith('rearrang') || (!qMode.startsWith('proof') && !qMode.startsWith('advanc'));
                        })
                        .filter(q => !localQuestions.some(lq => lq.question.id === q.id))
                        .map(q => (
                          <button 
                            key={q.id} 
                            onClick={() => handleSelectQuestion(q)} 
                            className={`w-full text-left rounded-xl border-2 transition-all p-3 group relative overflow-hidden ${
                              selectedQuestion?.id === q.id 
                                ? 'border-indigo-600 bg-indigo-50/30' 
                                : 'border-slate-50 hover:border-indigo-100 hover:bg-white hover:shadow-md'
                            }`}
                          >
                            <div className="flex justify-between items-start mb-1">
                              <span className={`text-[8px] font-black ${selectedQuestion?.id === q.id ? 'text-indigo-600' : 'text-slate-400'}`}>P{q.page || '-'}</span>
                              {selectedQuestion?.id === q.id && <Check className="w-3 h-3 text-indigo-600" />}
                            </div>
                            <p className={`text-[10px] font-black leading-tight line-clamp-2 ${selectedQuestion?.id === q.id ? 'text-indigo-900' : 'text-slate-800'}`}>
                              {bankMode === 'Proofreading' ? (q.error_sentence || q.question) : q.question}
                            </p>
                          </button>
                        ))}
                      {questionsOnPage.filter(q => q.day === selectedDay).length === 0 && (
                        <p className="text-center py-8 text-slate-300 text-[9px] font-bold uppercase tracking-widest">Select a day</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-2 bg-white/50 border-b">{renderStepIndicator()}</div>
          <div className="flex-1 overflow-auto p-4 lg:p-8 flex flex-col items-center">
            
            {/* STEP 1: SELECT SOURCE (DEFAULT: FROM INVENTORY / PASSAGE CROPS) */}
            {step === 'select-pdf' && (
            <div className="w-full max-w-6xl space-y-6">
              {/* Source Switcher */}
              <div className="bg-white border border-slate-200 rounded-2xl p-1.5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMaterialSource('inventory')}
                  className={`min-h-[48px] px-4 py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all ${
                    materialSource === 'inventory'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Database className="w-4 h-4 shrink-0" />
                  <span>From Inventory</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    materialSource === 'inventory' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}>
                    Passage Crops
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMaterialSource('upload')}
                  className={`min-h-[48px] px-4 py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all ${
                    materialSource === 'upload'
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>Upload PDF</span>
                </button>
              </div>

              {materialSource === 'upload' ? (
                /* Local Upload (preserved) */
                <div className="space-y-4 max-w-2xl mx-auto">
                  <h3 className="text-lg font-black text-slate-800">Upload PDF</h3>
                  <div className="relative group">
                    <input type="file" accept="application/pdf" onChange={handleFileChange} className="hidden" id="pdf-upload" />
                    <label htmlFor="pdf-upload" className="flex flex-col items-center justify-center border-4 border-dashed border-slate-200 rounded-[2rem] p-8 sm:p-12 hover:border-blue-400 hover:bg-blue-50 cursor-pointer transition-all bg-white shadow-xl">
                      <Upload className="w-12 h-12 text-slate-300 group-hover:text-blue-500 mb-4" />
                      <span className="text-lg font-black text-slate-700 text-center">Choose PDF File</span>
                      <p className="text-sm text-slate-400 font-bold mt-2 text-center">Drag and drop or click to browse</p>
                      {file && <span className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-black shadow-lg break-all">{file.name}</span>}
                    </label>
                  </div>
                </div>
              ) : (
                /* From Inventory: Existing Passage Crops Inventory */
                <div className="space-y-6">
                  {/* Toolbar: Filter, Search, Refresh */}
                  <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-lg space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base sm:text-lg font-black text-slate-800 flex items-center gap-2">
                          <Layers className="w-5 h-5 text-indigo-600 shrink-0" />
                          Passage Crops Inventory
                        </h3>
                        <p className="text-xs font-medium text-slate-500 mt-0.5">
                          Select an existing passage crop to reuse directly in the workspace without re-cropping or re-uploading.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-xl text-xs font-black">
                          {filteredPassageCrops.length} / {passageCrops.length}
                        </span>
                        <button
                          type="button"
                          onClick={fetchPassageCrops}
                          disabled={loadingCrops}
                          className="min-h-[40px] min-w-[40px] p-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-600 transition-all flex items-center justify-center disabled:opacity-50"
                          title="Refresh Passage Crops"
                        >
                          <RotateCcw className={`w-4 h-4 ${loadingCrops ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div className="relative lg:col-span-2">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={cropSearch}
                          onChange={(e) => setCropSearch(e.target.value)}
                          placeholder="Search by Day, PDF name, or Category..."
                          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
                        />
                      </div>
                      <select
                        value={cropCategoryFilter}
                        onChange={(e) => setCropCategoryFilter(e.target.value)}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-indigo-500 focus:bg-white cursor-pointer"
                      >
                        <option value="all">All Categories</option>
                        {existingCategories.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                        <option value="none">Uncategorized</option>
                      </select>
                    </div>

                    {/* Optional Notion Question Bank ID (collapsible) */}
                    <details className="pt-2 border-t border-slate-100 group">
                      <summary className="cursor-pointer text-[11px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5 select-none list-none">
                        <Database className="w-3.5 h-3.5 text-indigo-500" />
                        Notion Question Bank (optional)
                        {questionsOnPage.length > 0 && !fetchError && (
                          <span className="ml-auto text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                            {questionsOnPage.length} loaded
                          </span>
                        )}
                      </summary>
                      <div className="mt-3 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={questionsDbId}
                          onChange={(e) => {
                            const newId = e.target.value.trim();
                            setQuestionsDbId(newId);
                            localStorage.setItem('aplus_questions_db_id', newId);
                            setFetchError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              fetchQuestionsForPage(true);
                            }
                          }}
                          placeholder="Enter Notion Questions Database ID..."
                          className="flex-1 min-h-[44px] text-xs px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => fetchQuestionsForPage(true)}
                          disabled={loading || !questionsDbId}
                          className="min-h-[44px] px-4 py-2.5 bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 rounded-xl font-bold transition-all flex items-center justify-center gap-2 text-xs shadow-sm shrink-0"
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                          Fetch
                        </button>
                      </div>
                      {fetchError && (
                        <div className="mt-2 p-2.5 bg-red-50 border border-red-100 rounded-xl text-xs text-red-600 font-medium">
                          {fetchError.message}
                        </div>
                      )}
                    </details>
                  </div>

                  {/* Selected Crop Summary Banner */}
                  {selectedInventoryCrop && (
                    <div className="bg-indigo-50 border-2 border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <div className="w-20 h-24 rounded-xl overflow-hidden bg-white border border-indigo-100 shrink-0 shadow-sm">
                        <img
                          src={selectedInventoryCrop.question_image_url}
                          alt={formatPassageCropLabel(selectedInventoryCrop)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-600 text-white">
                            Selected Crop
                          </span>
                          {selectedInventoryCrop.metadata?.day !== null && selectedInventoryCrop.metadata?.day !== undefined && String(selectedInventoryCrop.metadata.day).trim() !== '' && (
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-white text-indigo-700 border border-indigo-200">
                              Day {selectedInventoryCrop.metadata.day}
                            </span>
                          )}
                          {selectedInventoryCrop.category && (
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                              {selectedInventoryCrop.category}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-black text-slate-800 truncate">
                          {selectedInventoryCrop.metadata?.pdf_name || selectedInventoryCrop.question_text || 'Saved Passage Crop'}
                        </p>
                        <p className="text-xs font-bold text-slate-500">
                          Page {normalizePassageCropCoords(selectedInventoryCrop.evidence_coords).page} · Ready to enter Reading Creator Workspace directly
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedInventoryCrop(null)}
                        className="min-h-[40px] px-3 py-2 text-xs font-bold text-slate-600 hover:text-red-600 bg-white border border-slate-200 rounded-xl shrink-0"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  {/* Passage Crops Grid */}
                  {loadingCrops && passageCrops.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-[2rem] p-12 flex flex-col items-center justify-center gap-3 shadow-sm">
                      <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                      <p className="text-xs font-bold text-slate-400">Loading Passage Crops...</p>
                    </div>
                  ) : cropsError ? (
                    <div className="bg-red-50 border border-red-100 rounded-3xl p-8 text-center space-y-2">
                      <p className="text-sm font-black text-red-700">Unable to load Passage Crops</p>
                      <p className="text-xs text-red-600">{cropsError}</p>
                      <button
                        type="button"
                        onClick={fetchPassageCrops}
                        className="mt-2 min-h-[40px] px-4 py-2 bg-white border border-red-200 text-red-700 rounded-xl text-xs font-bold hover:bg-red-100"
                      >
                        Retry
                      </button>
                    </div>
                  ) : filteredPassageCrops.length === 0 ? (
                    <div className="bg-white border-2 border-dashed border-slate-200 rounded-[2rem] p-12 flex flex-col items-center justify-center text-center gap-2">
                      <Database className="w-10 h-10 text-slate-200" />
                      <p className="text-sm font-black text-slate-600">
                        {passageCrops.length === 0 ? 'No Passage Crops found in Inventory.' : 'No Passage Crops match your filter.'}
                      </p>
                      <p className="text-xs text-slate-400 font-medium">
                        {passageCrops.length === 0
                          ? 'Create crops in Reading Management → Inventory → Passage Crops, or switch to Upload PDF.'
                          : 'Try clearing the search or choosing another category.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {filteredPassageCrops.map((crop) => {
                        const isSelected = selectedInventoryCrop?.id === crop.id;
                        const coords = normalizePassageCropCoords(crop.evidence_coords);
                        const dayText = crop.metadata?.day !== null && crop.metadata?.day !== undefined && String(crop.metadata.day).trim() !== ''
                          ? `Day ${crop.metadata.day}`
                          : 'Crop';
                        return (
                          <button
                            key={crop.id}
                            type="button"
                            onClick={() => {
                              setSelectedInventoryCrop(crop);
                              setTempSelectedPdf(null);
                              if (!title && (crop.metadata?.pdf_name || crop.question_text)) {
                                setTitle(formatPassageCropLabel(crop));
                              }
                            }}
                            className={`text-left bg-white rounded-3xl border-2 overflow-hidden transition-all flex flex-col group shadow-sm hover:shadow-lg ${
                              isSelected
                                ? 'border-indigo-600 ring-4 ring-indigo-100'
                                : 'border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden border-b border-slate-100 w-full">
                              <img
                                src={crop.question_image_url}
                                alt={formatPassageCropLabel(crop)}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                                <span className="px-2.5 py-1 bg-indigo-600/90 backdrop-blur-sm text-white rounded-full text-[10px] font-black uppercase tracking-wider shadow">
                                  {dayText}
                                </span>
                                {crop.category && (
                                  <span className="px-2.5 py-1 bg-emerald-500/90 backdrop-blur-sm text-white rounded-full text-[10px] font-black uppercase tracking-wider shadow">
                                    {crop.category}
                                  </span>
                                )}
                              </div>
                              <div className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all ${
                                isSelected
                                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-md'
                                  : 'bg-white/85 border-white text-transparent'
                              }`}>
                                <Check className="w-4 h-4" />
                              </div>
                            </div>
                            <div className="p-4 flex-1 flex flex-col w-full gap-1">
                              <p className="text-xs font-black text-slate-800 truncate">
                                {crop.metadata?.pdf_name || crop.question_text || dayText}
                              </p>
                              <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 mt-auto pt-2 border-t border-slate-50">
                                <span>{crop.created_at ? new Date(crop.created_at).toLocaleDateString() : ''}</span>
                                <span className="text-indigo-600 font-black uppercase">P{coords.page}</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* MODES SELECTION */}
              {(selectedInventoryCrop || selectedPdf || tempSelectedPdf || questionsOnPage.length > 0) && (
                <div className="mt-6 pt-6 border-t border-slate-200 flex flex-col items-center animate-in fade-in slide-in-from-top-4 duration-500">
                  <h3 className="text-xl font-black text-slate-800 mb-2 uppercase tracking-widest text-center">
                    {modeLocked ? 'Practice Mode Locked' : 'Select Practice Mode'}
                  </h3>
                  <p className="text-xs text-slate-500 font-bold mb-6 text-center">
                    {modeLocked
                      ? `This practice stays on ${lockedModeLabel}. Create a new practice to use another mode.`
                      : selectedInventoryCrop
                      ? `Using Passage Crop: ${formatPassageCropLabel(selectedInventoryCrop)}`
                      : selectedPdf || tempSelectedPdf
                      ? `Using selected PDF: ${(tempSelectedPdf || selectedPdf)?.name}`
                      : 'No PDF selected - Using existing passage crops for each Day'
                    }
                  </p>
                  <div className="flex flex-wrap justify-center gap-3 sm:gap-4 w-full">
                    {[
                      { id: 'Unscramble', icon: Database, color: 'bg-indigo-600', label: 'Unscramble' },
                      { id: 'Proofreading', icon: Check, color: 'bg-amber-500', label: 'Proofreading' },
                      { id: 'Advance', icon: Zap, color: 'bg-emerald-500', label: 'Advanced' }
                    ].filter((m) => !modeLocked || m.id === bankMode).map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (!modeLocked) {
                            setBankMode(m.id as any);
                            setModeLocked(true);
                          }
                          if (selectedInventoryCrop) {
                            const coords = normalizePassageCropCoords(selectedInventoryCrop.evidence_coords);
                            inventoryCropPinnedRef.current = true;
                            setSelectedPdf({
                              pageId: 'inventory',
                              name: formatPassageCropLabel(selectedInventoryCrop),
                              fileUrl: selectedInventoryCrop.metadata?.pdf_url || undefined,
                            });
                            setAutoFetchedCrop({
                              image_url: selectedInventoryCrop.question_image_url,
                              coords,
                            });
                            setActivePreviewUrl(selectedInventoryCrop.question_image_url);
                            setCropStart({ x: coords.x, y: coords.y });
                            setCropEnd({ x: coords.x + coords.w, y: coords.y + coords.h });
                            if (selectedInventoryCrop.metadata?.day !== null && selectedInventoryCrop.metadata?.day !== undefined && String(selectedInventoryCrop.metadata.day).trim() !== '') {
                              setSelectedDay(String(selectedInventoryCrop.metadata.day));
                            }
                            if (selectedInventoryCrop.category) {
                              setPracticeCategory(selectedInventoryCrop.category);
                            }
                            if (questionsOnPage.length === 0 && questionsDbId) {
                              fetchQuestionsForPage();
                            }
                          } else if (tempSelectedPdf) {
                            setSelectedPdf(tempSelectedPdf);
                            setTempSelectedPdf(null);
                          } else if (!selectedPdf) {
                            setSelectedPdf({ pageId: 'inventory', name: 'Passage Crops (Inventory Mode)' });
                          }
                          setStep('workspace');
                        }}
                        className={`${m.color} text-white min-h-[48px] px-6 sm:px-8 py-3.5 sm:py-4 rounded-3xl font-black shadow-xl hover:scale-105 transition-all flex items-center justify-center gap-3`}
                      >
                        <m.icon className="w-5 h-5" />
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            )}

            {/* STEP 2: UNIFIED WORKSPACE (VERTICAL REDESIGN) */}
            {step === 'workspace' && (
              <div className="w-full h-full flex flex-col gap-8 overflow-y-auto max-w-7xl mx-auto px-4 pb-12">
                           {/* NOTION BANK MOVED TO SIDEBAR */}

              {/* MIDDLE: PDF & CROPPING (FULL WIDTH) */}
              <div className="flex-1 flex flex-col gap-4 overflow-hidden min-h-[450px]">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 sm:px-6 py-3 sm:py-4 rounded-[2rem] shadow-xl border border-slate-100 shrink-0">
                  <div className="flex items-center gap-4">
                    {selectedPdf?.pageId !== 'inventory' ? (
                      <div className="flex items-center gap-1 p-1 bg-slate-50 rounded-xl border border-slate-100">
                        <button onClick={() => { const p = Math.max(1, pageNum - 1); setPageNum(p); setPageNumInput(p.toString()); fetchQuestionsForPage(); }} disabled={pageNum <= 1 || loading} className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all disabled:opacity-20"><ChevronLeft className="w-4 h-4" /></button>
                        <div className="flex items-center gap-2 px-3">
                          <input type="text" value={pageNumInput} onChange={(e) => setPageNumInput(e.target.value)} onBlur={() => { const v = parseInt(pageNumInput); if (!isNaN(v) && v >= 1 && v <= numPages) { setPageNum(v); fetchQuestionsForPage(); } else { setPageNumInput(pageNum.toString()); } }} className="w-10 h-8 text-center font-black border-2 border-slate-200 rounded-xl text-sm focus:border-indigo-500 outline-none transition-all" />
                          <span className="text-xs font-bold text-slate-400 uppercase tracking-widest whitespace-nowrap">of {numPages}</span>
                        </div>
                        <button onClick={() => { const p = Math.min(numPages, pageNum + 1); setPageNum(p); setPageNumInput(p.toString()); fetchQuestionsForPage(); }} disabled={pageNum >= numPages || loading} className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all disabled:opacity-20"><ChevronRight className="w-4 h-4" /></button>
                      </div>
                    ) : (
                      <div className="px-4 py-2 bg-indigo-50 text-indigo-700 font-black text-[10px] uppercase tracking-wider rounded-xl border border-indigo-100 flex items-center gap-1.5 shadow-sm">
                        <Database className="w-3.5 h-3.5" /> Passage Crop Mode (No PDF)
                      </div>
                    )}
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-2 sm:gap-4">
                    <div className="flex items-center gap-3 pr-2 sm:pr-4 border-r-0 sm:border-r-2 border-slate-100">
                      <span className="text-[10px] font-black text-slate-800 uppercase tracking-[0.2em] flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-600" /> Evidence Canvas
                      </span>
                    </div>
                    
                    <button 
                      onClick={handleStartNewQuestion} 
                      className="min-h-[40px] flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-white text-slate-600 hover:text-red-600 rounded-2xl font-black text-xs uppercase tracking-widest transition-all border-2 border-slate-100 hover:border-red-100 shadow-sm group"
                    >
                      <RotateCcw className="w-3.5 h-3.5 group-hover:-rotate-90 transition-transform" /> Full Reset (Blank Slot)
                    </button>

                    <button onClick={() => { setCropStart(null); setCropEnd(null); }} className="flex items-center gap-2 px-4 py-2 bg-slate-50 text-slate-500 hover:bg-slate-100 rounded-xl font-black text-[10px] uppercase tracking-wider transition-all border border-slate-100">
                      <RotateCcw className="w-3.5 h-3.5" /> Clear Crop Only
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto bg-slate-100/50 rounded-[2.5rem] border-4 border-white shadow-2xl relative flex justify-center p-8 backdrop-blur-sm">
                  {selectedPdf?.pageId === 'inventory' || !pdfDoc ? (
                    <div className="flex flex-col items-center justify-center p-8 bg-white rounded-3xl shadow-sm border border-slate-100 max-w-md mx-auto my-auto text-center animate-in fade-in duration-300">
                      {activePreviewUrl || autoFetchedCrop?.image_url ? (
                        <div className="flex flex-col items-center gap-4">
                          <img 
                            src={activePreviewUrl || autoFetchedCrop?.image_url} 
                            className="max-h-[300px] rounded-2xl shadow-lg border border-slate-200 object-contain" 
                            alt="Passage Crop" 
                          />
                          <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full uppercase tracking-wider">
                            {activePreviewUrl ? 'Saved Question Crop' : `Pre-defined Crop for Day ${selectedQuestion?.day || 'N/A'}`}
                          </span>
                        </div>
                      ) : (
                        <div className="text-center p-8">
                          <Database className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                          <p className="text-sm font-black text-slate-600">No Pre-defined Passage Crop Found</p>
                          <p className="text-xs text-slate-400 font-bold mt-1">Please ensure a crop has been saved for Day {selectedQuestion?.day || 'N/A'} in the Passage Bulk Cropper.</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div 
                      className="relative bg-white shadow-[0_32px_64px_-12px_rgba(0,0,0,0.14)] h-fit w-fit transition-transform hover:scale-[1.002]" 
                      onMouseDown={handleMouseDown} 
                      onMouseMove={handleMouseMove} 
                      onMouseUp={handleMouseUp}
                    >
                      {loading && <div className="absolute inset-0 bg-white/60 flex flex-col items-center justify-center z-10 backdrop-blur-md"><Loader2 className="w-12 h-12 animate-spin text-indigo-600" /><p className="mt-4 text-xs font-black text-indigo-900 uppercase tracking-widest">Rendering Page...</p></div>}
                      <canvas ref={canvasRef} className="max-w-full h-auto cursor-crosshair block rounded-sm shadow-sm" />
                      <div 
                        ref={overlayRef}
                        className="absolute border-[3px] border-indigo-500 bg-indigo-500/10 pointer-events-none shadow-[0_0_25px_rgba(79,70,229,0.4)] ring-2 ring-white/50"
                        style={{ 
                          display: cropStart && cropEnd ? 'block' : 'none',
                          left: cropStart ? Math.min(cropStart.x, cropEnd?.x || cropStart.x) : 0,
                          top: cropStart ? Math.min(cropStart.y, cropEnd?.y || cropStart.y) : 0,
                          width: cropStart && cropEnd ? Math.abs(cropStart.x - cropEnd.x) : 0,
                          height: cropStart && cropEnd ? Math.abs(cropStart.y - cropEnd.y) : 0
                        }} 
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* BOTTOM: CHUNK EDITOR (FULL WIDTH) */}
              <div className="h-[280px] shrink-0 flex flex-col bg-white rounded-[2rem] shadow-xl border border-slate-100 overflow-hidden">
                <div className="px-6 py-4 border-b flex items-center justify-between bg-slate-50/80 backdrop-blur-sm sticky top-0 z-10">
                  <div className="flex items-center gap-3">
                    <div className="p-1.5 bg-indigo-600 text-white rounded-lg shadow-lg shadow-indigo-100">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-black text-slate-800 text-[10px] uppercase tracking-[0.2em]">Chunk Synthesizer</h3>
                      <p className="text-[9px] font-bold text-slate-400 -mt-0.5">Divide the answer into manageable learning steps</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => initializeChunks(selectedQuestion?.answer || '')} className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-500 hover:bg-slate-200 rounded-xl font-black text-[10px] uppercase tracking-wider transition-all"><RotateCcw className="w-3.5 h-3.5" /> Reset</button>
                    <button onClick={combineChunks} disabled={selectedChunkIds.length < 2} className="px-5 py-2 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 rounded-xl font-black text-[10px] uppercase tracking-wider transition-all disabled:opacity-30">Combine Steps</button>
                  </div>
                </div>
                
                <div className="flex-1 overflow-x-auto p-6">
                  {chunks.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-300 gap-3 opacity-50">
                      <Type className="w-10 h-10" />
                      <p className="text-xs font-black uppercase tracking-widest">Select a question to edit chunks</p>
                    </div>
                  ) : (
                    <div className="flex gap-4 h-full pb-2">
                      {chunks.map((chunk) => {
                        const isSelected = selectedChunkIds.includes(chunk.id);
                        return (
                          <div key={chunk.id} className={`flex flex-col gap-3 p-4 min-w-[140px] w-fit rounded-3xl border-2 transition-all ${isSelected ? 'bg-indigo-50/50 border-indigo-500 shadow-lg shadow-indigo-100' : 'bg-white border-slate-100 hover:border-indigo-200 hover:shadow-md'}`}>
                            <div className={`flex items-center justify-between cursor-pointer`} onClick={() => toggleChunkSelection(chunk.id)}>
                              <span className={`text-sm font-black truncate pr-2 ${isSelected ? 'text-indigo-900' : 'text-slate-800'}`}>{chunk.text}</span>
                              <div className={`w-5 h-5 rounded-lg flex items-center justify-center transition-all ${isSelected ? 'bg-indigo-600 text-white rotate-0' : 'bg-slate-100 text-slate-400 hover:bg-indigo-100 hover:text-indigo-600'}`}>{isSelected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}</div>
                            </div>

                            <button
                              onClick={(e) => { e.stopPropagation(); handleToggleMode(chunk.id); }}
                              className={`w-full py-1 text-[8px] font-black uppercase tracking-widest rounded-lg border transition-all ${
                                !chunk.mode ? 'bg-white border-slate-100 text-slate-400 hover:border-indigo-200 hover:text-indigo-600' :
                                chunk.mode === 'noun' ? 'bg-amber-600 border-amber-600 text-white shadow-lg shadow-amber-100' : 
                                chunk.mode === 'preposition' ? 'bg-emerald-600 border-emerald-600 text-white shadow-lg shadow-emerald-100' :
                                'bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100'
                              }`}
                            >
                              {!chunk.mode ? 'Switch Mode' : chunk.mode === 'noun' ? 'Noun Mode' : chunk.mode === 'preposition' ? 'Preposition Mode' : 'Verb Mode'}
                            </button>

                            {chunk.mode === 'preposition' ? (
                              <div className="space-y-2 mt-1 border-t border-slate-100 pt-3 flex-1 overflow-y-auto min-h-0">
                                <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                                  <input 
                                    type="text" 
                                    placeholder="Add option..." 
                                    className="w-full text-[10px] px-2 py-1.5 border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
                                    onPointerDown={e => e.stopPropagation()}
                                    onKeyDown={(e) => {
                                      e.stopPropagation();
                                      if (e.key === 'Enter' && e.currentTarget.value) {
                                        const val = e.currentTarget.value.trim().toLowerCase();
                                        if (!chunk.alternatives.find(a => a.text === val) && val !== chunk.text.toLowerCase()) {
                                          setChunks(prev => prev.map(c => c.id === chunk.id ? {
                                            ...c,
                                            alternatives: [...c.alternatives, { text: val }]
                                          } : c));
                                        }
                                        e.currentTarget.value = '';
                                      }
                                    }}
                                  />
                                </div>
                                <div className="flex flex-wrap gap-1" onClick={e => e.stopPropagation()}>
                                  {chunk.alternatives.map(alt => (
                                    <span key={alt.text} className="px-2 py-1 bg-slate-100 border border-slate-200 rounded text-[9px] font-bold text-slate-700 flex items-center gap-1">
                                      {alt.text}
                                      <button
                                        onPointerDown={e => e.stopPropagation()}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setChunks(prev => prev.map(c => c.id === chunk.id ? {
                                            ...c,
                                            alternatives: c.alternatives.filter(a => a.text !== alt.text)
                                          } : c));
                                        }}
                                        className="text-slate-400 hover:text-red-500"
                                      >x</button>
                                    </span>
                                  ))}
                                  {chunk.alternatives.length === 0 && (
                                    <p className="text-[9px] text-slate-400 italic text-center py-2 w-full">Press Enter to add options</p>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-1 mt-1 border-t border-slate-100 pt-3 flex-1 overflow-y-auto min-h-0">
                                {chunk.mode && (chunk.mode === 'noun' ? getNounForms(chunk.text) : getVerbForms(chunk.text)).map((vForm) => {
                                  const isChecked = (chunk.selectedFormTypes || []).includes(vForm.type!);
                                  return (
                                    <label
                                      key={vForm.type}
                                      className={`flex items-start gap-2 p-1.5 rounded-xl cursor-pointer transition-all ${isChecked ? 'bg-indigo-50 border-indigo-100' : 'hover:bg-slate-50 border-transparent'}`}
                                      onClick={(e) => { e.stopPropagation(); handleToggleVerbForm(chunk.id, vForm); }}
                                    >
                                      <div className={`mt-0.5 w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-all ${isChecked ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
                                        {isChecked && <Check className="w-2.5 h-2.5 text-white" />}
                                      </div>
                                      <div className="flex flex-col">
                                        <span className={`text-[10px] font-bold leading-none ${isChecked ? 'text-indigo-900' : 'text-slate-600'}`}>
                                          {vForm.prefix ? <span className="opacity-50 mr-1 italic">{vForm.prefix}</span> : null}
                                          {vForm.text}
                                        </span>
                                        <span className="text-[7px] font-black uppercase tracking-tighter text-slate-400 mt-0.5">
                                          {vForm.type!.replace('_', ' ')}
                                        </span>
                                      </div>
                                    </label>
                                  );
                                })}
                                {/* Fallback if no forms detected but mode is set */}
                                {(chunk.mode === 'verb' || chunk.mode === 'noun') && (chunk.mode === 'noun' ? getNounForms(chunk.text) : getVerbForms(chunk.text)).length === 0 && (
                                  <p className="text-[9px] text-slate-400 italic text-center py-2">No forms detected</p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>


                {/* UNIFIED INTERACTIVE PREVIEW & SAVE */}
                {chunks.length > 0 && (
                  <div className="mt-8 border-t-2 border-slate-50 pt-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-amber-500 text-white rounded-xl shadow-lg shadow-amber-100">
                          <Check className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-black text-slate-800 text-sm uppercase tracking-widest">Interactive Preview</h3>
                          <p className="text-[10px] font-bold text-slate-400 -mt-0.5">Test the student experience and stage the question</p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50/50 p-8 rounded-[3rem] border border-slate-100 relative mb-8">
                      <DndContext 
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handlePreviewDragEnd}
                      >
                        <SortableContext 
                          items={previewChunkOrder}
                          strategy={horizontalListSortingStrategy}
                        >
                          <div className="flex flex-wrap gap-3 p-2">
                            {previewChunkOrder.map(chunkId => {
                              const chunk = chunks.find(c => c.id === chunkId);
                              if (!chunk) return null;
                              return (
                                <SortablePreviewChunk 
                                  key={chunk.id}
                                  chunk={chunk}
                                  previewSelections={previewSelections}
                                  setPreviewSelections={setPreviewSelections}
                                  previewPrefixes={previewPrefixes}
                                  setPreviewPrefixes={setPreviewPrefixes}
                                />
                              );
                            })}
                          </div>
                        </SortableContext>
                      </DndContext>

                      <div className="flex flex-col gap-3 mt-8">
                        {editingLocalId ? (
                          <>
                            <button
                              onClick={() => handleUpdateQuestion(chunks.map(c => c.id).sort(() => Math.random() - 0.5))}
                              disabled={saving || !cropStart}
                              className="w-full py-5 bg-indigo-600 text-white rounded-[2rem] font-black text-lg hover:bg-indigo-700 shadow-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3"
                            >
                              <Check className="w-6 h-6" />
                              {`Update Card #${localQuestions.findIndex(q => q.id === editingLocalId) + 1} in Queue`}
                            </button>
                            <button
                              onClick={() => handleAddQuestion(chunks.map(c => c.id).sort(() => Math.random() - 0.5))}
                              disabled={saving || !cropStart}
                              className="w-full py-3 bg-emerald-600 text-white rounded-[1.5rem] font-bold text-sm hover:bg-emerald-700 shadow-lg transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                              <Plus className="w-4 h-4" />
                              Add as NEW Question (Card #{localQuestions.length + 1})
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => handleAddQuestion(chunks.map(c => c.id).sort(() => Math.random() - 0.5))}
                            disabled={saving || !cropStart}
                            className="w-full py-5 bg-indigo-600 text-white rounded-[2rem] font-black text-lg hover:bg-indigo-700 shadow-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3"
                          >
                            <Plus className="w-6 h-6" />
                            {`Add as NEW Question (Card #${localQuestions.length + 1})`}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* BOTTOM: PRACTICE QUEUE (20% H) */}
            {step === 'workspace' && (
              <div className="h-1/5 border-t bg-white flex flex-col shadow-[0_-4px_15px_rgba(0,0,0,0.02)] z-10 transition-all duration-300">
                <div className="p-3 border-b bg-slate-50/50 flex items-center justify-between">
                  <div className="flex items-center gap-6">
                    <div className="flex items-center gap-2">
                      <div className="p-1 bg-indigo-600 text-white rounded-md">
                        <Layers className="w-3 h-3" />
                      </div>
                      <h3 className="font-black text-slate-800 text-[9px] uppercase tracking-wider">Practice Queue</h3>
                      <div className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full text-[8px] font-black">
                        {localQuestions.length}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={handleSavePractice}
                        disabled={saving || localQuestions.length === 0}
                        className="px-6 py-1.5 bg-emerald-500 text-white rounded-lg font-black text-[9px] uppercase tracking-widest hover:bg-emerald-600 shadow-sm transition-all active:scale-95 disabled:opacity-30 flex items-center gap-2"
                      >
                        {saving ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Database className="w-2.5 h-2.5" />}
                        Finalize
                      </button>
                      <button
                        onClick={handlePrepareNewCard}
                        className="px-6 py-1.5 bg-white border border-slate-200 text-indigo-600 rounded-lg font-black text-[9px] uppercase tracking-widest hover:bg-indigo-50 transition-all flex items-center gap-2"
                      >
                        <Plus className="w-3 h-3" />
                        Template Next
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-x-auto p-4 custom-scrollbar flex gap-4 min-w-0">
                  {localQuestions.length > 0 ? (
                    localQuestions.map((lq, idx) => (
                      <div 
                        key={lq.id} 
                        onClick={() => handleLoadFromQueue(lq)}
                        className={`group relative bg-white rounded-xl border-2 p-2 transition-all cursor-pointer hover:shadow-md shrink-0 w-64 ${
                          editingLocalId === lq.id ? 'border-indigo-500 shadow-indigo-50' : 'border-slate-100'
                        }`}
                      >
                        <button 
                          onClick={(e) => handleRemoveLocalQuestion(lq.id, e)}
                          className="absolute top-1 right-1 p-1 bg-white text-slate-300 hover:text-red-500 rounded-md shadow-sm opacity-0 group-hover:opacity-100 transition-opacity z-10 border"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                        
                        <div className="flex gap-3 h-full">
                          <div className="w-24 h-full bg-slate-50 rounded-lg overflow-hidden shrink-0 border border-slate-100">
                            <img src={lq.previewUrl} className="w-full h-full object-cover" alt="Crop" />
                          </div>
                          <div className="flex-1 min-w-0 flex flex-col justify-center">
                            <div className="flex items-center gap-1.5 mb-1">
                              <span className="w-4 h-4 rounded bg-slate-800 text-white flex items-center justify-center font-black text-[8px]">{idx + 1}</span>
                              <span className="text-[7px] font-black text-slate-400 uppercase tracking-widest truncate">Question {idx + 1}</span>
                            </div>
                            <p className="text-[9px] font-bold text-slate-800 line-clamp-2 leading-tight">{lq.question.question}</p>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300 gap-3">
                      <Plus className="w-6 h-6 opacity-20" />
                      <p className="text-[9px] font-black uppercase tracking-widest opacity-50">Add questions to see them here</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };
