import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PREFERRED_DEFAULT_CLASS, pickDefaultClass } from '@/constants/classDefaults';
import { getHKTodayString, getHKTomorrowString, getHKTodayStartISO, isHKMorningTime, isWithinToiletAllowanceTime } from '@/utils/dateUtils';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { useDashboardTheme } from '@/context/DashboardThemeContext';
import { ClassDistributor } from '@/components/admin/ClassDistributor';
import { REWARD_REASONS } from '@/constants/rewardConfig';
import { CoinAwardModal } from '@/components/admin/CoinAwardModal';
import { StudentProfileModal } from '@/components/admin/StudentProfileModal';
import { History, Settings2, LayoutGrid, Users, Activity, Layers, Save, Zap, UserCheck, CalendarDays, Sparkles, RotateCcw, Sun, BookOpen, Clock, Play, Trash2 } from 'lucide-react';
import { holidayService, HolidayConfig } from '@/services/holidayService';
import { playSuccessSound } from '@/utils/audio';
import { BroadcastQuickBar } from '@/components/admin/notifications/BroadcastQuickBar';
import { SendNotificationModal } from '@/components/admin/notifications/SendNotificationModal';
import { NotificationTemplate } from '@/types/notifications';
import { MorningDutiesBoard } from '@/components/admin/MorningDutiesBoard';
import { TimetableBoard } from '@/components/admin/TimetableBoard';
import { StudentNameSidebar } from '@/components/admin/StudentNameSidebar';
import { AvatarImageItem } from '@/components/avatar/avatarParts';
import { isArchivedClassName } from '@/utils/archiveClassExporter';
import {
  allUserClassesArchived,
  formatClassesLabel,
  getActiveUserClasses,
  getUserClasses,
} from '@/lib/users/classMembership';
export { isArchivedClassName };

import { AvatarCustomizationModal } from '@/components/avatar/AvatarCustomizationModal';
import { InteractiveQuizDashboard } from '@/components/admin/InteractiveQuizDashboard';
import { HomeworkModal } from '@/components/admin/HomeworkModal';
import { parseSubjectAssignments, saveAssignments, toNameMap, toNameMapsByClass, type SubjectAssignmentMap } from '@/lib/homework/assignments';
import { markListedHomeworkHandedIn, syncPartialMissingHomeworkTicks } from '@/lib/homework/englishMissing';
import { HomeworkMakeupModal } from '@/components/admin/homework/HomeworkMakeupModal';
import { loadOutstandingHomeworkForStudent } from '@/lib/homework/loadOutstandingHomework';
import type { OutstandingHomeworkItem } from '@/lib/homework/outstandingHomework';
import {
    isMorningDutyHomeworkReason,
    shouldConfirmMorningDutyOverwrite,
    shouldRevertBeforeMorningDutyUpsert,
} from '@/lib/homework/morningDutyAward';
import { fetchManagedClassIds, filterToManagedClasses, resolveManagedClassIds } from '@/lib/staff/managedClasses';
import { coinService } from '@/services/coinService';
import { useDocumentPiP } from '@/hooks/useDocumentPiP';
import { useMorningDutyScheduler, MorningDutySettings } from '@/hooks/useMorningDutyScheduler';
import { PipWindow } from '@/components/common/PipWindow';
import { BroadcastBoard } from '@/components/admin/BroadcastBoard';
import { NotificationTemplateModal } from '@/components/admin/notifications/NotificationTemplateModal';
import { useClassDashGuest } from '@/context/ClassDashGuestContext';
import { ClassDashLinkPanel } from '@/components/admin/ClassDashLinkPanel';
import { bootstrapClassDash, runClassDashAction } from '@/services/classDashLinkService';
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    horizontalListSortingStrategy,
    useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// Global caches to speed up dashboard navigation
let globalAuthUserCache: { users: any[], lastFetch: number } | null = null;
let globalAvatarCatalog: any[] | null = null;
let globalClassesCache: any[] | null = null;
let globalActivitiesCache: any[] | null = null;

export interface UserWithCoins {
    id: string;
    display_name: string | null;
    avatar_url: string | null;
    coins: number;
    virtual_coins?: number;
    daily_real_earned?: number;
    daily_reward_count?: number; // Add this
    /** Legacy display label (comma-separated). Prefer `classes`. */
    class?: string | null;
    classes?: string[];
    class_number: number | null;
    email: string;
    created_at: string;
    is_admin: boolean;
    morning_status?: 'todo' | 'review' | 'completed' | 'absent';
    last_morning_update?: string;
    equipped_item_ids?: string[];
    custom_offsets?: any;
    ecas?: string[];
    toilet_coins?: number;
    daily_counts?: Record<string, any>;
    consequence_count?: number;
}

interface SortableTabProps {
    id: string;
    label: string;
    isActive: boolean;
    onClick: () => void;
    isEditMode: boolean;
    count?: number;
}

function SortableTabComponent({ id, label, isActive, onClick, isEditMode, count }: SortableTabProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 50 : undefined,
    };

    return (
        <button
            ref={setNodeRef}
            style={style}
            {...(isEditMode ? { ...attributes, ...listeners } : {})}
            onClick={isEditMode ? undefined : onClick}
            className={`
                flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-all whitespace-nowrap
                ${isActive
                    ? 'bg-blue-600 text-white shadow-md scale-105'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'}
                ${isEditMode ? 'cursor-grab active:cursor-grabbing border-dashed border-blue-400 bg-blue-50/30' : ''}
                ${isDragging ? 'opacity-50' : ''}
            `}
        >
            <Users size={16} />
            {label === 'Unassigned' ? 'Unassigned' : label}
            {count !== undefined && (
                <span className={`ml-1 text-xs px-1.5 py-0.5 rounded-full ${isActive ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>
                    {count}
                </span>
            )}
        </button>
    );
}

const SortableTab = React.memo(SortableTabComponent, (prevProps, nextProps) => {
    if (prevProps.id !== nextProps.id) return false;
    if (prevProps.label !== nextProps.label) return false;
    if (prevProps.isActive !== nextProps.isActive) return false;
    if (prevProps.isEditMode !== nextProps.isEditMode) return false;
    if (prevProps.count !== nextProps.count) return false;
    return true; // Ignore changes to the inline onClick function
});

export function ClassDashboardPage() {
    const { user: currentUser, isAdmin, isStaff, session } = useAuth();
    const guest = useClassDashGuest();
    const isGuest = guest.isGuest;
    const navigate = useNavigate();
    const { theme } = useDashboardTheme();

    const [groupedUsers, setGroupedUsers] = useState<Record<string, UserWithCoins[]>>({});
    const [avatarCatalog, setAvatarCatalog] = useState<AvatarImageItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showAwardModal, setShowAwardModal] = useState(false);
    const [selectedForAward, setSelectedForAward] = useState<string[]>([]); // For legacy CoinAwardModal
    const [dailyHomeworkMap, setDailyHomeworkMap] = useState<Record<string, SubjectAssignmentMap>>({});
    const [tomorrowHomeworkMap, setTomorrowHomeworkMap] = useState<Record<string, SubjectAssignmentMap>>({});
    const homeworkNameMaps = useMemo(() => toNameMapsByClass(dailyHomeworkMap), [dailyHomeworkMap]);
    const [morningDutyRefreshCounter, setMorningDutyRefreshCounter] = useState(0);
    const [guestMorningLogs, setGuestMorningLogs] = useState<any[]>([]);

    const fetchDailyHomework = async () => {
        const todayDate = getHKTodayString();
        const tomorrowDate = getHKTomorrowString();
        try {
            const { data, error } = await supabase
                .from('daily_homework')
                .select('class_name, date, assignments')
                .in('date', [todayDate, tomorrowDate]);
            
            if (error) throw error;
            
            const todayMap: Record<string, SubjectAssignmentMap> = {};
            const tomorrowMap: Record<string, SubjectAssignmentMap> = {};
            data?.forEach((row: any) => {
                if (row.class_name && row.assignments) {
                    if (row.date === todayDate) {
                        todayMap[row.class_name] = parseSubjectAssignments(row.assignments);
                    } else if (row.date === tomorrowDate) {
                        tomorrowMap[row.class_name] = parseSubjectAssignments(row.assignments);
                    }
                }
            });
            setDailyHomeworkMap(todayMap);
            setTomorrowHomeworkMap(tomorrowMap);
        } catch (err) {
            console.error('Error fetching daily homework:', err);
        }
    };

    const handleSetupDailyHomework = async (className: string, assignments: SubjectAssignmentMap | Record<string, string[]>) => {
        const todayDate = getHKTodayString();
        const merged = saveAssignments(dailyHomeworkMap[className], assignments);
        try {
            if (isGuest && guest.token) {
                await runClassDashAction(guest.token, 'upsert_daily_homework', {
                    date: todayDate,
                    assignments: merged,
                });
            } else {
                const { error } = await supabase
                    .from('daily_homework')
                    .upsert({
                        date: todayDate,
                        class_name: className,
                        assignments: merged
                    }, {
                        onConflict: 'date,class_name'
                    });

                if (error) throw error;
            }
            
            setDailyHomeworkMap(prev => ({
                ...prev,
                [className]: merged
            }));
        } catch (err: any) {
            console.error('Failed to setup daily homework:', err);
            alert(`Failed to save today's homework configuration: ${err.message || 'Unknown error'}`);
            throw err;
        }
    };

    const handleSetupTomorrowHomework = async (className: string, assignments: SubjectAssignmentMap | Record<string, string[]>) => {
        const tomorrowDate = getHKTomorrowString();
        const merged = saveAssignments(tomorrowHomeworkMap[className], assignments);
        try {
            if (isGuest && guest.token) {
                await runClassDashAction(guest.token, 'upsert_daily_homework', {
                    date: tomorrowDate,
                    assignments: merged,
                });
            } else {
                const { error } = await supabase
                    .from('daily_homework')
                    .upsert({
                        date: tomorrowDate,
                        class_name: className,
                        assignments: merged
                    }, {
                        onConflict: 'date,class_name'
                    });

                if (error) throw error;
            }
            
            setTomorrowHomeworkMap(prev => ({
                ...prev,
                [className]: merged
            }));
        } catch (err: any) {
            console.error('Failed to setup tomorrow\'s homework:', err);
            alert(`Failed to save tomorrow's homework configuration: ${err.message || 'Unknown error'}`);
            throw err;
        }
    };

    // New Selection State
    const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
    const [availableRewards, setAvailableRewards] = useState<any[]>([]);

    useEffect(() => {
        const fetchAvailableRewards = async () => {
            const { data } = await (supabase
                .from('class_rewards' as any)
                .select('*')
                .order('title', { ascending: true }) as any);
            if (data) setAvailableRewards(data);
        };
        fetchAvailableRewards();

        const handleUpdate = () => {
            fetchAvailableRewards();
        };

        window.addEventListener('classRewardsUpdated', handleUpdate);
        return () => window.removeEventListener('classRewardsUpdated', handleUpdate);
    }, []);
    const [isSyncing, setIsSyncing] = useState(false);
    const [isSyncingBalances, setIsSyncingBalances] = useState(false);
    const [showMorningDuties, setShowMorningDuties] = useState(() => isHKMorningTime());
    
    // Auto-scroll to morning duties when it opens
    useEffect(() => {
        if (showMorningDuties) {
            setTimeout(() => {
                const element = document.getElementById('morning-duties-bottom');
                if (element) {
                    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }, 300); // Wait for animation
        }
    }, [showMorningDuties]);

    const [showNameSidebar, setShowNameSidebar] = useState(false);
    const [showQuizBoard, setShowQuizBoard] = useState(false);
    const [showBroadcastBoard, setShowBroadcastBoard] = useState(false);
    const [showNotificationTemplateModal, setShowNotificationTemplateModal] = useState(false);
    const [showSendNotificationModal, setShowSendNotificationModal] = useState(false);
    const [activeTemplate, setActiveTemplate] = useState<NotificationTemplate | null>(null);
    const [showTimetable, setShowTimetable] = useState(false);
    const [cycleData, setCycleData] = useState<{ day: string, cycle: string, date: string, studentOnDuty: string, isHoliday: boolean } | null>(null);
    const [isCycleLoading, setIsCycleLoading] = useState(false);
    const [holidayConfig, setHolidayConfig] = useState<HolidayConfig>({ holidayMode: false, manualHolidays: [] });

    const fetchCycleData = async () => {
        setIsCycleLoading(true);
        try {
            const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
            const fnUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/notion-api`;

            const response = await fetch(fnUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${session?.access_token || anonKey}`,
                    'apikey': anonKey,
                    'Content-Type': 'application/json',
                    'x-action': 'get-cycle-day'
                },
                body: JSON.stringify({
                    action: 'get-cycle-day'
                })
            });

            // Parallel fetch holiday settings from system_config
            holidayService.getHolidayConfig().then(setHolidayConfig);


            const responseText = await response.text();
            let data = null;
            try {
                data = JSON.parse(responseText);
            } catch (e) {
                throw new Error(`Edge function returned non-JSON: ${response.status} ${responseText}`);
            }

            if (!response.ok) {
                console.error('[Dashboard] Notion API Error for Cycle Day:', data);
                if (response.status === 404 && data && data.object === 'error') {
                    throw new Error(`Cycle Day DB not found in Notion! Ensure the DB is shared with the Supabase Integration.`);
                }
                throw new Error(data.error || data.message || 'Error fetching cycle data');
            }

            if (data && data.found) {
                setCycleData({
                    day: data.cycleDay || '-',
                    cycle: data.cycleNumber || '-',
                    studentOnDuty: data.studentOnDuty || '-',
                    date: data.title || data.date || new Date().toLocaleDateString('en-HK'),
                    isHoliday: !!data.isHoliday
                });
            } else if (data && !data.found) {
                console.warn('[Dashboard] No cycle found for today:', data.date);
                setCycleData({
                    day: '-',
                    cycle: '-',
                    studentOnDuty: '-',
                    date: data.date || new Date().toLocaleDateString('en-HK'),
                    isHoliday: false
                });
            }
        } catch (err) {
            console.error('Error fetching cycle data:', err);
        } finally {
            setIsCycleLoading(false);
        }
    };
    const handleToggleHoliday = async () => {
        setIsSyncing(true);
        try {
            const result = await holidayService.toggleGlobalHoliday();
            if (result.success) {
                console.log('[Dashboard] Global holiday toggled successfully');
                const newConfig = await holidayService.getHolidayConfig();
                setHolidayConfig(newConfig);
            } else {
                console.error('[Dashboard] Toggle failed:', result.error);
                alert('Failed to update holiday mode: ' + (result.error?.message || 'Unknown error'));
            }
        } catch (err) {
            console.error('[Dashboard] Unexpected error toggling holiday:', err);
            alert('An unexpected error occurred while toggling holiday mode.');
        } finally {
            setIsSyncing(false);
        }
    };

    const isTodayHoliday = useMemo(() => {
        if (holidayConfig.holidayMode) return true;
        if (cycleData?.isHoliday) return true;
        const today = getHKTodayString();
        return holidayConfig.manualHolidays.includes(today);
    }, [cycleData, holidayConfig]);

    const handleSyncBalances = async () => {
        if (!isAdmin) return;
        const confirmed = window.confirm('Are you sure you want to re-synchronize all student coin balances with their learning history? This will include missing Phonics and Memorization rewards.');
        if (!confirmed) return;

        setIsSyncingBalances(true);
        try {
            console.log('[Dashboard] Starting manual coin balance rebuild...');
            const { error } = await (supabase as any).rpc('rebuild_user_balances');
            if (error) throw error;

            alert('Sync completed successfully! Balances have been rebuilt from the audit logs.');
            await fetchUsers({ forceRefresh: true });
        } catch (err: any) {
            console.error('Balance sync failed:', err);
            alert(`Balance sync failed: ${err.message || 'Unknown error'}`);
        } finally {
            setIsSyncingBalances(false);
        }
    };

    const handleSyncUsers = async () => {
        if (!isAdmin) return;
        setIsSyncing(true);
        try {
            console.log('[Dashboard] Starting manual user sync...');
            const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
            const { data, error } = await supabase.functions.invoke('user-management/sync-all-users', {
                headers: {
                    'Authorization': `Bearer ${session?.access_token || anonKey}`,
                    'apikey': anonKey
                },
                body: { adminUserId: currentUser?.id }
            });

            if (error) throw error;

            alert(`Successfully synced ${data.synced} users from Auth.`);
            await fetchUsers({ forceRefresh: true });
        } catch (err: any) {
            console.error('Sync failed:', err);
            alert(`Sync failed: ${err.message || 'Unknown error'}`);
        } finally {
            setIsSyncing(false);
        }
    };

    // Predefined Groups
    const [orderedClasses, setOrderedClasses] = useState<{ id: string, name: string }[]>([]);
    const [orderedActivities, setOrderedActivities] = useState<{ id: string, name: string }[]>([]);
    const [archivedClasses, setArchivedClasses] = useState<string[]>([]);
    const [managedClassIds, setManagedClassIds] = useState<string[] | null>(null);
    const [managedClassesReady, setManagedClassesReady] = useState(!!isAdmin || isGuest);

    // Nav State
    const [viewMode, setViewMode] = useState<'classes' | 'activities'>('classes');
    const [isEditMode, setIsEditMode] = useState(false);
    const [activeClass, setActiveClass] = useState<string>(() => guest.targetClass || PREFERRED_DEFAULT_CLASS);

    useEffect(() => {
        if (isGuest && guest.targetClass) {
            setActiveClass(guest.targetClass);
        }
    }, [isGuest, guest.targetClass]);

    useEffect(() => {
        if (isAdmin || isGuest) {
            setManagedClassIds(null);
            setManagedClassesReady(true);
            return;
        }
        if (!isStaff || !currentUser?.id) return;
        // Wait for a real session token so RLS can return this staff user's assignments.
        if (!session?.access_token) return;

        let cancelled = false;
        setManagedClassesReady(false);
        (async () => {
            try {
                const ids = await fetchManagedClassIds(
                    currentUser.id,
                    session.access_token,
                    getUserClasses(currentUser),
                );
                if (!cancelled) setManagedClassIds(ids);
            } catch (err) {
                console.error('Failed to load managed classes:', err);
                if (!cancelled) {
                    setManagedClassIds(resolveManagedClassIds([], getUserClasses(currentUser)));
                }
            } finally {
                if (!cancelled) setManagedClassesReady(true);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [isAdmin, isGuest, isStaff, currentUser?.id, currentUser?.classes, currentUser?.class, session?.access_token]);

    // PiP State
    const { isSupported: isPipSupported, pipWindow, requestPip, closePip } = useDocumentPiP();
    const [pipContent, setPipContent] = useState<'sidebar' | 'morning-duties' | null>(null);
    
    // Morning Duty Scheduler State
    const [morningDutySettings, setMorningDutySettings] = useState<MorningDutySettings | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [currentStageText, setCurrentStageText] = useState<string | null>(null);

    useEffect(() => {
        const fetchMDSettings = async () => {
            if (activeClass && activeClass !== 'all') {
                const { data, error } = await supabase.from('morning_duty_settings').select('*').eq('class', activeClass).maybeSingle();
                if (error) console.error('[MorningDuty] fetch error:', error);
                console.log('[MorningDuty] settings for', activeClass, ':', data);
                setMorningDutySettings(data || null);
            } else {
                setMorningDutySettings(null);
                setCurrentStageText(null);
            }
        };
        fetchMDSettings();
    }, [activeClass]);

    const handleMorningDutyTrigger = (timeKey: 'alarm1' | 'alarm2' | 'alarm3' | 'deadline') => {
        console.log('[MorningDuty] trigger fired:', timeKey, 'settings:', morningDutySettings);
        if (!morningDutySettings) return;

        if (morningDutySettings.alarm_url) {
            // Create audio element on demand if not yet initialized
            if (!audioRef.current) {
                audioRef.current = new Audio(morningDutySettings.alarm_url);
            } else {
                audioRef.current.src = morningDutySettings.alarm_url;
                audioRef.current.load();
            }
            audioRef.current.play()
                .then(() => console.log('[MorningDuty] audio playing!'))
                .catch(e => console.error('[MorningDuty] Audio playback failed:', e));
        } else {
            console.warn('[MorningDuty] No alarm_url set in settings');
        }

        const messages = morningDutySettings.messages || {};
        
        if (timeKey === 'alarm1') {
            if (messages.alarm1) setCurrentStageText(messages.alarm1);
        } else if (timeKey === 'alarm2') {
            if (messages.alarm2) setCurrentStageText(messages.alarm2);
        } else if (timeKey === 'alarm3') {
            if (messages.alarm3) setCurrentStageText(messages.alarm3);
        } else if (timeKey === 'deadline') {
            if (messages.deadline) setCurrentStageText(messages.deadline);
            if (closePip) closePip();
        }
    };

    const { isTestClass, testState } = useMorningDutyScheduler({
        activeClass: activeClass,
        settings: morningDutySettings,
        isAdmin: !!isAdmin,
        onTrigger: handleMorningDutyTrigger
    });

    useEffect(() => {
        if (!pipWindow) {
            setPipContent(null);
        }
    }, [pipWindow]);

    const isSidebarPoppedOut = pipContent === 'sidebar';

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: { distance: 8 },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    // Modals State
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
    const [selectedHomeworkStudentId, setSelectedHomeworkStudentId] = useState<string | null>(null);
    const [homeworkMakeupOpen, setHomeworkMakeupOpen] = useState(false);
    const [homeworkMakeupItems, setHomeworkMakeupItems] = useState<OutstandingHomeworkItem[]>([]);
    const [homeworkMakeupTarget, setHomeworkMakeupTarget] = useState<{
        id: string;
        name: string;
        className: string;
    } | null>(null);
    const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
    const [consequenceCounts, setConsequenceCounts] = useState<Record<string, number>>({});

    const awardCoinsGuestAware = async (params: {
        userId: string;
        amount: number;
        reason: string;
        type: 'reward' | 'consequence' | 'neutral';
        batchId?: string;
        skipDailyCount?: boolean;
    }) => {
        if (isGuest && guest.token) {
            try {
                await runClassDashAction(guest.token, 'award_coins', params);
                return { success: true as const };
            } catch (error) {
                return { success: false as const, error };
            }
        }
        return coinService.awardCoins(params);
    };

    const deductToiletGuestAware = async (userId: string) => {
        if (isGuest && guest.token) {
            try {
                await runClassDashAction(guest.token, 'deduct_toilet_coins', { userId, amount: 20 });
                return { success: true as const };
            } catch (error) {
                return { success: false as const, error };
            }
        }
        return coinService.deductToiletCoins(userId);
    };

    const fetchUsers = async (options?: { silent?: boolean, forceRefresh?: boolean }) => {
        if (!options?.silent) setIsLoading(true);
        console.time('fetchUsers-total');
        try {
            if (isGuest && guest.token && guest.targetClass) {
                const boot = await bootstrapClassDash(guest.token);
                const today = getHKTodayString();
                const counts: Record<string, number> = {};
                const finalUsers: UserWithCoins[] = (boot.users || []).map((u: any) => {
                    if (u.consequence_count) counts[u.id] = u.consequence_count;
                    const dc = u.daily_counts || {};
                    const isToday = dc.date === today;
                    return {
                        id: u.id,
                        display_name: u.display_name || u.username,
                        avatar_url: u.avatar_url,
                        coins: u.coins || 0,
                        virtual_coins: u.virtual_coins || 0,
                        toilet_coins: u.toilet_coins ?? 100,
                        daily_real_earned: isToday ? (dc.real_earned_amount || dc.real_earned || 0) : 0,
                        daily_reward_count: isToday ? (dc.real_earned_count ?? dc.count ?? 0) : 0,
                        classes: getUserClasses(u).length ? getUserClasses(u) : (guest.targetClass ? [guest.targetClass] : []),
                        class: formatClassesLabel(u, guest.targetClass || 'Unassigned'),
                        class_number: u.class_number || null,
                        email: u.username || '',
                        created_at: u.created_at || new Date().toISOString(),
                        is_admin: false,
                        morning_status: u.morning_status || 'todo',
                        last_morning_update: u.last_morning_update,
                        equipped_item_ids: u.equipped_item_ids || [],
                        custom_offsets: u.custom_offsets,
                        ecas: u.ecas || [],
                    };
                });
                setConsequenceCounts(counts);
                setGroupedUsers({ [guest.targetClass!]: finalUsers });
                setOrderedClasses([{ id: guest.targetClass!, name: guest.targetClass! }]);
                setActiveClass(guest.targetClass!);
                if (boot.daily_homework?.assignments) {
                    setDailyHomeworkMap({ [guest.targetClass!]: parseSubjectAssignments(boot.daily_homework.assignments) });
                }
                setGuestMorningLogs((boot as any).morning_duty_logs || []);
                setIsLoading(false);
                console.timeEnd('fetchUsers-total');
                return;
            }

            let usersData: any[] = [];
            let classData: { id: string, name: string }[] = [];
            let activityData: { id: string, name: string }[] = [];
            let catalogData: any[] = [];

            // 1. Parallel Phase 1: High-level data (Auth, Classes, Activities, Avatar Catalog)
            console.log(`[fetchUsers] Processing users with concurrency limit...`);
            const phase1Promises: Promise<any>[] = [];

            // Auth/List Users (with cache)
            const now = Date.now();
            const useAuthCache = globalAuthUserCache && (now - globalAuthUserCache.lastFetch < 2000) && !options?.forceRefresh;
            const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
            if (useAuthCache) {
                phase1Promises.push(Promise.resolve({ type: 'users', data: globalAuthUserCache!.users }));
            } else {
                phase1Promises.push(supabase.functions.invoke('user-management/list-users', { 
                    headers: {
                        'Authorization': `Bearer ${session?.access_token || anonKey}`,
                        'apikey': anonKey
                    },
                    body: { adminUserId: currentUser?.id }
                })
                    .then(res => {
                        return { type: 'users', data: res.data?.users || [] };
                    }) as any);
            }

            // Classes (with global cache)
            if (globalClassesCache && !options?.forceRefresh) {
                phase1Promises.push(Promise.resolve({ type: 'classes', data: globalClassesCache }));
            } else {
                phase1Promises.push((supabase as any).from('classes').select('id, name, is_archived, order_index').order('order_index')
                    .then((res: any) => ({ type: 'classes', data: res.data || [] })));
            }

            // Activities (with global cache)
            if (globalActivitiesCache && !options?.forceRefresh) {
                phase1Promises.push(Promise.resolve({ type: 'activities', data: globalActivitiesCache }));
            } else {
                phase1Promises.push((supabase as any).from('activities').select('id, name').order('order_index')
                    .then((res: any) => ({ type: 'activities', data: res.data || [] })));
            }

            // Avatar Catalog (with global cache)
            if (globalAvatarCatalog) {
                phase1Promises.push(Promise.resolve({ type: 'catalog', data: globalAvatarCatalog }));
            } else {
                phase1Promises.push(supabase.from('avatar_items').select('*').order('layer_z_index')
                    .then(res => ({ type: 'catalog', data: res.data || [] })) as any);
            }

            const phase1Results = await Promise.all(phase1Promises);

            let rawClassesList: any[] = [];
            phase1Results.forEach(res => {
                if (res.type === 'users') usersData = res.data;
                if (res.type === 'classes') rawClassesList = res.data;
                if (res.type === 'activities') activityData = res.data;
                if (res.type === 'catalog') catalogData = res.data;
            });

            // Extract archived classes list and active classes
            const currentArchivedList = rawClassesList
                .filter((c: any) => c.is_archived || isArchivedClassName(c.name))
                .map((c: any) => c.name.trim());
            setArchivedClasses(currentArchivedList);

            classData = rawClassesList.filter((c: any) => !c.is_archived && !isArchivedClassName(c.name, currentArchivedList));

            // Refresh global caches
            if (usersData.length > 0 && !useAuthCache) globalAuthUserCache = { users: usersData, lastFetch: now };
            globalClassesCache = rawClassesList;
            globalActivitiesCache = activityData;
            globalAvatarCatalog = catalogData;

            const userIds: string[] = usersData?.map((u: any) => u.id) || [];
            if (userIds.length === 0) {
                setGroupedUsers({});
                setIsLoading(false);
                return;
            }

            // 2. Map and Group (Optimization: All data aggregated in Edge Function)
            // Filter out archived students so they never clutter the active dashboard
            const activeUsersData = usersData.filter((u: any) => {
                const list = getUserClasses(u);
                if (list.length === 0) return true;
                return !allUserClassesArchived(u, isArchivedClassName, currentArchivedList);
            });

            const today = getHKTodayString();
            const counts: Record<string, number> = {};

            const finalUsers: UserWithCoins[] = activeUsersData.map((u: any) => {
                if (u.consequence_count) counts[u.id] = u.consequence_count;

                const dc = u.daily_counts || {};
                const isToday = dc.date === today;

                return {
                    id: u.id,
                    display_name: u.display_name || u.username,
                    avatar_url: u.avatar_url,
                    coins: u.coins || 0,
                    virtual_coins: u.virtual_coins || 0,
                    toilet_coins: u.toilet_coins ?? 100,
                    daily_real_earned: isToday ? (dc.real_earned_amount || dc.real_earned || 0) : 0,
                    daily_reward_count: isToday ? (dc.real_earned_count ?? dc.count ?? 0) : 0,
                    classes: getActiveUserClasses(u, isArchivedClassName, currentArchivedList),
                    class: formatClassesLabel(
                        { classes: getActiveUserClasses(u, isArchivedClassName, currentArchivedList) },
                        'Unassigned',
                    ),
                    class_number: u.class_number || null,
                    email: u.username || '',
                    created_at: u.created_at || new Date().toISOString(),
                    is_admin: u.role === 'admin',
                    morning_status: u.morning_status || 'todo',
                    last_morning_update: u.last_morning_update,
                    equipped_item_ids: u.equipped_item_ids || [],
                    custom_offsets: u.custom_offsets,
                    ecas: u.ecas || []
                };
            });

            setConsequenceCounts(counts);
            if (catalogData.length > 0) {
                setAvatarCatalog(catalogData.map(item => ({ ...item, category: item.category as any })));
            }

            // 3. Grouping Logic
            // Auto-populate classes table from distinct user class names, checking all existing/archived classes
            const { data: allDbClasses } = await (supabase as any).from('classes').select('name, is_archived');
            const allKnownNames = new Set((allDbClasses || []).map((c: any) => c.name.trim().toLowerCase()));
            const userClassNames = [...new Set(finalUsers.flatMap((u) => u.classes || []))];
            const missingClasses = userClassNames.filter(name => !allKnownNames.has(name.trim().toLowerCase()) && !isArchivedClassName(name, currentArchivedList));

            if (missingClasses.length > 0) {
                const inserts = missingClasses.map((name, i) => ({ name, order_index: classData.length + i }));
                const { error: insertError } = await (supabase as any).from('classes').insert(inserts);
                if (!insertError) {
                    const { data: refreshed } = await (supabase as any).from('classes').select('id, name, is_archived, order_index').order('order_index');
                    rawClassesList = refreshed || [];
                    classData = rawClassesList.filter((c: any) => !c.is_archived && !isArchivedClassName(c.name, currentArchivedList));
                    globalClassesCache = rawClassesList;
                }
            }

            const scopedClasses = filterToManagedClasses(
                classData,
                isAdmin ? null : (managedClassIds || []),
                !!isAdmin
            );
            setOrderedClasses(scopedClasses);
            setOrderedActivities(activityData);

            if (scopedClasses.length > 0 && (!scopedClasses.some(c => c.name === activeClass) || isArchivedClassName(activeClass, currentArchivedList))) {
                setActiveClass(pickDefaultClass(scopedClasses.map((c: { name: string }) => c.name)));
            }

            const grouped: Record<string, UserWithCoins[]> = {};
            const classNames = scopedClasses.map(c => c.name);
            const activityNames = activityData.map(a => a.name);

            [...classNames, ...activityNames, 'Unassigned'].forEach(name => { grouped[name] = []; });

            finalUsers.forEach(user => {
                const membership = user.classes && user.classes.length > 0 ? user.classes : [];
                if (membership.length === 0) {
                    grouped['Unassigned'].push(user);
                } else {
                    membership.forEach((className) => {
                        if (!grouped[className]) grouped[className] = [];
                        grouped[className].push(user);
                    });
                }
                user.ecas?.forEach(eca => {
                    const matched = activityData.find(a => a.name.toLowerCase() === eca.toLowerCase());
                    const normalizedEca = matched ? matched.name : eca;
                    if (!grouped[normalizedEca]) grouped[normalizedEca] = [];
                    grouped[normalizedEca].push(user);
                });
            });

            Object.keys(grouped).forEach(key => { 
                const list = grouped[key];
                if (Array.isArray(list)) {
                    list.sort((a, b) => (a.class_number || 999) - (b.class_number || 999)); 
                }
            });
            setGroupedUsers(grouped);
        } catch (err) {
            console.error('Error in fetchUsers:', err);
        } finally {
            setIsLoading(false);
            console.timeEnd('fetchUsers-total');
        }
    };

    useEffect(() => {
        if (isStaff && currentUser && managedClassesReady) {
            fetchUsers();
            fetchCycleData();
            fetchDailyHomework();
        }
    }, [isStaff, currentUser?.id, managedClassesReady, managedClassIds]);

    // Initial class selection for class_staff or if activeClass is archived / missing
    useEffect(() => {
        if (!isStaff || orderedClasses.length === 0) return;
        const names = orderedClasses.map((c) => c.name);
        const missing = !names.includes(activeClass);
        if (missing || isArchivedClassName(activeClass, archivedClasses)) {
            if (!isAdmin || isArchivedClassName(activeClass, archivedClasses) || missing) {
                setActiveClass(pickDefaultClass(names));
            }
        }
    }, [isStaff, isAdmin, orderedClasses, activeClass, archivedClasses]);

    // Real-time updates for counts and status
    useEffect(() => {
        const channel = supabase
            .channel('dashboard-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'user_room_data' }, () => {
                fetchUsers({ silent: true, forceRefresh: true });
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'student_records' }, () => {
                fetchUsers({ silent: true, forceRefresh: true });
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_homework' }, () => {
                fetchDailyHomework();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    const handleAwardCoins = async (userIds: string[], amount: number, reason?: string, kind?: 'reward' | 'consequence') => {
        // Confirmation for Absent
        if (reason && (reason.includes('缺席') || reason.toLowerCase().includes('absent'))) {
            const confirmed = window.confirm(`Confirm moving ${userIds.length} student(s) to Absent? This will move them to 'Done' in morning duties.`);
            if (!confirmed) return;
        }

        try {
            {
                // Optimistic UI updates for local admin
                setGroupedUsers(prev => {
                    const newGrouped = { ...prev };
                    userIds.forEach(id => {
                        Object.keys(newGrouped).forEach(cls => {
                            const userIdx = newGrouped[cls].findIndex(u => u.id === id);
                            if (userIdx !== -1) {
                                const user = newGrouped[cls][userIdx];
                                const isReward = kind !== 'consequence' && (reason?.includes('回答問題') || reason === REWARD_REASONS.ANSWER_QUESTION);

                                if (reason === REWARD_REASONS.TOILET_BREAK) {
                                    newGrouped[cls][userIdx] = {
                                        ...user,
                                        toilet_coins: (user.toilet_coins ?? 100) - 20
                                    };
                                } else {
                                    newGrouped[cls][userIdx] = {
                                        ...user,
                                        coins: (user.coins || 0) + (amount > 0 ? amount : 0),
                                        daily_reward_count: isReward ? (user.daily_reward_count || 0) + 1 : user.daily_reward_count,
                                        daily_real_earned: (user.daily_real_earned || 0) + (amount > 0 ? amount : 0) // Fixed: Only add positive amounts
                                    };
                                }
                            }
                        });
                    });
                    return newGrouped;
                });

                const batchId = crypto.randomUUID();
                for (const userId of userIds) {
                    if (reason === REWARD_REASONS.TOILET_BREAK) {
                        const result = await deductToiletGuestAware(userId);
                        if (!result.success) {
                            console.error(`Failed to deduct toilet coins from ${userId}:`, result.error);
                            alert(`Database error when deducting toilet coins from ${userId}: ${result.error.message}`);
                            throw result.error;
                        }
                        continue;
                    }

                    // Check for existing homework/handbook record before awarding
                    const canProceed = await ensureOneHomeworkRecordPerDay(userId, reason || REWARD_REASONS.CLASS_REWARD);
                    if (!canProceed) continue;

                    const result = await awardCoinsGuestAware({
                        userId,
                        amount,
                        reason: reason || REWARD_REASONS.CLASS_REWARD,
                        type: kind === 'consequence' ? 'consequence' : 'reward',
                        batchId: batchId
                    });
                    if (!result.success) {
                        console.error(`Failed to award coins to ${userId}:`, result.error);
                        alert(`Database error when rewarding ${userId}: ${result.error.message}`);
                        throw result.error;
                    }
                }
                playSuccessSound();
                fetchUsers({ silent: true, forceRefresh: true });
            }

            // Log specific record update is now handled above for all kinds
            setShowAwardModal(false);
            setSelectedForAward([]);
            if (userIds === selectedStudentIds) {
                setSelectedStudentIds([]);
            }
        } catch (err) {
            console.error('Error awarding/requesting coins:', err);
            alert('Failed to process request');
        }
    };



    const handleAwardBulk = async (awards: { userId: string, amount: number, reason?: string }[]) => {
        try {
            const batchId = crypto.randomUUID();
            for (const award of awards) {
                const result = await awardCoinsGuestAware({
                    userId: award.userId,
                    amount: award.amount,
                    reason: award.reason || REWARD_REASONS.DICTATION_BONUS,
                    type: award.amount < 0 ? 'consequence' : award.amount > 0 ? 'reward' : 'neutral',
                    batchId: batchId
                });
                if (!result.success) console.error(`Failed to award bonus to ${award.userId}:`, result.error);
            }
            playSuccessSound();
            await fetchUsers({ forceRefresh: true });
            setShowAwardModal(false);
            setSelectedForAward([]);
        } catch (err) {
            console.error('Error in bulk awarding:', err);
            alert('Failed to process bulk awards');
        }
    };

    /**
     * Helper to ensure only one homework/handbook record exists for a student today.
     * If records exist, asks user for confirmation before reverting them.
     */
    const ensureOneHomeworkRecordPerDay = async (studentId: string, reason: string): Promise<boolean> => {
        const isHomeworkReason =
            reason === REWARD_REASONS.COMPLETE_ALL_HOMEWORK ||
            reason === REWARD_REASONS.MISSING_HOMEWORK ||
            reason === REWARD_REASONS.HANDBOOK_ENTRY ||
            reason.startsWith('功課:');

        if (!isHomeworkReason) return true;

        // Today's start in HK time
        const todayStart = getHKTodayStartISO();
        const today = getHKTodayString();

        const { data: existingRecords, error: fetchError } = await supabase
            .from('student_records')
            .select('id, message')
            .eq('student_id', studentId)
            .gte('created_at', todayStart)
            .or(`message.like.完成班務（交齊功課）%,message.like.完成班務（欠功課）%,message.like.完成班務（寫手冊）%,message.like.功課:%`);

        if (fetchError) {
            console.error('Error checking existing homework records:', fetchError);
            return true;
        }

        // 交齊 / 欠: upsert_morning_duty_log is the only coin source. Confirm overwrite,
        // but never revert first (that desynced coins_awarded and silently under-awarded).
        if (isMorningDutyHomeworkReason(reason)) {
            const { data: dutyLog } = await supabase
                .from('morning_duty_logs')
                .select('status, coins_awarded')
                .eq('student_id', studentId)
                .eq('log_date', today)
                .maybeSingle();

            const hasStatusRecords =
                existingRecords?.some(
                    (rec) =>
                        rec.message.includes('交齊功課') ||
                        rec.message.includes('欠功課') ||
                        rec.message.startsWith('功課:'),
                ) ?? false;

            if (
                shouldConfirmMorningDutyOverwrite({
                    hasStatusRecords,
                    dutyStatus: dutyLog?.status,
                    coinsAwarded: dutyLog?.coins_awarded,
                })
            ) {
                const confirmChange = window.confirm(
                    'You already have an existing homework status for today. Do you want to overwrite it?',
                );
                if (!confirmChange) return false;
            }

            if (shouldRevertBeforeMorningDutyUpsert()) {
                // Intentionally unreachable — kept as a hard guard for future edits.
                return false;
            }

            return true;
        }

        if (existingRecords && existingRecords.length > 0) {
            const isHandbook = reason === REWARD_REASONS.HANDBOOK_ENTRY;

            // Determine if any existing records conflict with the new one
            const conflictingRecords = existingRecords.filter(rec => {
                if (isHandbook) {
                    // Handbook conflicts with '交齊功課' or other handbook records
                    return rec.message.includes('交齊功課') || rec.message.includes('寫手冊');
                }
                return false;
            });

            if (conflictingRecords.length > 0) {
                const confirmChange = window.confirm("You already have an existing record for today. Do you want to overwrite it?");
                if (!confirmChange) return false;
            }

            // Call refined RPC to selectively revert records based on the new reason
            const { error: revertError } = await (supabase as any).rpc('revert_homework_record', {
                p_student_id: studentId,
                p_new_reason: reason
            });

            if (revertError) {
                console.error('Error reverting homework records:', revertError);
                alert(`Failed to reset previous records: ${revertError.message}`);
                return false;
            }
        }

        return true;
    };

    const openHomeworkMakeupForStudent = (payload: {
        studentId: string;
        studentName: string;
        className: string;
        items: OutstandingHomeworkItem[];
    }) => {
        if (!payload.items.length) return;
        setHomeworkMakeupTarget({
            id: payload.studentId,
            name: payload.studentName,
            className: payload.className,
        });
        setHomeworkMakeupItems(payload.items);
        setHomeworkMakeupOpen(true);
    };

    const refreshUsersSilent = () => {
        void fetchUsers({ silent: true, forceRefresh: true });
    };

    const handleHomeworkRecord = async (studentId: string, reason: string, customCoins?: number, items?: Record<string, string[]>) => {
        try {
            const canProceed = await ensureOneHomeworkRecordPerDay(studentId, reason);
            if (!canProceed) return;

            let amount = 0;
            if (reason === REWARD_REASONS.COMPLETE_ALL_HOMEWORK) amount = 20;
            else if (reason === REWARD_REASONS.HANDBOOK_ENTRY) amount = 10;
            else if (reason === REWARD_REASONS.MISSING_HOMEWORK) amount = 10;
            else if (reason.startsWith('功課:')) amount = 10; // Missing specific items

            // Optimistic UI updates for Homework
            setGroupedUsers(prev => {
                const today = getHKTodayString();
                const newGrouped = { ...prev };
                Object.keys(newGrouped).forEach(cls => {
                    const userIdx = newGrouped[cls].findIndex(u => u.id === studentId);
                    if (userIdx !== -1) {
                        const user = newGrouped[cls][userIdx];
                        const isPrimaryHomework = reason === REWARD_REASONS.COMPLETE_ALL_HOMEWORK || reason.startsWith('功課:');

                        let newStatus = user.morning_status;
                        if (reason === REWARD_REASONS.COMPLETE_ALL_HOMEWORK || reason === REWARD_REASONS.HANDBOOK_ENTRY) {
                            newStatus = 'completed';
                        } else if (reason === REWARD_REASONS.MISSING_HOMEWORK || reason.startsWith('功課:')) {
                            newStatus = 'review';
                        }

                        // Create new array for this class to ensure reactivity
                        const newClassList = [...newGrouped[cls]];
                        newClassList[userIdx] = {
                            ...user,
                            coins: (user.coins || 0) + (amount > 0 ? amount : 0),
                            daily_reward_count: isPrimaryHomework ? (user.daily_reward_count || 0) + 1 : user.daily_reward_count,
                            daily_real_earned: (user.daily_real_earned || 0) + (amount > 0 ? amount : 0),
                            morning_status: newStatus as any,
                            last_morning_update: today
                        };
                        newGrouped[cls] = newClassList;
                    }
                });
                return newGrouped;
            });

            const today = getHKTodayString();
            let isMorningDutyAction = false;
            let mdStatus: 'submitted' | 'missing' | null = null;
            
            if (reason === REWARD_REASONS.COMPLETE_ALL_HOMEWORK) {
                isMorningDutyAction = true;
                mdStatus = 'submitted';
            } else if (reason === REWARD_REASONS.MISSING_HOMEWORK || reason.startsWith('功課:')) {
                isMorningDutyAction = true;
                mdStatus = 'missing';
            }

            if (isMorningDutyAction && mdStatus) {
                // Use upsert_morning_duty_log which internally handles coins based on the current state
                const { error } = await supabase.rpc('upsert_morning_duty_log', {
                    p_log_date: today,
                    p_student_id: studentId,
                    p_status: mdStatus,
                    p_set_by: 'teacher',
                    p_missing_items: items || null,
                    p_event_type: 'status_change'
                });
                if (error) throw error;

                // Fail loudly if duty log claims coins but no matching award record exists.
                const expectedCoins = mdStatus === 'submitted' ? 20 : 10;
                const { data: verifyLog } = await supabase
                    .from('morning_duty_logs')
                    .select('coins_awarded, status')
                    .eq('student_id', studentId)
                    .eq('log_date', today)
                    .maybeSingle();
                const { count: awardRecordCount } = await supabase
                    .from('student_records')
                    .select('id', { count: 'exact', head: true })
                    .eq('student_id', studentId)
                    .gte('created_at', getHKTodayStartISO())
                    .or(
                        'message.like.完成班務（交齊功課）%,message.like.完成班務（欠功課）%,message.like.完成班務（寫手冊）%,message.like.功課:%',
                    );
                if (
                    (verifyLog?.coins_awarded ?? 0) > 0 &&
                    (awardRecordCount ?? 0) === 0
                ) {
                    throw new Error(
                        `Homework status saved but coin award is missing (expected about ${expectedCoins}). Please try again.`,
                    );
                }

                const student = Object.values(groupedUsers).flat().find((user) => user.id === studentId);
                const studentClass = student?.class || activeClass || '';
                try {
                    if (mdStatus === 'submitted') {
                        await markListedHomeworkHandedIn({ className: studentClass, date: today, studentId });
                    } else if (mdStatus === 'missing' && items && Object.keys(items).length > 0) {
                        // 欠 selected items only; other listed homework = handed in.
                        await syncPartialMissingHomeworkTicks({
                          className: studentClass,
                          date: today,
                          studentId,
                          items,
                        });
                    }
                } catch (markErr: unknown) {
                    console.error('Failed to sync listed homework handed-in ticks', markErr);
                    const message = markErr instanceof Error ? markErr.message : 'Unknown error';
                    alert(`The homework status was saved, but the Missing Homework ticks could not be updated: ${message}`);
                }
                const loaded = await loadOutstandingHomeworkForStudent({
                    studentId,
                    className: studentClass,
                    todayIso: today,
                });
                if (loaded.status === 'ok' && loaded.items.length > 0) {
                    setSelectedHomeworkStudentId(null);
                    openHomeworkMakeupForStudent({
                        studentId,
                        studentName: student?.display_name || 'Student',
                        className: studentClass,
                        items: loaded.items,
                    });
                } else if (loaded.status === 'ok') {
                    alert('No prior outstanding homework to make up.');
                } else if (loaded.status === 'query_failed') {
                    if (isGuest) {
                        alert(
                            'Homework makeup check-in is not available on the guest class dashboard. The morning status was saved.',
                        );
                    } else {
                        const retry = window.confirm(
                            `Could not load outstanding homework: ${loaded.message}\n\nClick OK to retry, or Cancel to skip makeup check-in.`,
                        );
                        if (retry) {
                            const retried = await loadOutstandingHomeworkForStudent({
                                studentId,
                                className: studentClass,
                                todayIso: today,
                            });
                            if (retried.status === 'ok' && retried.items.length > 0) {
                                setSelectedHomeworkStudentId(null);
                                openHomeworkMakeupForStudent({
                                    studentId,
                                    studentName: student?.display_name || 'Student',
                                    className: studentClass,
                                    items: retried.items,
                                });
                            }
                        }
                    }
                }
            } else if (reason === REWARD_REASONS.HANDBOOK_ENTRY) {
                // Standard coin award
                const result = await awardCoinsGuestAware({
                    userId: studentId,
                    amount: amount,
                    reason: reason,
                    type: amount >= 0 ? 'reward' : 'consequence',
                    batchId: crypto.randomUUID()
                });
                if (!result.success) throw result.error;

                // Directly update morning_duty_logs handbook status to keep the console in sync
                await supabase.from('morning_duty_logs')
                    .update({ 
                        handbook_written: true, 
                        handbook_written_at: new Date().toISOString(),
                        coins_awarded: 20 // 10 from missing + 10 from handbook
                    })
                    .eq('student_id', studentId)
                    .eq('log_date', today);
            } else {
                // Standard coin award for anything else
                const result = await awardCoinsGuestAware({
                    userId: studentId,
                    amount: amount,
                    reason: reason,
                    type: amount >= 0 ? 'reward' : 'consequence',
                    batchId: crypto.randomUUID()
                });
                if (!result.success) throw result.error;
            }

            setMorningDutyRefreshCounter(c => c + 1);
            await fetchUsers({ silent: true, forceRefresh: true }); // Ensure synchronization
            playSuccessSound();
        } catch (err: any) {
            console.error('Error recording homework FULL:', err);
            const errorMsg = err?.message || err?.details || err?.hint || JSON.stringify(err);
            alert(`Failed to record homework: ${errorMsg}`);
        }
    };

    const handleQuickAward = async (
        userId: string,
        amount: number = 10,
        reason: string = REWARD_REASONS.ANSWER_QUESTION,
        kind?: 'reward' | 'consequence'
    ) => {
        try {
            const resolvedKind =
                kind ??
                (amount < 0 ? 'consequence' : amount > 0 ? 'reward' : 'consequence');
            const result = await awardCoinsGuestAware({
                userId,
                amount,
                reason,
                type: resolvedKind,
                batchId: crypto.randomUUID()
            });
            if (!result.success) throw result.error;
            playSuccessSound();
            await fetchUsers({ silent: true, forceRefresh: true });
        } catch (err: any) {
            console.error('Quick award failed:', err);
            alert(`Quick award failed: ${err.message || 'Unknown error'}`);
        }
    };

    const handleToiletBreakClick = async (student: UserWithCoins) => {
        const isAllowedTime = isWithinToiletAllowanceTime();



        if (!isAllowedTime) {
            // Free time logic - Do not deduct coins, just log a neutral record
            try {
                if (isGuest && guest.token) {
                    await runClassDashAction(guest.token, 'insert_record', {
                        studentId: student.id,
                        message: 'Toilet/Break (Recess/After School)',
                        type: 'neutral',
                        record_type: 'log',
                    });
                } else {
                    const { error } = await supabase.rpc('insert_audited_student_record', {
                        p_student_id: student.id,
                        p_message: 'Toilet/Break (Recess/After School)',
                        p_type: 'neutral',
                        p_class_id: activeClass === 'all' ? (getUserClasses(student)[0] || 'Unknown') : activeClass,
                        p_reason: 'Free time Break'
                    });
                    if (error) throw error;
                }
                playSuccessSound();
                return;
            } catch (err: any) {
                console.error('Failed to log free time break:', err);
                alert(`Failed to log record: ${err.message || 'Unknown error'}`);
                return;
            }
        }

        const currentToiletCoins = student.toilet_coins ?? 100;
        if (currentToiletCoins < 20) {
            alert('Going out in lesson time is not allowed for the rest of the week. Please make good use of recess time.');
            return;
        }

        try {
            // Optimistic UI Update
            setGroupedUsers(prev => {
                const newGrouped = { ...prev };
                Object.keys(newGrouped).forEach(cls => {
                    const idx = newGrouped[cls].findIndex(u => u.id === student.id);
                    if (idx !== -1) {
                        newGrouped[cls][idx] = {
                            ...student,
                            toilet_coins: currentToiletCoins - 20
                        };
                    }
                });
                return newGrouped;
            });

            const result = await deductToiletGuestAware(student.id);
            if (!result.success) {
                // Revert on failure
                await fetchUsers({ silent: true, forceRefresh: true });
                throw result.error;
            }
            // Success sound could be different or just use playSuccessSound
            playSuccessSound();

            // Confirm the update via fetch
            await fetchUsers({ silent: true, forceRefresh: true });
        } catch (err: any) {
            console.error('Failed to deduct toilet coins:', err);
            alert(`Failed to deduct Toilet/Break limit: ${err.message || 'Unknown error'}`);
        }
    };

    const handleReorder = async (newOrder: UserWithCoins[]) => {
        try {
            const updates = newOrder.map((student, index) => ({
                userId: student.id,
                id: student.id,
                classNumber: index + 1,
            }));

            // 1. Direct DB update safety net (instant, reliable) — class_number only (multi-class membership unchanged)
            const dbPromises = updates.map(u =>
                (supabase as any).from('users').update({
                    class_number: u.classNumber,
                }).eq('id', u.userId)
            );
            await Promise.all(dbPromises);

            // 2. Also invoke Edge Function for server-side / auth metadata sync
            const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
            try {
                await supabase.functions.invoke('user-management/bulk-update-class-numbers', {
                    headers: {
                        'Authorization': `Bearer ${session?.access_token || anonKey}`,
                        'apikey': anonKey
                    },
                    body: {
                        adminUserId: currentUser?.id,
                        updates: updates,
                        syncAuthMetadata: false
                    }
                });
            } catch (edgeFnErr) {
                console.warn('Edge function bulk-update-class-numbers note:', edgeFnErr);
            }

            // Invalidate global cache so fresh data is fetched
            globalAuthUserCache = null;

            await fetchUsers();
        } catch (err: any) {
            console.error('Failed to reorder students:', err);
            alert(`Failed to save order: ${err?.message || 'Unknown error'}`);
            throw err;
        }
    };




    const handleStudentClick = (student: UserWithCoins) => {
        setSelectedStudentId(student.id);
    };

    const selectedStudent = useMemo(() => {
        if (!selectedStudentId) return null;
        return Object.values(groupedUsers).flat().find(u => u.id === selectedStudentId) || null;
    }, [selectedStudentId, groupedUsers]);

    const selectedHomeworkStudent = useMemo(() => {
        if (!selectedHomeworkStudentId) return null;
        return Object.values(groupedUsers).flat().find(u => u.id === selectedHomeworkStudentId) || null;
    }, [selectedHomeworkStudentId, groupedUsers]);

    const handleCloseProfile = () => {
        setSelectedStudentId(null);
    };

    const sortedClassNames = useMemo(() => {
        const isClassesView = viewMode === 'classes';
        const currentOrderedItems = isClassesView ? orderedClasses : orderedActivities;
        const otherPredefinedNames = (isClassesView ? orderedActivities : orderedClasses).map(i => i.name.toLowerCase());
        const allKeys = Object.keys(groupedUsers);

        if (isStaff) {
            // Priority 1: Current ordered items (from state, allows DND to work)
            const baseOrder = currentOrderedItems
                .map(item => item.name)
                .filter(name => !isArchivedClassName(name, archivedClasses));

            // Priority 2: Extra keys found in groupedUsers but not in any predefined state
            const extras = allKeys.filter(k => {
                const kLower = k.toLowerCase();
                const isInBase = baseOrder.some(b => b.toLowerCase() === kLower);
                const isInOther = otherPredefinedNames.includes(kLower);
                const isArchived = isArchivedClassName(k, archivedClasses);
                return !isInBase && !isInOther && !isArchived && k !== 'Unassigned';
            });

            // Combine based on view mode
            if (isClassesView) {
                return [...baseOrder, ...extras, 'Unassigned'].filter(name => groupedUsers[name] !== undefined);
            } else {
                return baseOrder.filter(name => (groupedUsers[name] !== undefined && (groupedUsers[name]?.length || 0) > 0));
            }
        }

        return [];
    }, [groupedUsers, orderedClasses, orderedActivities, isStaff, viewMode, activeClass, archivedClasses]);

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        if (viewMode === 'classes') {
            setOrderedClasses((items) => {
                const oldIndex = items.findIndex(item => item.id === active.id);
                const newIndex = items.findIndex(item => item.id === over.id);
                if (oldIndex === -1 || newIndex === -1) return items;
                return arrayMove(items, oldIndex, newIndex);
            });
        } else {
            setOrderedActivities((items) => {
                const oldIndex = items.findIndex(item => item.id === active.id);
                const newIndex = items.findIndex(item => item.id === over.id);
                if (oldIndex === -1 || newIndex === -1) return items;
                return arrayMove(items, oldIndex, newIndex);
            });
        }
    };

    const handleSaveOrder = async () => {
        setIsLoading(true);
        try {
            const items = viewMode === 'classes' ? orderedClasses : orderedActivities;
            const table = viewMode === 'classes' ? 'classes' : 'activities';

            const updates = items.map((item, index) =>
                (supabase as any).from(table).update({ order_index: index }).eq('id', item.id)
            );

            const results = await Promise.all(updates);
            const errors = results.filter(r => r.error).map(r => r.error);

            if (errors.length > 0) throw errors[0];

            setIsEditMode(false);
            await fetchUsers(); // Re-fetch to confirm order
        } catch (err) {
            console.error('Failed to save order:', err);
            alert('Failed to save preferred order');
        } finally {
            setIsLoading(false);
        }
    };

    if (!isStaff && !isGuest) {
        return <div className="p-8 text-center text-red-500">Access Denied</div>;
    }

    if (!isGuest && isStaff && !isAdmin && managedClassesReady && (managedClassIds?.length || 0) === 0) {
        return (
            <div className="min-h-screen bg-slate-50 p-8 flex items-center justify-center">
                <div className="max-w-md text-center bg-white rounded-3xl border border-slate-200 shadow-sm p-10">
                    <Users size={48} className="mx-auto text-slate-300 mb-4" />
                    <h3 className="text-lg font-bold text-slate-800 mb-2">No managed classes assigned</h3>
                    <p className="text-slate-500 text-sm">
                        Ask an admin to set Managed Classes for your Class Assistant account, then sign in again.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div 
            className={`min-h-screen bg-slate-50 p-2 md:p-12 pt-4 md:pt-8 pb-12 transition-all duration-300 ${showNameSidebar ? 'pr-0 md:pr-52 sidebar-active' : ''}`}
            style={{ 
                fontFamily: theme.fontFamily + ', sans-serif',
                fontSize: `${theme.fontSize}px`
            }}
            data-ui="PAGE-CLASS-DASHBOARD"
        >
            <div className="max-w-7xl mx-auto space-y-6">
                {isGuest && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 font-medium">
                        Class Dashboard · {guest.targetClass} · Guest access
                        {guest.validUntil ? ` · open until ${new Date(guest.validUntil).toLocaleTimeString('en-GB', { timeZone: 'Asia/Hong_Kong', hour: '2-digit', minute: '2-digit' })} HKT` : ''}
                    </div>
                )}
                {!isGuest && (
                    <BroadcastQuickBar
                        selectedCount={selectedStudentIds.length}
                        className={activeClass}
                        onClearSelection={() => setSelectedStudentIds([])}
                        onOpenManage={() => setShowNotificationTemplateModal(true)}
                        onOpenLiveBoard={() => setShowBroadcastBoard(true)}
                        onOpenBroadcast={() => setShowSendNotificationModal(true)}
                        onRefresh={fetchUsers}
                    />
                )}

                {/* Modern Cycle & Date Header */}
                <div className="relative overflow-hidden bg-white/40 backdrop-blur-xl border border-white/60 p-6 md:p-8 rounded-[2.5rem] shadow-2xl shadow-blue-500/5 animate-in fade-in slide-in-from-top-4 duration-1000">
                    {/* Decorative Background Elements */}
                    <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-blue-400/10 blur-[80px] rounded-full" />
                    <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 bg-indigo-400/10 blur-[80px] rounded-full" />

                    <div className="relative flex flex-col md:flex-row items-center justify-between gap-6">
                        <div className="flex flex-col items-center md:items-start text-center md:text-left gap-1">
                            <div 
                                className="flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-600 rounded-full border border-blue-100/50 mb-2"
                                data-theme-key="headerFontSize"
                            >
                                <Sparkles size={14} className="animate-pulse" />
                                <span className="text-[10px] font-black uppercase tracking-[0.2em]">School Session</span>
                            </div>
                            <h2 
                                className="font-black text-slate-900 tracking-tight"
                                style={{ fontSize: `${theme.headerFontSize || theme.fontSize}px` }}
                                data-theme-key="headerFontSize"
                            >
                                {isCycleLoading ? (
                                    <span className="inline-block w-48 h-10 bg-slate-100 animate-pulse rounded-lg" />
                                ) : (
                                    <span>{cycleData?.date || '-'}</span>
                                )}
                            </h2>
                        </div>

                        <div className="flex items-center gap-4 md:gap-8">
                            <div className="flex flex-col items-center">
                                <span 
                                    className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1"
                                    data-theme-key="headerFontSize"
                                >
                                    Current Cycle
                                </span>
                                <div 
                                    className={`font-black tracking-tighter tabular-nums drop-shadow-sm transition-colors ${isTodayHoliday ? 'text-orange-500' : 'text-blue-600'}`}
                                    style={{ fontSize: `${(theme.headerFontSize || theme.fontSize) * 1.2}px` }}
                                    data-theme-key="headerFontSize"
                                >
                                    {isCycleLoading ? '...' : (isTodayHoliday ? 'Holiday' : (cycleData?.cycle || '-'))}
                                </div>
                            </div>

                            <div className="w-px h-12 bg-slate-200" />

                            <div className="flex flex-col items-center px-6 py-3 bg-slate-900 rounded-3xl shadow-xl shadow-slate-200 border border-slate-800 transition-transform active:scale-95 group overflow-hidden relative">
                                <div className="absolute inset-0 bg-gradient-to-br from-blue-600/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                                <span 
                                    className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-1 relative z-10"
                                    data-theme-key="headerFontSize"
                                >
                                    Today Is
                                </span>
                                <div 
                                    className={`font-black tracking-tighter relative z-10 flex items-center gap-2 transition-colors ${isTodayHoliday ? 'text-orange-400' : 'text-white'}`}
                                    style={{ fontSize: `${(theme.headerFontSize || theme.fontSize) * 1.2}px` }}
                                    data-theme-key="headerFontSize"
                                >
                                    {isCycleLoading ? '...' : (isTodayHoliday ? 'Holiday' : (cycleData?.day || '-'))}
                                </div>
                            </div>

                            <div className="flex flex-col items-center px-6 py-3 bg-slate-900 rounded-3xl shadow-xl shadow-slate-200 border border-slate-800 transition-transform active:scale-95 group overflow-hidden relative">
                                <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                                <span 
                                    className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-1 relative z-10"
                                    data-theme-key="headerFontSize"
                                >
                                    Student on Duty
                                </span>
                                <div 
                                    className="font-black text-white tracking-tighter relative z-10 flex items-center gap-2"
                                    style={{ fontSize: `${(theme.headerFontSize || theme.fontSize) * 1.2}px` }}
                                    data-theme-key="headerFontSize"
                                >
                                    {isCycleLoading ? '...' : (cycleData?.studentOnDuty || '-')}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
                    <div>
                        <h1 
                            className="font-bold text-slate-900 flex items-center gap-3"
                            style={{ fontSize: `${theme.headerFontSize || 30}px` }}
                            data-theme-key="headerFontSize"
                        >
                            Class Dashboard
                        </h1>
                        <p className="text-xs md:text-base text-slate-500 mt-1">
                            Manage student rewards and feedback
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2 w-full md:w-auto md:justify-end">
                        {activeClass !== 'all' && (
                            <button
                                onClick={() => setSelectedHomeworkStudentId('admin-setup')}
                                className="flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 text-slate-700 rounded-xl font-semibold shadow-sm transition-all text-sm"
                            >
                                <BookOpen size={18} className="text-blue-500" />
                                Setup Homework
                            </button>
                        )}
                        {!isGuest && (
                            <button
                                onClick={() => navigate('/admin/progress-log')}
                                className="flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold shadow-sm transition-all text-sm"
                            >
                                <History size={18} className="text-slate-400" />
                                Progress Log
                            </button>
                        )}
                        {!isGuest && (
                            <button
                                onClick={() => setShowBroadcastBoard(true)}
                                className="flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold shadow-sm transition-all text-sm"
                            >
                                <Zap size={18} className="text-slate-400" />
                                Broadcast
                            </button>
                        )}
                        {!isGuest && (
                            <button
                                onClick={() => setShowNotificationTemplateModal(true)}
                                className="flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 bg-blue-600 border border-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-md transition-all text-sm"
                            >
                                <Settings2 size={18} className="text-blue-100" />
                                Manage Broadcast
                            </button>
                        )}
                        <button
                            onClick={() => setShowMorningDuties(!showMorningDuties)}
                            className={`flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 border rounded-xl font-semibold shadow-sm transition-all text-sm
                            ${showMorningDuties
                                ? 'bg-blue-100 text-blue-700 border-blue-200'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}
                        `}
                            title="Toggle Morning Duties Board inline"
                        >
                            <UserCheck size={18} className={showMorningDuties ? 'text-blue-600' : 'text-slate-400'} />
                            {showMorningDuties ? 'Hide Morning Duties' : 'Morning Duties Inline'}
                        </button>
                        {isPipSupported && (
                            <button
                                onClick={async () => {
                                    if (pipContent === 'morning-duties') {
                                        closePip();
                                    } else {
                                        const win = await requestPip({ width: window.screen.availWidth, height: 600 });
                                        if (win) setPipContent('morning-duties');
                                    }
                                }}
                                className={`flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 border rounded-xl font-semibold shadow-sm transition-all text-sm
                                ${pipContent === 'morning-duties'
                                    ? 'bg-blue-100 text-blue-700 border-blue-200'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}
                                `}
                                title="Pop Out Morning Duties to PiP"
                            >
                                <BookOpen size={18} className={pipContent === 'morning-duties' ? 'text-blue-600' : 'text-slate-400'} />
                                {pipContent === 'morning-duties' ? 'Close PiP Duties' : 'Pop Out Morning Duties'}
                            </button>
                        )}
                        <button
                            onClick={() => setShowTimetable(!showTimetable)}
                            className={`flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 border rounded-xl font-semibold shadow-sm transition-all text-sm
                            ${showTimetable
                                ? 'bg-indigo-100 text-indigo-700 border-indigo-200'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}
                        `}
                            title="Toggle Timetable"
                        >
                            <CalendarDays size={18} className={showTimetable ? 'text-indigo-600' : 'text-slate-400'} />
                            {showTimetable ? 'Hide Timetable' : 'Timetable'}
                        </button>
                        <button
                            onClick={() => {
                                if (pipContent === 'sidebar') {
                                    closePip();
                                } else {
                                    setShowNameSidebar(!showNameSidebar);
                                }
                            }}
                            className={`flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 border rounded-xl font-semibold shadow-sm transition-all text-sm
                            ${(showNameSidebar || isSidebarPoppedOut)
                                ? 'bg-blue-100 text-blue-700 border-blue-200'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}
                        `}
                            title="Quick award for answering questions"
                        >
                            <Activity size={18} className={(showNameSidebar || isSidebarPoppedOut) ? 'text-blue-600' : 'text-slate-400'} />
                            {isSidebarPoppedOut ? 'Close Desktop Bar' : (showNameSidebar ? 'Hide Name Bar' : 'Enable Name Bar')}
                        </button>
                        <button
                            onClick={handleToggleHoliday}
                            disabled={isSyncing}
                            className={`flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 border rounded-xl font-semibold shadow-sm transition-all text-sm
                            ${isTodayHoliday
                                ? 'bg-orange-100 text-orange-700 border-orange-200'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}
                            ${isSyncing ? 'opacity-50 cursor-not-allowed' : ''}
                        `}
                            title="Toggle Holiday Mode for today"
                        >
                            <Sun size={18} className={isTodayHoliday ? 'text-orange-600' : 'text-slate-400'} />
                            {isTodayHoliday ? 'Disable Holiday' : 'Holiday Mode'}
                        </button>
                        {activeClass !== 'all' && (
                            <button
                                onClick={() => setShowQuizBoard(!showQuizBoard)}
                                className={`flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 border rounded-xl font-semibold shadow-sm transition-all text-sm
                                ${showQuizBoard
                                    ? 'bg-purple-100 text-purple-700 border-purple-200'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}
                            `}
                            >
                                <LayoutGrid size={18} className={showQuizBoard ? 'text-purple-600' : 'text-slate-400'} />
                                {showQuizBoard ? 'Hide Quiz Board' : 'Quiz Board'}
                            </button>
                        )}
                        <button
                            onClick={() => {
                                setSelectedForAward([]);
                                setShowAwardModal(true);
                            }}
                            className="flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold shadow-sm transition-all text-sm"
                        >
                            <Settings2 size={18} className="text-slate-400" />
                            Manage Rewards
                        </button>
                        {isStaff && activeClass !== 'all' && (
                            <button
                                onClick={() => setSelectedHomeworkStudentId('admin-setup-tomorrow')}
                                className="flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 rounded-xl font-semibold shadow-sm transition-all text-sm"
                            >
                                <CalendarDays size={18} className="text-emerald-500" />
                                Set Tomorrow's Homework
                            </button>
                        )}
                        {isAdmin && (
                            <>
                                <button
                                    onClick={handleSyncUsers}
                                    disabled={isSyncing}
                                    className={`flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-xl font-semibold shadow-sm transition-all text-sm ${isSyncing ? 'opacity-50 cursor-not-allowed' : ''}`}
                                >
                                    <RotateCcw size={18} className={`text-indigo-400 ${isSyncing ? 'animate-spin' : ''}`} />
                                    {isSyncing ? 'Syncing...' : 'Sync Users'}
                                </button>

                                <button
                                    onClick={handleSyncBalances}
                                    disabled={isSyncingBalances}
                                    title="Rebuild coin balances from history"
                                    className={`flex-1 md:flex-none justify-center flex items-center gap-2 px-3 py-2.5 md:py-2 bg-yellow-50 border border-yellow-200 hover:bg-yellow-100 text-yellow-700 rounded-xl font-semibold shadow-sm transition-all text-sm ${isSyncingBalances ? 'opacity-50 cursor-not-allowed' : ''}`}
                                >
                                    <Sparkles size={18} className={`text-yellow-400 ${isSyncingBalances ? 'animate-spin' : ''}`} />
                                    {isSyncingBalances ? 'Syncing...' : 'Sync Coin Balances'}
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {showMorningDuties && (
                    <div className="space-y-4 bg-slate-50/50 p-4 rounded-[2rem] border border-slate-100 shadow-inner flex justify-between items-center">
                        <div className="px-2">
                            <span className="text-sm text-slate-500 font-bold">Morning Duties Board has been moved to the bottom of the screen.</span>
                        </div>
                        <button
                            onClick={() => {
                                document.getElementById('morning-duties-bottom')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-500 to-indigo-600 text-white rounded-xl font-bold shadow-md hover:shadow-lg hover:from-blue-600 hover:to-indigo-700 transition-all text-xs"
                        >
                            <UserCheck size={14} />
                            Scroll to Morning Duties
                        </button>
                    </div>
                )}

                {showTimetable && activeClass !== 'all' && (
                    <div className="mb-6">
                        <TimetableBoard className={activeClass} />
                    </div>
                )}

                {!isGuest && isStaff && activeClass !== 'all' && (
                    <ClassDashLinkPanel className={activeClass} />
                )}

                {!isGuest && (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div className="flex bg-slate-100 p-1 rounded-xl w-fit">
                        <button
                            onClick={() => {
                                setViewMode('classes');
                                setActiveClass('all');
                            }}
                            className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${viewMode === 'classes' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            Classes
                        </button>
                        <button
                            onClick={() => {
                                setViewMode('activities');
                                setActiveClass((orderedActivities[0]?.name) || 'all');
                            }}
                            className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${viewMode === 'activities' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            Activities
                        </button>
                    </div>

                    {isAdmin && (
                        <div className="flex gap-2">
                            {isEditMode ? (
                                <>
                                    <button
                                        onClick={handleSaveOrder}
                                        className="px-4 py-1.5 bg-green-600 text-white rounded-lg text-sm font-bold hover:bg-green-700 transition-all flex items-center gap-2"
                                    >
                                        <Save size={16} />
                                        Save Order
                                    </button>
                                    <button
                                        onClick={() => setIsEditMode(false)}
                                        className="px-4 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-sm font-bold hover:bg-slate-50 transition-all"
                                    >
                                        Cancel
                                    </button>
                                </>
                            ) : (
                                <button
                                    onClick={() => setIsEditMode(true)}
                                    className="px-4 py-1.5 bg-white border border-slate-200 text-blue-600 rounded-lg text-sm font-bold hover:bg-blue-50 transition-all flex items-center gap-2"
                                >
                                    <Layers size={16} />
                                    Edit Order
                                </button>
                            )}
                        </div>
                    )}
                </div>
                )}

                {!isGuest && (
                <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
                    {viewMode === 'classes' && (
                        <button
                            onClick={() => setActiveClass('all')}
                            className={`
                                flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-all
                                ${activeClass === 'all'
                                    ? 'bg-slate-900 text-white shadow-md scale-105'
                                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'}
                            `}
                        >
                            <LayoutGrid size={16} />
                            All Classes
                        </button>
                    )}

                    <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handleDragEnd}
                    >
                        <SortableContext
                            items={sortedClassNames.map(className =>
                                (viewMode === 'classes' ? orderedClasses : orderedActivities).find(i => i.name === className)?.id || className
                            )}
                            strategy={horizontalListSortingStrategy}
                        >
                            {sortedClassNames.map(className => {
                                const id = (viewMode === 'classes' ? orderedClasses : orderedActivities).find(i => i.name === className)?.id || className;
                                return (
                                    <SortableTab
                                        key={className}
                                        id={id}
                                        label={className}
                                        isActive={activeClass === className}
                                        onClick={() => setActiveClass(className)}
                                        isEditMode={isEditMode}
                                        count={groupedUsers[className]?.length}
                                    />
                                );
                            })}
                        </SortableContext>
                    </DndContext>
                </div>
                )}

                {isGuest && guest.targetClass && (
                    <div className="mb-6">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold bg-blue-600 text-white shadow-md">
                            <Users size={16} />
                            {guest.targetClass}
                            <span className="ml-1 text-xs px-1.5 py-0.5 rounded-full bg-white/20">
                                {groupedUsers[guest.targetClass]?.length || 0}
                            </span>
                        </div>
                    </div>
                )}

                <div className="space-y-4 md:space-y-8">
                    {isLoading ? (
                        <div className="p-8 text-center">Loading users...</div>
                    ) : Object.keys(groupedUsers).length === 0 || Object.values(groupedUsers).flat().length === 0 ? (
                        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-sm animate-in fade-in slide-in-from-bottom-4">
                            <Users size={48} className="mx-auto text-slate-300 mb-4" />
                            <h3 className="text-lg font-bold text-slate-800 mb-2">No Students Found</h3>
                            <p className="text-slate-500 mb-6 max-w-md mx-auto">
                                We couldn't find any student records in the database. You might need to synchronize users from the authentication system.
                            </p>
                            {isAdmin && (
                                <button
                                    onClick={handleSyncUsers}
                                    disabled={isSyncing}
                                    className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-2xl font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all active:scale-95"
                                >
                                    <RotateCcw size={18} className={isSyncing ? 'animate-spin' : ''} />
                                    {isSyncing ? 'Syncing Now...' : 'Sync Users Now'}
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {activeClass === 'all' ? (
                                sortedClassNames.map(className => (
                                    <div key={className} className="bg-white rounded-xl md:rounded-3xl shadow-sm border border-slate-200 p-4 md:p-8">
                                        <h2 
                                            className="font-bold text-slate-800 mb-3 px-2 border-l-4 border-blue-500 pl-3 flex justify-between items-center"
                                            style={{ fontSize: `${(theme.headerFontSize || 18) * 0.7}px` }}
                                            data-theme-key="headerFontSize"
                                        >
                                            <span>{className === 'Unassigned' ? 'No Class Assigned' : className}</span>
                                            <span className="text-sm font-normal text-slate-400">{groupedUsers[className]?.length} Students</span>
                                        </h2>
                                        <ClassDistributor
                                            users={groupedUsers[className]}
                                            avatarCatalog={avatarCatalog}
                                            isLoading={false}
                                            onAwardCoins={async (ids) => {
                                                setSelectedForAward(ids);
                                                setShowAwardModal(true);
                                            }}
                                            onStudentClick={handleStudentClick}
                                            onHomeworkClick={viewMode === 'classes' ? (student) => setSelectedHomeworkStudentId(student.id) : undefined}
                                            onToiletBreakClick={handleToiletBreakClick}
                                            onQuickAward={handleQuickAward}
                                            availableRewards={availableRewards}
                                            onReorder={handleReorder}
                                            selectedIds={selectedStudentIds}
                                            onSelectionChange={setSelectedStudentIds}
                                            consequenceCounts={consequenceCounts}
                                            className={className}
                                        />
                                    </div>
                                ))
                            ) : (
                                <div className="bg-white rounded-xl md:rounded-3xl shadow-sm border border-slate-200 p-4 md:p-8 animate-in fade-in slide-in-from-bottom-4">
                                    {showQuizBoard ? (
                                        <div className="h-[700px] w-full">
                                            <InteractiveQuizDashboard className={activeClass} />
                                        </div>
                                    ) : (
                                        <>
                                            <h2 
                                                className="font-bold text-slate-800 mb-3 px-2 border-l-4 border-blue-500 pl-3 flex justify-between items-center"
                                                style={{ fontSize: `${(theme.headerFontSize || 18) * 0.7}px` }}
                                                data-theme-key="headerFontSize"
                                            >
                                                <span>{activeClass === 'Unassigned' ? 'No Class Assigned' : activeClass}</span>
                                                <span className="text-sm font-normal text-slate-400">{groupedUsers[activeClass]?.length || 0} Students</span>
                                            </h2>
                                            {isAdmin && activeClass !== 'Unassigned' && (groupedUsers[activeClass]?.length || 0) === 0 && (
                                                <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 text-xs">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-bold text-amber-800">💡 提示：</span>
                                                        <span>此班別「{activeClass}」目前沒有任何學生。若您在新學年已不需要此班別，可直接將其從班別列表中刪除。</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            if (!window.confirm(`確定要刪除空白班別「${activeClass}」嗎？此操作會將它從班別列表中徹底移除。`)) return;
                                                            try {
                                                                await (supabase as any).from('classes').delete().eq('name', activeClass);
                                                                await fetchUsers({ forceRefresh: true });
                                                            } catch (err: any) {
                                                                alert(`刪除班別失敗: ${err.message}`);
                                                            }
                                                        }}
                                                        className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-sm transition-all whitespace-nowrap self-start sm:self-auto flex items-center gap-1.5"
                                                    >
                                                        <Trash2 size={14} />
                                                        刪除空白班別「{activeClass}」
                                                    </button>
                                                </div>
                                            )}
                                            <ClassDistributor
                                                users={groupedUsers[activeClass] || []}
                                                avatarCatalog={avatarCatalog}
                                                isLoading={false}
                                                onAwardCoins={async (ids) => {
                                                    setSelectedForAward(ids);
                                                    setShowAwardModal(true);
                                                }}
                                                onStudentClick={handleStudentClick}
                                                onHomeworkClick={viewMode === 'classes' ? (student) => setSelectedHomeworkStudentId(student.id) : undefined}
                                                onToiletBreakClick={handleToiletBreakClick}
                                                onQuickAward={handleQuickAward}
                                                availableRewards={availableRewards}
                                                onReorder={handleReorder}
                                                selectedIds={selectedStudentIds}
                                                onSelectionChange={setSelectedStudentIds}
                                                consequenceCounts={consequenceCounts}
                                                className={activeClass}
                                            />
                                        </>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </div>

                {showMorningDuties && pipContent !== 'morning-duties' && (
                    <div id="morning-duties-bottom" className="mt-8 space-y-4 bg-slate-50/50 p-4 md:p-8 rounded-[2rem] border border-slate-200 shadow-sm animate-in fade-in slide-in-from-bottom-4">
                        <div className="flex justify-between items-center px-2 mb-4">
                            <h2 className="text-xl font-bold text-slate-800">Morning Duties Console</h2>
                            <div className="flex gap-2">
                                {isStaff && isTestClass && !testState.isTestMode && (
                                    <button onClick={testState.startTestMode} className="px-4 py-1.5 bg-orange-100 text-orange-700 font-bold rounded-lg border border-orange-200 hover:bg-orange-200 text-sm">
                                        Start Test Mode
                                    </button>
                                )}
                                {isStaff && isTestClass && testState.isTestMode && (
                                    <div className="flex items-center gap-2 bg-orange-100 border border-orange-300 rounded-lg p-2 animate-in fade-in flex-wrap">
                                        <span className="text-orange-800 font-bold text-sm flex items-center gap-1">
                                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse inline-block"></span>
                                            TEST MODE
                                        </span>
                                        <span className="text-orange-700 text-sm font-mono font-semibold whitespace-nowrap">{testState.formattedSimTime}</span>
                                        {testState.lastTriggeredStage && (
                                            <span className="text-green-700 text-xs font-bold bg-green-100 border border-green-200 px-2 py-0.5 rounded-full">✓ {testState.lastTriggeredStage}</span>
                                        )}
                                        <button onClick={testState.jumpToNextTrigger} className="px-3 py-1 bg-white text-orange-700 border border-orange-300 rounded font-bold text-xs hover:bg-orange-50">Skip to Next Event</button>
                                        <button onClick={testState.exitTestMode} className="px-3 py-1 bg-red-100 text-red-700 rounded font-bold text-xs hover:bg-red-200 ml-auto">Exit Test</button>
                                    </div>
                                )}
                                {isPipSupported && (
                                    <button onClick={async () => {
                                        const win = await requestPip({ width: window.screen.availWidth, height: window.screen.availHeight });
                                        if (win) {
                                            setPipContent('morning-duties');
                                            if (audioRef.current) {
                                                audioRef.current.play().then(() => audioRef.current?.pause()).catch(e => console.log('pip audio unlock', e));
                                            }
                                        }
                                    }} className="px-4 py-2 bg-blue-100 text-blue-700 font-bold rounded-xl hover:bg-blue-200 flex items-center gap-2">
                                        Pop Out Morning Duties
                                    </button>
                                )}
                            </div>
                        </div>
                        <MorningDutiesBoard
                            activeClass={(activeClass === 'all' || isArchivedClassName(activeClass, archivedClasses)) ? (pickDefaultClass(orderedClasses.map((c) => c.name))) : activeClass}
                            users={(() => {
                                const targetClass = (activeClass === 'all' || isArchivedClassName(activeClass, archivedClasses)) ? (pickDefaultClass(orderedClasses.map((c) => c.name))) : activeClass;
                                const rawUsers = groupedUsers[targetClass] || [];
                                const uniqueUsersMap = new Map();
                                rawUsers.forEach(u => {
                                    if ((u.classes?.length ?? 0) > 0 && !uniqueUsersMap.has(u.id)) {
                                        uniqueUsersMap.set(u.id, u);
                                    }
                                });
                                return Array.from(uniqueUsersMap.values());
                            })()}
                            dailyHomeworkMap={homeworkNameMaps}
                            onSetupDailyHomework={handleSetupDailyHomework}
                            onStatusChange={refreshUsersSilent}
                            displayTimeOverride={testState.isTestMode ? testState.formattedSimTime : null}
                            stageTextOverride={currentStageText}
                            onConfirmStage={() => {
                                if (audioRef.current) {
                                    audioRef.current.pause();
                                    audioRef.current.currentTime = 0;
                                }
                            }}
                            refreshTrigger={morningDutyRefreshCounter}
                            guestToken={isGuest ? guest.token : undefined}
                            initialMorningLogs={isGuest ? guestMorningLogs : undefined}
                        />
                    </div>
                )}
            </div>

            <CoinAwardModal
                isOpen={showAwardModal}
                onClose={() => setShowAwardModal(false)}
                selectedCount={selectedForAward.length}
                selectedStudentIds={selectedForAward}
                onAward={(amount, reason, kind) => handleAwardCoins(selectedForAward, amount, reason, kind)}
                onAwardBulk={handleAwardBulk}
                students={Object.values(groupedUsers).flat()}
                activeClass={activeClass}
            />

            <StudentProfileModal
                isOpen={!!selectedStudent}
                onClose={handleCloseProfile}
                student={selectedStudent}
                avatarCatalog={avatarCatalog}
                onUpdateCoins={fetchUsers}
                onCustomizeAvatar={() => setIsAvatarModalOpen(true)}
            />


            <SendNotificationModal
                isOpen={showSendNotificationModal}
                onClose={() => {
                    setShowSendNotificationModal(false);
                    setActiveTemplate(null);
                }}
                studentIds={selectedStudentIds}
                allStudentIds={(groupedUsers[activeClass] || []).map(u => u.id)}
                className={activeClass}
                onSuccess={() => {
                    fetchUsers();
                    setSelectedStudentIds([]);
                }}
                initialTemplate={activeTemplate}
            />

            {showNameSidebar && !isSidebarPoppedOut && (
                <StudentNameSidebar
                    users={
                        activeClass === 'all'
                            ? Object.values(groupedUsers).flat().filter(u => (u.classes?.length ?? 0) > 0)
                            : (groupedUsers[activeClass] || [])
                    }
                    onQuickAward={handleQuickAward}
                    onClose={() => setShowNameSidebar(false)}
                    onPopOut={isPipSupported ? async () => {
                        const win = await requestPip({ width: 120, height: window.screen.availHeight });
                        if (win) {
                            setShowNameSidebar(false);
                            setPipContent('sidebar');
                        }
                    } : undefined}
                />
            )}

            {pipContent === 'sidebar' && (
                <PipWindow pipWindow={pipWindow}>
                    <StudentNameSidebar
                        users={
                            activeClass === 'all'
                                ? Object.values(groupedUsers).flat().filter(u => u.class && u.class !== 'Unassigned')
                                : (groupedUsers[activeClass] || []).filter(u => u.class && u.class !== 'Unassigned')
                        }
                        onQuickAward={handleQuickAward}
                        isPoppedOut={true}
                    />
                </PipWindow>
            )}

            {pipContent === 'morning-duties' && (
                <PipWindow pipWindow={pipWindow}>
                    <div className="w-full h-screen bg-slate-50 overflow-hidden">
                        <MorningDutiesBoard
                            activeClass={(activeClass === 'all' || isArchivedClassName(activeClass, archivedClasses)) ? (pickDefaultClass(orderedClasses.map((c) => c.name))) : activeClass}
                            users={(() => {
                                const targetClass = (activeClass === 'all' || isArchivedClassName(activeClass, archivedClasses)) ? (pickDefaultClass(orderedClasses.map((c) => c.name))) : activeClass;
                                const rawUsers = groupedUsers[targetClass] || [];
                                const uniqueUsersMap = new Map();
                                rawUsers.forEach(u => {
                                    if ((u.classes?.length ?? 0) > 0 && !uniqueUsersMap.has(u.id)) {
                                        uniqueUsersMap.set(u.id, u);
                                    }
                                });
                                return Array.from(uniqueUsersMap.values());
                            })()}
                            dailyHomeworkMap={homeworkNameMaps}
                            onSetupDailyHomework={handleSetupDailyHomework}
                            onStatusChange={refreshUsersSilent}
                            isPipView={true}
                            displayTimeOverride={testState.isTestMode ? testState.formattedSimTime : null}
                            stageTextOverride={currentStageText}
                            refreshTrigger={morningDutyRefreshCounter}
                            guestToken={isGuest ? guest.token : undefined}
                            initialMorningLogs={isGuest ? guestMorningLogs : undefined}
                        />
                    </div>
                </PipWindow>
            )}

            <AvatarCustomizationModal
                isOpen={isAvatarModalOpen}
                onClose={() => {
                    setIsAvatarModalOpen(false);
                    fetchUsers();
                }}
                userId={selectedStudent?.id || currentUser?.id}
            />
            <HomeworkModal
                isOpen={!!selectedHomeworkStudentId}
                onClose={() => setSelectedHomeworkStudentId(null)}
                studentName={
                    selectedHomeworkStudentId === 'admin-setup'
                        ? '今日功課設定'
                        : selectedHomeworkStudentId === 'admin-setup-tomorrow'
                        ? '明日功課設定'
                        : (selectedHomeworkStudent?.display_name || '')
                }
                onRecord={(reason, coins, items) =>
                    selectedHomeworkStudent &&
                    handleHomeworkRecord(selectedHomeworkStudent.id, reason, coins, items)
                }
                isHandbookDisabled={
                    selectedHomeworkStudentId === 'admin-setup' || selectedHomeworkStudentId === 'admin-setup-tomorrow'
                        ? true
                        : (selectedHomeworkStudent?.morning_status !== 'review')
                }
                assignmentDetails={
                    selectedHomeworkStudentId === 'admin-setup'
                        ? dailyHomeworkMap[activeClass]
                        : selectedHomeworkStudentId === 'admin-setup-tomorrow'
                        ? tomorrowHomeworkMap[activeClass]
                        : undefined
                }
                dailyHomeworkItems={
                    selectedHomeworkStudentId === 'admin-setup'
                        ? (toNameMap(dailyHomeworkMap[activeClass]))
                        : selectedHomeworkStudentId === 'admin-setup-tomorrow'
                        ? (toNameMap(tomorrowHomeworkMap[activeClass]))
                        : (() => {
                            const hwClass =
                                activeClass !== 'all'
                                    ? activeClass
                                    : getUserClasses(selectedHomeworkStudent)[0];
                            return hwClass && dailyHomeworkMap[hwClass]
                                ? toNameMap(dailyHomeworkMap[hwClass])
                                : undefined;
                        })()
                }
                isFirstStudent={
                    selectedHomeworkStudentId === 'admin-setup' || selectedHomeworkStudentId === 'admin-setup-tomorrow'
                        ? true
                        : (() => {
                            const hwClass =
                                activeClass !== 'all'
                                    ? activeClass
                                    : getUserClasses(selectedHomeworkStudent)[0];
                            return hwClass ? !dailyHomeworkMap[hwClass] : false;
                        })()
                }
                onSetupDailyHomework={async (items) => {
                    const targetClass = (selectedHomeworkStudentId === 'admin-setup' || selectedHomeworkStudentId === 'admin-setup-tomorrow')
                        ? activeClass
                        : (activeClass !== 'all' ? activeClass : getUserClasses(selectedHomeworkStudent)[0] || '');
                    if (!targetClass || targetClass === 'all') {
                        alert('無法為此班級設定今日功課 (Unable to setup homework for this class)');
                        return;
                    }
                    if (selectedHomeworkStudentId === 'admin-setup-tomorrow') {
                        await handleSetupTomorrowHomework(targetClass, items);
                    } else {
                        await handleSetupDailyHomework(targetClass, items);
                    }
                }}
            />

            {homeworkMakeupTarget && (
                <HomeworkMakeupModal
                    open={homeworkMakeupOpen}
                    studentId={homeworkMakeupTarget.id}
                    studentName={homeworkMakeupTarget.name}
                    className={homeworkMakeupTarget.className}
                    items={homeworkMakeupItems}
                    onClose={() => {
                        setHomeworkMakeupOpen(false);
                        setHomeworkMakeupTarget(null);
                        setHomeworkMakeupItems([]);
                    }}
                    onConfirmSuccess={async () => {
                        setHomeworkMakeupOpen(false);
                        setHomeworkMakeupTarget(null);
                        setHomeworkMakeupItems([]);
                        setMorningDutyRefreshCounter((c) => c + 1);
                        await fetchUsers({ silent: true, forceRefresh: true });
                    }}
                />
            )}

            {showBroadcastBoard && (
                <BroadcastBoard
                    className={activeClass}
                    onClose={() => setShowBroadcastBoard(false)}
                />
            )}

            <NotificationTemplateModal
                isOpen={showNotificationTemplateModal}
                onClose={() => setShowNotificationTemplateModal(false)}
            />
        </div>
    );
}
