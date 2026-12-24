import React, { useState, useEffect } from 'react';
import { BookOpen, Star, Clock, Trophy, Play, Loader2, Search, Filter, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { ReadingChallenge } from '@/components/reading/ReadingChallenge';
import {
  formatReadingPracticeModeLabel,
  resolveReadingPracticeMode,
  summarizePracticeQuestions,
  type ReadingPracticeMode,
} from '@/lib/reading/practiceMode';
import { canStartReadingPlay } from '@/lib/reading/practicePlay';

interface ReadingPractice {
  id: string;
  title: string;
  passage_image_url: string;
  created_at: string;
  question_count?: number;
  completed?: boolean;
  completed_at?: string;
  type: string;
  assignmentId: string;
  practiceMode: ReadingPracticeMode;
}

interface ReadingLearningPageProps {
  practiceId?: string;
  assignmentId?: string;
  onComplete?: () => void;
  onExit?: () => void;
}

export const ReadingLearningPage: React.FC<ReadingLearningPageProps> = ({
  practiceId: initialPracticeId,
  assignmentId: initialAssignmentId,
  onComplete,
  onExit
}) => {

  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [practices, setPractices] = useState<ReadingPractice[]>([]);
  const [selectedPracticeId, setSelectedPracticeId] = useState<string | null>(initialPracticeId || null);
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(initialAssignmentId || null);
  const [searchQuery, setSearchQuery] = useState('');
  const [hasAutoStarted, setHasAutoStarted] = useState(false);

  useEffect(() => {
    fetchPractices();
  }, []);

  const fetchPractices = async () => {
    if (!user) return;
    setLoading(true);
    try {
      // Use the unified assignments RPC to get correctly filtered practices
      const { data, error } = await supabase.rpc('get_student_assignments_unified' as any, {
        target_user_id: user.id
      }) as { data: any[], error: any };

      if (error) throw error;

      
      // Filter for reading modes and format
      const readingAssignments = (data || [])
        .filter((a: any) => a.assignment_type === 'reading' && a.source !== 'auto_recommend')
        .map((a: any) => {
          const practiceMode = resolveReadingPracticeMode(a.content_data);
          return {
            id: a.content_data?.practice_id || a.id,
            assignmentId: a.assignment_id,
            title: a.title,
            completed: a.completed,
            completed_at: a.completed_at,
            practiceMode,
            type: practiceMode === 'unscramble'
              ? 'reading-unscramble'
              : practiceMode === 'advanced'
                ? 'reading-advanced'
                : 'reading-proof',
            level_info: a.assignment_level || a.level_info,
            passage_image_url: '',
            question_count: 0
          };
        });

      // To get the actual practice details (images, etc), we need to join with reading_practices
      if (readingAssignments.length > 0) {
        const practiceIds = Array.from(new Set(readingAssignments.map((a: any) => a.id)));
        const { data: practiceDetails, error: detailsError } = await supabase
          .from('reading_practices')
          .select('id, passage_image_url, reading_questions(interaction_type)')
          .in('id', practiceIds);

        if (detailsError) throw detailsError;

        const detailMap = new Map(practiceDetails?.map(p => [p.id, p]));
        
        const finalData = readingAssignments.map((a: any) => {
          const details = detailMap.get(a.id) as {
            passage_image_url?: string;
            reading_questions?: Array<{ interaction_type?: string | null }>;
          } | undefined;
          const practiceMode = a.practiceMode;
          const summary = summarizePracticeQuestions(details?.reading_questions || [], practiceMode);
          return {
            ...a,
            practiceMode,
            passage_image_url: details?.passage_image_url || '',
            question_count: summary.matchingCount,
            displayTitle: `${a.title} (${formatReadingPracticeModeLabel(practiceMode)})`
          };
        });

        setPractices(finalData);

        // If we have an initial practice but it wasn't selected yet (due to detail loading)
        // ensure it has proper interaction mode from data
        if (initialPracticeId && !selectedPracticeId && !hasAutoStarted) {
          setSelectedPracticeId(initialPracticeId);
          setHasAutoStarted(true);
        }
      } else {
        setPractices([]);
      }
    } catch (err) {
      console.error('Error fetching practices:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredPractices = practices.filter(p => 
    p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p as any).displayTitle?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const masteredCount = practices.filter(p => p.completed).length;

  if (selectedPracticeId && user) {
    const selectedPractice = practices.find(p => p.assignmentId === (activeAssignmentId || initialAssignmentId))
      || practices.find(p => p.id === selectedPracticeId);
    if (loading && !selectedPractice) {
      return (
        <div className="min-h-screen bg-slate-50 pt-24 pb-20 px-6 flex flex-col items-center justify-center">
          <Loader2 className="w-12 h-12 animate-spin text-indigo-600" />
          <p className="mt-4 text-slate-500 font-medium">Preparing your library...</p>
        </div>
      );
    }
    const playAssignmentId = activeAssignmentId || selectedPractice?.assignmentId || null;
    const matchedAssignment = practices.find((practice) => practice.assignmentId === playAssignmentId);
    if (!loading && playAssignmentId && !matchedAssignment) {
      return (
        <ReadingChallenge
          practiceId={selectedPracticeId}
          studentId={user.id}
          backLabel={initialPracticeId ? 'Back to Assignments' : 'Back to Reading Practice'}
          onComplete={() => {
            setSelectedPracticeId(null);
            setActiveAssignmentId(null);
            if (initialPracticeId && onComplete) onComplete();
          }}
          onExit={() => {
            setSelectedPracticeId(null);
            setActiveAssignmentId(null);
            if (initialPracticeId && onExit) onExit();
          }}
        />
      );
    }

    return (
      <ReadingChallenge 
        practiceId={selectedPracticeId}
        studentId={user.id}
        assignmentId={canStartReadingPlay({ assignmentId: playAssignmentId, practiceId: selectedPracticeId })
          ? playAssignmentId || undefined
          : undefined}
        backLabel={initialPracticeId ? 'Back to Assignments' : 'Back to Reading Practice'}
        onComplete={() => {

          setSelectedPracticeId(null);
          setActiveAssignmentId(null);
          if (initialPracticeId && onComplete) {
            onComplete();
          } else {
            fetchPractices();
          }
        }}
        onExit={() => {
          setSelectedPracticeId(null);
          setActiveAssignmentId(null);
          if (initialPracticeId && onExit) {
            onExit();
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pt-24 pb-20 px-6">
      <div className="max-w-7xl mx-auto">
        {/* Hero Section */}
        <div className="bg-gradient-to-br from-indigo-600 to-purple-700 rounded-[2.5rem] p-12 mb-12 relative overflow-hidden shadow-2xl shadow-indigo-200">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-indigo-400/20 rounded-full translate-y-1/2 -translate-x-1/2 blur-2xl" />
          
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-12">
            <div className="text-center md:text-left max-w-xl">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/20 backdrop-blur-md rounded-full text-white text-xs font-bold uppercase tracking-widest mb-6">
                <Star className="w-4 h-4 text-yellow-300 fill-yellow-300" />
                Reading Master
              </div>
              <h1 className="text-5xl font-black text-white mb-6 leading-tight">Master Reading Comprehension</h1>
              <p className="text-indigo-100 text-lg font-medium leading-relaxed">
                Interact with passages, build logical sentence structures, and earn rewards while sharpening your accuracy.
              </p>
            </div>
            
            <div className="flex-shrink-0 grid grid-cols-2 gap-4">
              <div className="bg-white/10 backdrop-blur-md p-6 rounded-3xl border border-white/20 text-center">
                <Trophy className="w-8 h-8 text-yellow-400 mx-auto mb-2" />
                <p className="text-white font-black text-2xl">{masteredCount}</p>
                <p className="text-indigo-200 text-[10px] font-bold uppercase tracking-widest">Mastered</p>
              </div>
              <div className="bg-white/10 backdrop-blur-md p-6 rounded-3xl border border-white/20 text-center">
                <Clock className="w-8 h-8 text-indigo-300 mx-auto mb-2" />
                <p className="text-white font-black text-2xl">{practices.length}</p>
                <p className="text-indigo-200 text-[10px] font-bold uppercase tracking-widest">Available</p>
              </div>
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-6 mb-10">
          <div className="relative w-full md:w-96 group">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
            <input 
              type="text"
              placeholder="Search practices..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-14 pr-6 py-4 bg-white border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all shadow-sm"
            />
          </div>
          <div className="flex items-center gap-3">
            <button className="p-4 bg-white border border-slate-200 rounded-2xl text-slate-600 hover:bg-slate-50 transition-colors shadow-sm">
              <Filter className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Practice Grid */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <Loader2 className="w-12 h-12 animate-spin text-indigo-600" />
            <p className="mt-4 text-slate-500 font-medium">Preparing your library...</p>
          </div>
        ) : filteredPractices.length === 0 ? (
          <div className="bg-white rounded-[2rem] p-20 flex flex-col items-center text-center border-2 border-dashed border-slate-200">
            <div className="w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-6 text-slate-300">
              <BookOpen className="w-12 h-12" />
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">No practices found</h2>
            <p className="text-slate-500">Check back later or try a different search term.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredPractices.map((practice: any) => (
              <div 
                key={`${practice.id}-${practice.type}`}
                className="group bg-white rounded-[2rem] border border-slate-200 overflow-hidden hover:shadow-2xl hover:shadow-indigo-100 transition-all hover:-translate-y-1"
              >
                <div className="aspect-[16/10] relative overflow-hidden">
                  <img 
                    src={practice.passage_image_url} 
                    alt={practice.title}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="absolute top-4 right-4 flex flex-col gap-2 items-end">
                    <div className="px-3 py-1 bg-white/90 backdrop-blur-md rounded-full text-[10px] font-black uppercase tracking-widest text-indigo-600 shadow-lg">
                      {practice.question_count} Questions
                    </div>
                    <div className="px-3 py-1 bg-indigo-600 rounded-full text-[10px] font-black uppercase tracking-widest text-white shadow-lg">
                      {formatReadingPracticeModeLabel(practice.practiceMode)}
                    </div>
                    <div className="px-3 py-1 bg-amber-500 rounded-full text-[10px] font-black uppercase tracking-widest text-white shadow-lg">
                      {practice.level_info}
                    </div>
                    {practice.completed && (
                      <div className="px-3 py-1 bg-green-500 rounded-full text-[10px] font-black uppercase tracking-widest text-white shadow-lg flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Done
                      </div>
                    )}
                  </div>
                </div>
                <div className="p-8">
                  <h3 className="text-xl font-bold text-slate-800 mb-4 line-clamp-2 leading-tight group-hover:text-indigo-600 transition-colors">
                    {practice.displayTitle}
                  </h3>
                  <div className="flex items-center justify-between mt-auto pt-6 border-t border-slate-50">
                    <div className="flex items-center gap-4 text-xs font-bold text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                        Bonus Exp
                      </span>
                    </div>
                    <button 
                      onClick={() => {
                        setSelectedPracticeId(practice.id);
                        setActiveAssignmentId(practice.assignmentId);
                      }}
                      className="px-6 py-3 bg-indigo-50 text-indigo-600 rounded-xl font-bold flex items-center gap-2 hover:bg-indigo-600 hover:text-white transition-all active:scale-95"
                    >
                      <Play className="w-4 h-4" />
                      Start
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
