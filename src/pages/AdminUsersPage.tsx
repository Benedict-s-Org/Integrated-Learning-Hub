import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Users,
  Pencil,
  Settings,
  QrCode,
  ScanLine,
  RotateCcw,
  LayoutGrid,
  List,
  CheckSquare,
  Square,
  Trash2,
  Search,
  Mic,
  Save,
  X,
  FileSpreadsheet,
  Hash,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Shield,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { coinService } from '@/services/coinService';
import { UserEditModal } from '@/components/admin/UserEditModal';
import { DefaultUserSettingsModal } from '@/components/admin/DefaultUserSettingsModal';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { ClassDistributor } from '@/components/admin/ClassDistributor';
import { CoinAwardModal } from '@/components/admin/CoinAwardModal';
import { StudentQRCodeModal } from '@/components/admin/StudentQRCodeModal';
import { BulkQRCodeExport } from '@/components/admin/BulkQRCodeExport';
import { BulkUserCreationModal } from '@/components/admin/BulkUserCreationModal';
import { BulkUserEditModal } from '@/components/admin/BulkUserEditModal';
import { HomeworkModal } from '@/components/admin/HomeworkModal';
import { markListedHomeworkHandedIn, syncPartialMissingHomeworkTicks } from '@/lib/homework/englishMissing';
import { HomeworkMakeupModal } from '@/components/admin/homework/HomeworkMakeupModal';
import { loadOutstandingHomeworkForStudent } from '@/lib/homework/loadOutstandingHomework';
import type { OutstandingHomeworkItem } from '@/lib/homework/outstandingHomework';
import { PREFERRED_DEFAULT_CLASS } from '@/constants/classDefaults';
import { getHKTodayString } from '@/utils/dateUtils';
import { useSuperAdmin } from '@/hooks/useSuperAdmin';
import { isArchivedClassName } from '@/utils/archiveClassExporter';
import {
  formatClassesLabel,
  getActiveUserClasses,
  getUserClasses,
  normalizeClasses,
  userBelongsToClass,
} from '@/lib/users/classMembership';

interface UserWithProfile {
  id: string;
  email: string;
  auth_email?: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
  role: 'admin' | 'class_staff' | 'user';
  is_admin: boolean;
  coins: number;
  virtual_coins?: number;
  daily_real_earned?: number;
  class_number: number | null;
  class_name?: string | null;
  classes?: string[];
  previous_archived_class?: string | null;
  archived_class_names?: string[];
  qr_token?: string;
  managed_by_id?: string | null;
  spelling_level?: number;
  reading_rearranging_level?: number;
  reading_proofreading_level?: number;
  memorization_level?: number;
  proofreading_level?: number;
  ecas?: string[];
}

interface AdminUsersPageProps {
  isEmbedded?: boolean;
  forcedAdminId?: string;
}

export function AdminUsersPage({ isEmbedded = false, forcedAdminId }: AdminUsersPageProps) {
  const { user: currentUser, session, isAdmin } = useAuth();
  const { isSuperAdmin } = useSuperAdmin();
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'list' | 'classroom'>('list');

  const [users, setUsers] = useState<UserWithProfile[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);

  // Create user form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'unspecified'>('unspecified');
  const [isCreating, setIsCreating] = useState(false);

  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [selectedHomeworkStudentId, setSelectedHomeworkStudentId] = useState<string | null>(null);
  const [homeworkMakeupOpen, setHomeworkMakeupOpen] = useState(false);
  const [homeworkMakeupItems, setHomeworkMakeupItems] = useState<OutstandingHomeworkItem[]>([]);
  const [homeworkMakeupTarget, setHomeworkMakeupTarget] = useState<{
    id: string;
    name: string;
    className: string;
  } | null>(null);
  const [showBulkCreate, setShowBulkCreate] = useState(false);
  const [showDefaultSettings, setShowDefaultSettings] = useState(false);
  const [showAwardModal, setShowAwardModal] = useState(false);
  const [selectedForAward, setSelectedForAward] = useState<string[]>([]);
  const [qrUser, setQrUser] = useState<{ id: string; name: string; qrToken: string } | null>(null);
  const [filterClass, setFilterClass] = useState<string>(PREFERRED_DEFAULT_CLASS);
  const [showAllStudents, setShowAllStudents] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Table Edit Mode State (Spreadsheet Inline Editing)
  const [isTableEditMode, setIsTableEditMode] = useState(false);
  const [editBuffer, setEditBuffer] = useState<Record<string, {
    display_name: string;
    class_name: string;
    class_number: string;
    spelling_level: number;
    reading_rearranging_level: number;
    reading_proofreading_level: number;
    memorization_level: number;
    proofreading_level: number;
    ecas: string[];
  }>>({});
  const [isSavingTableEdits, setIsSavingTableEdits] = useState(false);
  const [tableEditSuccessMessage, setTableEditSuccessMessage] = useState<string | null>(null);
  const [tableEditErrorMessage, setTableEditErrorMessage] = useState<string | null>(null);
  const [globalClassToApply, setGlobalClassToApply] = useState('');
  const [dbClasses, setDbClasses] = useState<string[]>([]);
  const [availableActivities, setAvailableActivities] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    // Sync showAllStudents if admin or super admin
    if ((isSuperAdmin || isAdmin) && !forcedAdminId) {
      setShowAllStudents(true);
    }
  }, [isSuperAdmin, isAdmin, forcedAdminId]);

  const fetchUsers = async () => {
    setIsLoadingUsers(true);
    try {
      console.log('Fetching users from public.users...');
      const { data: publicUsers, error: usersError } = await (supabase
        .from('users')
        .select('*') as any); // Use * to be safe against missing columns

      if (usersError) {
        console.error('Error fetching from users table:', usersError);
        throw usersError;
      }
      console.log(`Fetched ${publicUsers?.length || 0} base user records`);

      const { data: avatarConfigs, error: avatarError } = await supabase
        .from("user_avatar_config")
        .select("user_id, equipped_items");

      if (avatarError) {
        console.warn("fetchUsers: avatar_config fetch failed:", avatarError);
      }

      const avatarMap = new Map((avatarConfigs || []).map((a: any) => [a.user_id, a]));

      const { data: roomData, error: roomError } = await supabase
        .from('user_room_data')
        .select('user_id, coins, virtual_coins, daily_counts');

      if (roomError) console.warn('Error fetching room data:', roomError);

      const today = new Date().toISOString().split('T')[0];
      const roomDataMap = new Map((roomData || []).map(r => {
        const dailyCounts = r.daily_counts as any;
        return [r.user_id, {
          coins: r.coins,
          virtual_coins: r.virtual_coins,
          daily_real_earned: dailyCounts?.date === today ? (dailyCounts?.real_earned_amount || dailyCounts?.real_earned || 0) : 0
        }];
      }));

      // Fetch real auth emails using a secure RPC function (SECURITY DEFINER reads auth.users)
      let authEmailMap: Record<string, string> = {};
      try {
        const { data: authEmailRows, error: rpcError } = await (supabase as any).rpc('get_auth_emails');
        if (rpcError) {
          console.warn('Failed to fetch auth emails via RPC:', rpcError.message);
        } else if (Array.isArray(authEmailRows)) {
          for (const row of authEmailRows) {
            if (row.user_id && row.auth_email) {
              authEmailMap[row.user_id] = row.auth_email;
            }
          }
        }
      } catch (err) {
        console.warn('Failed to fetch auth emails:', err);
      }

      // Fetch classes for dropdown and autocomplete
      try {
        const { data: classRows } = await (supabase.from('classes').select('name, is_archived') as any);
        if (classRows) {
          setDbClasses(classRows.map((c: any) => c.name).filter(Boolean));
        }
      } catch (err) {
        console.warn('Failed to fetch classes in AdminUsersPage:', err);
      }

      // Fetch activities
      try {
        const { data: actRows } = await (supabase.from('activities').select('id, name').order('name') as any);
        if (actRows) {
          setAvailableActivities(actRows);
        }
      } catch (err) {
        console.warn('Failed to fetch activities in AdminUsersPage:', err);
      }

      const mergedUsers: UserWithProfile[] = (publicUsers || []).map((u: any) => {
        const avatar = avatarMap.get(u.id) as any;
        const roomData = roomDataMap.get(u.id) as any;

        // Safety: ensure current user (admin) has their role reflected correctly in state
        const role = u.id === currentUser?.id && isSuperAdmin ? 'admin' : (u.role || 'user');

        return {
          id: u.id,
          email: u.username || '',
          auth_email: authEmailMap[u.id] || '',
          display_name: u.display_name || 'Unnamed',
          avatar_url: avatar ? "CUSTOM" : null,
          created_at: u.created_at || new Date().toISOString(),
          role: role as 'admin' | 'class_staff' | 'user',
          is_admin: role === 'admin',
          coins: roomData?.coins || 0,
          virtual_coins: roomData?.virtual_coins || 0,
          daily_real_earned: roomData?.daily_real_earned || 0,
          class_number: (() => {
            const active = getActiveUserClasses(u, isArchivedClassName);
            if (active.length === 0 && getUserClasses(u).length > 0) return null;
            return u.class_number ?? u.seat_number ?? null;
          })(),
          classes: getActiveUserClasses(u, isArchivedClassName),
          class_name: formatClassesLabel({ classes: getActiveUserClasses(u, isArchivedClassName) }, ''),
          archived_class_names: getUserClasses(u).filter((c) => isArchivedClassName(c)),
          previous_archived_class: getUserClasses(u).find((c) => isArchivedClassName(c)) ?? null,
          qr_token: u.qr_token,
          managed_by_id: u.managed_by_id,
          spelling_level: u.spelling_level,
          reading_rearranging_level: u.reading_rearranging_level,
          reading_proofreading_level: u.reading_proofreading_level,
          memorization_level: u.memorization_level,
          proofreading_level: u.proofreading_level,
          ecas: u.ecas || []
        };
      });

      setUsers(mergedUsers);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUserIds(prev =>
      prev.includes(userId)
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    );
  };

  const selectAllUsers = (ids: string[]) => {
    if (selectedUserIds.length === ids.length) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(ids);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [currentUser?.id, forcedAdminId]);

  const visibleUsers = useMemo(() => {
    const activeAdminId = forcedAdminId || currentUser?.id;

    // In User Management, NEVER filter out students - all users remain visible and manageable
    const activeNonArchivedUsers = users;
    let baseUsers: UserWithProfile[] = [];
    if (showAllStudents || (isSuperAdmin && !forcedAdminId)) {
      baseUsers = activeNonArchivedUsers;
    } else if (activeAdminId) {
      baseUsers = activeNonArchivedUsers.filter(u => u.managed_by_id === activeAdminId || u.id === activeAdminId);
    } else {
      return [];
    }

    // 1. Filter by Class
    let classFiltered = baseUsers;
    if (filterClass === 'unassigned') {
      classFiltered = baseUsers.filter((u) => getUserClasses(u).length === 0);
    } else if (filterClass !== 'all') {
      classFiltered = baseUsers.filter(
        (u) =>
          userBelongsToClass(u, filterClass) ||
          u.archived_class_names?.includes(filterClass) ||
          u.previous_archived_class === filterClass,
      );
    }

    // 2. Filter by Search Query (matching name, username/email, auth_email, class, or class_number)
    const q = searchQuery.trim().toLowerCase();
    let searchedUsers = classFiltered;
    if (q !== '') {
      searchedUsers = classFiltered.filter(u => {
        const displayName = (u.display_name || '').toLowerCase();
        const usernameOrEmail = (u.email || '').toLowerCase();
        const authEmail = (u.auth_email || '').toLowerCase();
        const className = (u.classes?.join(', ') || u.class_name || '').toLowerCase();
        const classNumber = u.class_number != null ? u.class_number.toString() : '';

        return (
          displayName.includes(q) ||
          usernameOrEmail.includes(q) ||
          authEmail.includes(q) ||
          className.includes(q) ||
          classNumber === q
        );
      });
    }

    // 3. Sort by class first, then class number (copy array to avoid mutating state)
    return [...searchedUsers].sort((a, b) => {
      const classA = a.class_name || 'Unassigned';
      const classB = b.class_name || 'Unassigned';
      if (classA !== classB) {
        return classA.localeCompare(classB);
      }
      return (a.class_number || 999) - (b.class_number || 999);
    });
  }, [users, isSuperAdmin, currentUser?.id, forcedAdminId, showAllStudents, filterClass, searchQuery]);

  const hasMatchesInOtherClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || filterClass === 'all') return 0;
    const activeAdminId = forcedAdminId || currentUser?.id;
    const baseUsers = (showAllStudents || (isSuperAdmin && !forcedAdminId))
      ? users
      : (activeAdminId ? users.filter(u => u.managed_by_id === activeAdminId || u.id === activeAdminId) : []);

    return baseUsers.filter(u => {
      if (userBelongsToClass(u, filterClass)) return false;
      const displayName = (u.display_name || '').toLowerCase();
      const usernameOrEmail = (u.email || '').toLowerCase();
      const authEmail = (u.auth_email || '').toLowerCase();
      return displayName.includes(q) || usernameOrEmail.includes(q) || authEmail.includes(q);
    }).length;
  }, [searchQuery, filterClass, users, showAllStudents, isSuperAdmin, forcedAdminId, currentUser?.id]);

  // Computed active classes vs archived classes
  const { activeClasses, archivedClassesList } = useMemo(() => {
    const activeSet = new Set<string>();
    const archivedSet = new Set<string>();

    dbClasses.forEach(c => {
      if (isArchivedClassName(c)) {
        archivedSet.add(c);
      } else {
        activeSet.add(c);
      }
    });

    users.forEach(u => {
      for (const cn of getUserClasses(u)) {
        if (isArchivedClassName(cn)) archivedSet.add(cn);
        else activeSet.add(cn);
      }
      if (u.previous_archived_class) {
        archivedSet.add(u.previous_archived_class);
      }
    });

    return {
      activeClasses: Array.from(activeSet).sort(),
      archivedClassesList: Array.from(archivedSet).sort()
    };
  }, [dbClasses, users]);

  const allAvailableClasses = useMemo(() => {
    return [...activeClasses, ...archivedClassesList];
  }, [activeClasses, archivedClassesList]);

  // Computed all available activities from database + user ecas
  const allActivitiesList = useMemo(() => {
    const set = new Set<string>();
    availableActivities.forEach(a => { if (a.name) set.add(a.name); });
    users.forEach(u => {
      (u.ecas || []).forEach(e => { if (e) set.add(e); });
    });
    return Array.from(set).sort();
  }, [availableActivities, users]);

  // Enter Table Edit Mode
  const handleEnterTableEditMode = () => {
    const buffer: Record<string, {
      display_name: string;
      classes: string[];
      class_number: string;
      spelling_level: number;
      reading_rearranging_level: number;
      reading_proofreading_level: number;
      memorization_level: number;
      proofreading_level: number;
      ecas: string[];
    }> = {};
    visibleUsers.forEach(u => {
      buffer[u.id] = {
        display_name: u.display_name || '',
        class_name: (u.classes?.length ? u.classes : getUserClasses(u)).join(', '),
        class_number: u.class_number != null ? u.class_number.toString() : '',
        spelling_level: u.spelling_level || 1,
        reading_rearranging_level: u.reading_rearranging_level || 1,
        reading_proofreading_level: u.reading_proofreading_level || 1,
        memorization_level: u.memorization_level || 1,
        proofreading_level: u.proofreading_level || 1,
        ecas: Array.isArray(u.ecas) ? [...u.ecas] : [],
      };
    });
    setEditBuffer(buffer);
    setIsTableEditMode(true);
    setViewMode('list');
    setTableEditErrorMessage(null);
    setTableEditSuccessMessage(null);
  };

  // Buffer change
  const handleBufferChange = (userId: string, field: 'display_name' | 'class_name' | 'class_number', value: string) => {
    setEditBuffer(prev => {
      const current = prev[userId] || {
        display_name: '',
        class_name: '',
        class_number: '',
        spelling_level: 1,
        reading_rearranging_level: 1,
        reading_proofreading_level: 1,
        memorization_level: 1,
        proofreading_level: 1,
        ecas: []
      };
      return {
        ...prev,
        [userId]: {
          ...current,
          [field]: value
        }
      };
    });
  };

  // Buffer single-select level change (single select per aspect)
  const handleBufferLevelChange = (userId: string, field: 'spelling_level' | 'reading_rearranging_level' | 'reading_proofreading_level' | 'memorization_level' | 'proofreading_level', value: number) => {
    setEditBuffer(prev => {
      const current = prev[userId] || {
        display_name: '',
        class_name: '',
        class_number: '',
        spelling_level: 1,
        reading_rearranging_level: 1,
        reading_proofreading_level: 1,
        memorization_level: 1,
        proofreading_level: 1,
        ecas: []
      };
      return {
        ...prev,
        [userId]: {
          ...current,
          [field]: value
        }
      };
    });
  };

  // Buffer toggle extracurricular activity
  const handleBufferToggleEca = (userId: string, activityName: string) => {
    setEditBuffer(prev => {
      const current = prev[userId] || {
        display_name: '',
        class_name: '',
        class_number: '',
        spelling_level: 1,
        reading_rearranging_level: 1,
        reading_proofreading_level: 1,
        memorization_level: 1,
        proofreading_level: 1,
        ecas: []
      };
      const curEcas = current.ecas || [];
      const nextEcas = curEcas.includes(activityName)
        ? curEcas.filter(a => a !== activityName)
        : [...curEcas, activityName];
      return {
        ...prev,
        [userId]: {
          ...current,
          ecas: nextEcas
        }
      };
    });
  };

  // Changed users list
  const changedUsersList = useMemo(() => {
    if (!isTableEditMode) return [];
    return visibleUsers.filter(u => {
      const edit = editBuffer[u.id];
      if (!edit) return false;
      const originalDisplayName = (u.display_name || '').trim();
      const originalClass = normalizeClasses((u.classes?.length ? u.classes : getUserClasses(u)).join(',')).join(', ');
      const editClass = normalizeClasses(edit.class_name.split(/[,，]/)).join(', ');
      const originalNumber = u.class_number != null ? u.class_number.toString().trim() : '';
      const originalSpelling = u.spelling_level || 1;
      const originalUnscramble = u.reading_rearranging_level || 1;
      const originalReadProof = u.reading_proofreading_level || 1;
      const originalMemorize = u.memorization_level || 1;
      const originalProofread = u.proofreading_level || 1;
      const originalEcasStr = (u.ecas || []).slice().sort().join(',');
      const currentEcasStr = (edit.ecas || []).slice().sort().join(',');

      return (
        edit.display_name.trim() !== originalDisplayName ||
        editClass !== originalClass ||
        edit.class_number.trim() !== originalNumber ||
        edit.spelling_level !== originalSpelling ||
        edit.reading_rearranging_level !== originalUnscramble ||
        edit.reading_proofreading_level !== originalReadProof ||
        edit.memorization_level !== originalMemorize ||
        edit.proofreading_level !== originalProofread ||
        currentEcasStr !== originalEcasStr
      );
    });
  }, [isTableEditMode, visibleUsers, editBuffer]);

  const hasUnsavedChanges = changedUsersList.length > 0;

  // Exit Table Edit Mode
  const handleExitTableEditMode = (force = false) => {
    if (!force && hasUnsavedChanges) {
      if (!window.confirm('您有尚未儲存的修改，確定要放棄這些變更並離開全部編輯模式嗎？')) {
        return;
      }
    }
    setIsTableEditMode(false);
    setEditBuffer({});
    setTableEditErrorMessage(null);
    setTableEditSuccessMessage(null);
  };

  // Quick Action: Apply class to all currently visible students
  const handleApplyGlobalClass = () => {
    if (!globalClassToApply.trim()) return;
    const target = globalClassToApply.trim();
    setEditBuffer(prev => {
      const next = { ...prev };
      visibleUsers.forEach(u => {
        if (next[u.id]) {
          next[u.id] = { ...next[u.id], class_name: target };
        }
      });
      return next;
    });
    setGlobalClassToApply('');
  };

  // Quick Action: Auto sequence numbers (1, 2, 3...)
  const handleAutoSequenceNumbers = () => {
    setEditBuffer(prev => {
      const next = { ...prev };
      visibleUsers.forEach((u, index) => {
        if (next[u.id]) {
          next[u.id] = { ...next[u.id], class_number: (index + 1).toString() };
        }
      });
      return next;
    });
  };

  // Save batch table edits
  const handleSaveTableEdits = async () => {
    if (changedUsersList.length === 0) {
      setIsTableEditMode(false);
      return;
    }

    setIsSavingTableEdits(true);
    setTableEditErrorMessage(null);
    setTableEditSuccessMessage(null);

    try {
      const updates = changedUsersList.map(u => {
        const edit = editBuffer[u.id];
        const rawNum = edit.class_number.trim();
        const parsedNum = rawNum === '' ? null : parseInt(rawNum, 10);
        const parsedClasses = normalizeClasses(edit.class_name.split(/[,，]/));
        return {
          id: u.id,
          display_name: edit.display_name.trim(),
          classes: parsedClasses,
          classNumber: isNaN(parsedNum as any) ? null : parsedNum,
          spellingLevel: edit.spelling_level,
          readingRearrangingLevel: edit.reading_rearranging_level,
          readingProofreadingLevel: edit.reading_proofreading_level,
          memorizationLevel: edit.memorization_level,
          proofreadingLevel: edit.proofreading_level,
          ecas: edit.ecas,
        };
      });

      const chunkSize = 30;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const adminUserId = forcedAdminId || currentUser?.id;

      for (let i = 0; i < updates.length; i += chunkSize) {
        const chunk = updates.slice(i, i + chunkSize);
        const { data, error } = await supabase.functions.invoke('user-management/bulk-update-users', {
          headers: {
            'Authorization': `Bearer ${session?.access_token || anonKey}`,
            'apikey': anonKey
          },
          body: {
            adminUserId,
            updates: chunk
          }
        });

        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      }

      // Direct DB update safety net
      for (const update of updates) {
        await supabase
          .from('users')
          .update({
            display_name: update.display_name || null,
            classes: update.classes,
            class_number: update.classNumber,
            spelling_level: update.spellingLevel,
            reading_rearranging_level: update.readingRearrangingLevel,
            reading_proofreading_level: update.readingProofreadingLevel,
            memorization_level: update.memorizationLevel,
            proofreading_level: update.proofreadingLevel,
            ecas: update.ecas,
          })
          .eq('id', update.id);
      }

      setTableEditSuccessMessage(`成功更新 ${updates.length} 位學生的資料！`);
      await fetchUsers();
      setTimeout(() => {
        setIsTableEditMode(false);
        setEditBuffer({});
        setTableEditSuccessMessage(null);
      }, 1200);
    } catch (err: any) {
      console.error('Failed to save bulk user edits:', err);
      setTableEditErrorMessage(err.message || '儲存變更失敗，請重試');
    } finally {
      setIsSavingTableEdits(false);
    }
  };

  const editingUser = useMemo(() => {
    if (!editingUserId) return null;
    return users.find(u => u.id === editingUserId) || null;
  }, [editingUserId, users]);

  const selectedHomeworkStudent = useMemo(() => {
    if (!selectedHomeworkStudentId) return null;
    return users.find(u => u.id === selectedHomeworkStudentId) || null;
  }, [selectedHomeworkStudentId, users]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);

    try {
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const { error } = await supabase.functions.invoke('user-management/create-user', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: {
          email,
          username: email.split('@')[0],
          password,
          role: 'user',
          adminUserId: forcedAdminId || currentUser?.id,
          display_name: displayName,
          gender,
        }
      });

      if (error) throw error;

      alert(`用戶 ${displayName} 已成功建立！`);
      setEmail('');
      setPassword('');
      setDisplayName('');
      setGender('unspecified');
      fetchUsers();
    } catch (err: any) {
      alert(err.message || '建立用戶時發生錯誤');
    } finally {
      setIsCreating(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedUserIds.length === 0) return;

    const passcode = prompt(`Confirm with passcode 24411222 to delete ${selectedUserIds.length} users:`);
    if (passcode !== '24411222') {
      if (passcode !== null) alert('密碼錯誤');
      return;
    }

    setIsLoadingUsers(true);
    try {
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const { data, error } = await supabase.functions.invoke('user-management/bulk-delete-users', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: {
          adminUserId: forcedAdminId || currentUser?.id,
          userIdsToDelete: selectedUserIds,
        }
      });

      if (error) throw error;

      alert(`成功刪除 ${data.results?.length || 0} 個用戶`);
      setSelectedUserIds([]);
      await fetchUsers();
    } catch (err: any) {
      alert(err.message || '刪除用戶時發生錯誤');
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleHomeworkRecord = async (
    studentId: string,
    reason: string,
    _customCoins?: number,
    items?: Record<string, string[]>,
  ) => {
    try {
      const today = getHKTodayString();
      let mdStatus: 'submitted' | 'missing' | null = null;
      if (reason === '完成班務（交齊功課）') mdStatus = 'submitted';
      else if (reason === '完成班務（欠功課）' || reason.startsWith('功課:')) mdStatus = 'missing';

      // 交齊 / 欠 must go through upsert_morning_duty_log so Missing Homework sees status + coins stay consistent.
      if (mdStatus) {
        const { error } = await supabase.rpc('upsert_morning_duty_log', {
          p_log_date: today,
          p_student_id: studentId,
          p_status: mdStatus,
          p_set_by: 'teacher',
          p_missing_items: mdStatus === 'missing' ? (items || null) : null,
          p_event_type: 'status_change',
        });
        if (error) throw error;
        const student = users.find((user) => user.id === studentId);
        try {
          if (mdStatus === 'submitted') {
            await markListedHomeworkHandedIn({
              className: student?.class_name || '',
              date: today,
              studentId,
            });
          } else if (mdStatus === 'missing' && items && Object.keys(items).length > 0) {
            await syncPartialMissingHomeworkTicks({
              className: student?.class_name || '',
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

        const className = student?.class_name || '';
        const loaded = await loadOutstandingHomeworkForStudent({
          studentId,
          className,
          todayIso: today,
        });
        if (loaded.status === 'ok' && loaded.items.length > 0) {
          setHomeworkMakeupTarget({
            id: studentId,
            name: student?.display_name || 'Student',
            className,
          });
          setHomeworkMakeupItems(loaded.items);
          setHomeworkMakeupOpen(true);
        } else if (loaded.status === 'query_failed') {
          const retry = window.confirm(
            `Could not load outstanding homework: ${loaded.message}\n\nClick OK to retry, or Cancel to skip makeup check-in.`,
          );
          if (retry) {
            const retried = await loadOutstandingHomeworkForStudent({
              studentId,
              className,
              todayIso: today,
            });
            if (retried.status === 'ok' && retried.items.length > 0) {
              setHomeworkMakeupTarget({
                id: studentId,
                name: student?.display_name || 'Student',
                className,
              });
              setHomeworkMakeupItems(retried.items);
              setHomeworkMakeupOpen(true);
            }
          }
        }
      } else {
        let amount = 0;
        if (reason === '完成班務（寫手冊）') amount = 10;
        const result = await coinService.awardCoins({
          userId: studentId,
          amount,
          reason,
          type: amount > 0 ? 'reward' : 'consequence',
          adminId: forcedAdminId || currentUser?.id,
          batchId: crypto.randomUUID(),
        });
        if (!result.success) throw result.error;
      }
      fetchUsers();
    } catch (err) {
      console.error('Error recording homework:', err);
    }
  };

  const handleAwardCoins = async (
    ids: string[],
    amount: number,
    reason: string,
    kind?: 'reward' | 'consequence' | 'neutral'
  ) => {
    try {
      const batchId = crypto.randomUUID();
      const resolvedType =
        kind ??
        (amount < 0 ? 'consequence' : amount > 0 ? 'reward' : 'neutral');
      for (const userId of ids) {
        const result = await coinService.awardCoins({
          userId,
          amount,
          reason,
          type: resolvedType,
          adminId: forcedAdminId || currentUser?.id,
          batchId: batchId
        });
        if (!result.success) {
          console.error(`Failed to award coins to ${userId}:`, result.error);
          throw result.error;
        }
      }
      alert(`Successfully awarded ${amount} coins!`);
      fetchUsers();
    } catch (err) {
      console.error('Error awarding coins:', err);
      alert('Failed to award coins');
    }
  };

  const handleSyncAll = async () => {
    if (!confirm('Are you sure you want to sync all users from Auth? This will ensure all Authentication accounts have a corresponding profile in the database.')) return;
    
    setIsLoadingUsers(true);
    try {
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const { data, error } = await supabase.functions.invoke('user-management/sync-all-users', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: { adminUserId: forcedAdminId || currentUser?.id }
      });

      if (error) throw error;
      
      alert(`Sync completed! ${data.synced || 0} users processed. ${data.errors?.length || 0} errors.`);
      await fetchUsers();
    } catch (err: any) {
      alert(err.message || 'Sync failed');
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleResetAllCoins = async () => {
    if (!confirm('Are you sure you want to RESET ALL COINS for all students?')) return;
    try {
      const { error } = await (supabase.rpc as any)('reset_all_coins');
      if (error) throw error;
      alert('All coins have been reset to 0.');
      fetchUsers();
    } catch (err) {
      console.error('Failed to reset coins:', err);
    }
  };

  const content = (
    <>
      <div className={isEmbedded ? "" : "p-3 md:p-8"} data-ui="PAGE-ADMIN-USERS">
        <div className="max-w-6xl mx-auto">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-4">
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                data-ui="PANEL-FILTER"
                className="px-4 py-2 bg-white text-slate-700 border border-slate-200 rounded-xl font-medium shadow-sm outline-none cursor-pointer"
              >
                <option value="all">所有學生 (All Classes)</option>
                <option value="unassigned">未編班 / 待分配 (Unassigned)</option>
                {activeClasses.length > 0 && (
                  <optgroup label="現有在讀班別 (Active Classes)">
                    {activeClasses.map(className => (
                      <option key={className} value={className}>{className}</option>
                    ))}
                  </optgroup>
                )}
                {archivedClassesList.length > 0 && (
                  <optgroup label="已封存舊班別 (Archived Classes - 舊生管理/轉班)">
                    {archivedClassesList.map(className => (
                      <option key={className} value={className}>{className} (已封存)</option>
                    ))}
                  </optgroup>
                )}
              </select>

              <div className="relative" data-ui="FORM-SEARCH">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                <input
                  type="text"
                  placeholder="搜尋用戶 (名稱/電郵/學號)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  data-ui="FIELD-SEARCH"
                  className="pl-9 pr-8 py-2 bg-white text-slate-700 border border-slate-200 rounded-xl font-medium shadow-sm outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all w-64"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition-colors"
                    title="清除搜尋"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="bg-slate-100 p-1 rounded-lg flex gap-1">
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-2 rounded-md ${viewMode === 'list' ? 'bg-white shadow text-slate-800' : 'text-slate-500'}`}
                >
                  <List size={20} />
                </button>
                <button
                  onClick={() => setViewMode('classroom')}
                  className={`p-2 rounded-md ${viewMode === 'classroom' ? 'bg-white shadow text-slate-800' : 'text-slate-500'}`}
                >
                  <LayoutGrid size={20} />
                </button>
              </div>

              {!isSuperAdmin && !forcedAdminId && (
                <label className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-lg cursor-pointer hover:bg-slate-200 transition">
                  <input
                    type="checkbox"
                    checked={showAllStudents}
                    onChange={(e) => setShowAllStudents(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium text-slate-700">Show All Students</span>
                </label>
              )}

              {selectedUserIds.length > 0 && (
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowBulkEdit(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold shadow-sm hover:bg-indigo-700 transition-colors animate-in fade-in slide-in-from-left-2"
                  >
                    <Pencil size={18} />
                    批量編輯 ({selectedUserIds.length})
                  </button>
                  <button
                    onClick={handleBulkDelete}
                    className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-xl font-bold shadow-sm hover:bg-red-700 transition-colors animate-in fade-in slide-in-from-left-2"
                  >
                    <Trash2 size={18} />
                    批量刪除 ({selectedUserIds.length})
                  </button>
                </div>
              )}
              
              <button
                onClick={handleSyncAll}
                className="flex items-center gap-2 px-4 py-2 bg-white text-slate-600 border border-slate-200 rounded-xl font-bold shadow-sm hover:bg-slate-50 transition-colors"
                title="Sync users from Authentication"
              >
                <RotateCcw size={18} className="text-blue-500" />
                同步用戶
              </button>

              {!isTableEditMode ? (
                <button
                  type="button"
                  onClick={handleEnterTableEditMode}
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap"
                  title="進入表格編輯模式，一頁過批次修改學生姓名、班別與學號"
                >
                  <FileSpreadsheet size={18} />
                  <span>全部編輯 (Edit All)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleExitTableEditMode()}
                  disabled={isSavingTableEdits}
                  className="flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap"
                >
                  <X size={16} />
                  <span>退出編輯模式</span>
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => navigate('/admin/audio-repo')}
                className="flex items-center gap-2 px-4 py-2 bg-slate-700 text-white rounded-xl font-semibold shadow-md hover:bg-slate-800 transition-colors"
                title="Manage audio repo"
              >
                <Mic size={20} />
                Audio Repo
              </button>
              <button
                onClick={() => navigate('/admin/scanner')}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-xl font-semibold shadow-md"
              >
                <ScanLine size={20} />
                Scan QR
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            {!isTableEditMode && (
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                  <h2 className="text-xl font-bold mb-4 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <UserPlus className="text-blue-500" />
                      建立新用戶
                    </span>
                    <button
                      onClick={() => setShowBulkCreate(true)}
                      className="text-xs bg-slate-50 text-slate-500 px-2 py-1 rounded-lg hover:bg-slate-100 hover:text-blue-600 transition-colors font-bold border border-slate-200"
                      title="批量建立用戶"
                    >
                      批量建立
                    </button>
                  </h2>
                  <form onSubmit={handleCreateUser} className="space-y-4">
                    <input
                      type="email"
                      placeholder="電郵地址"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-4 py-2 rounded-xl border border-slate-200"
                      required
                    />
                    <input
                      type="password"
                      placeholder="密碼"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-4 py-2 rounded-xl border border-slate-200"
                      required
                    />
                    <input
                      type="text"
                      placeholder="顯示名稱"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-4 py-2 rounded-xl border border-slate-200"
                      required
                    />
                    <select
                      value={gender}
                      onChange={(e: any) => setGender(e.target.value)}
                      className="w-full px-4 py-2 rounded-xl border border-slate-200"
                    >
                      <option value="unspecified">性別 (不詳)</option>
                      <option value="male">男</option>
                      <option value="female">女</option>
                    </select>
                    <button
                      type="submit"
                      disabled={isCreating}
                      className="w-full bg-blue-600 text-white py-2 rounded-xl font-bold hover:bg-blue-700 transition disabled:opacity-50"
                    >
                      {isCreating ? '建立中...' : '建立用戶'}
                    </button>
                  </form>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <h3 className="font-bold text-slate-700">其他設定</h3>
                  <button
                    onClick={() => setShowDefaultSettings(true)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition"
                  >
                    <Settings size={20} />
                    新用戶預設功能
                  </button>
                  <button
                    onClick={handleResetAllCoins}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold transition"
                  >
                    <RotateCcw size={20} />
                    重置金幣
                  </button>
                </div>
                <BulkQRCodeExport students={visibleUsers} />
              </div>
            )}

            <div className={isTableEditMode ? "col-span-1 lg:col-span-4" : "lg:col-span-3"}>
              {viewMode === 'classroom' && !isTableEditMode ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm min-h-[600px]">
                  <ClassDistributor
                    users={visibleUsers}
                    selectedIds={selectedForAward}
                    onSelectionChange={setSelectedForAward}
                    isLoading={isLoadingUsers}
                    onAwardCoins={async (ids) => {
                      setSelectedForAward(ids);
                      setShowAwardModal(true);
                    }}
                    onStudentClick={(student) => setEditingUserId(student.id)}
                    onHomeworkClick={(student) => setSelectedHomeworkStudentId(student.id)}
                    onReorder={async (newOrder) => {
                      try {
                        const updates = newOrder.map((user, index) => ({
                          userId: user.id,
                          id: user.id,
                          classNumber: index + 1,
                        }));

                        // Direct DB update safety net — class_number only (multi-class membership unchanged)
                        await Promise.all(updates.map(u =>
                          (supabase as any).from('users').update({
                            class_number: u.classNumber,
                          }).eq('id', u.userId)
                        ));

                        const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
                        try {
                          await supabase.functions.invoke('user-management/bulk-update-class-numbers', {
                            headers: {
                              'Authorization': `Bearer ${session?.access_token || anonKey}`,
                              'apikey': anonKey
                            },
                            body: { adminUserId: forcedAdminId || currentUser?.id, updates }
                          });
                        } catch (edgeErr) {
                          console.warn('Edge function reorder note:', edgeErr);
                        }

                        await fetchUsers();
                      } catch (err) {
                        console.error('Failed to reorder:', err);
                      }
                    }}
                    avatarCatalog={[]}
                    showEmail={true}
                  />
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden transition-all">
                  {/* Table Edit Mode Header & Actions Toolbar */}
                  {isTableEditMode && (
                    <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-sm shrink-0">
                          <FileSpreadsheet size={20} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-slate-800 text-sm">表格全部編輯模式 (Spreadsheet Edit Mode)</h3>
                            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700">
                              共 {visibleUsers.length} 位學生
                            </span>
                            {hasUnsavedChanges && (
                              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 animate-pulse">
                                已修改 {changedUsersList.length} 位
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            直接在表格內輸入修改顯示名稱、班別與學號，按 Tab 鍵即可流暢切換下一格。
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* Quick Apply Class to All */}
                        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
                          <input
                            type="text"
                            list="available-classes-list"
                            value={globalClassToApply}
                            onChange={(e) => setGlobalClassToApply(e.target.value)}
                            placeholder="班別 (如 4A)"
                            className="w-24 px-2 py-1 text-xs rounded-lg border-0 outline-none font-bold text-slate-700"
                          />
                          <button
                            type="button"
                            onClick={handleApplyGlobalClass}
                            disabled={!globalClassToApply.trim()}
                            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap"
                            title="將輸入的班別一次性套用至當前列表所有學生"
                          >
                            套用班別
                          </button>
                        </div>

                        {/* Auto sequence numbers */}
                        <button
                          type="button"
                          onClick={handleAutoSequenceNumbers}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-sm whitespace-nowrap"
                          title="依目前由上而下順序，自動將全體學號填入 1, 2, 3..."
                        >
                          <Hash size={14} className="text-indigo-600" />
                          <span>自動重編學號 (1, 2, 3...)</span>
                        </button>

                        {/* Save button */}
                        <button
                          type="button"
                          onClick={handleSaveTableEdits}
                          disabled={isSavingTableEdits || !hasUnsavedChanges}
                          className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow-md active:scale-95 whitespace-nowrap"
                        >
                          {isSavingTableEdits ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                          <span>儲存全部變更 ({changedUsersList.length})</span>
                        </button>

                        {/* Cancel button */}
                        <button
                          type="button"
                          onClick={() => handleExitTableEditMode()}
                          disabled={isSavingTableEdits}
                          className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap"
                        >
                          退出編輯
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Notification alerts */}
                  {tableEditSuccessMessage && (
                    <div className="p-3 bg-emerald-50 border-b border-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                      <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                      <span>{tableEditSuccessMessage}</span>
                    </div>
                  )}
                  {tableEditErrorMessage && (
                    <div className="p-3 bg-red-50 border-b border-red-100 text-red-700 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                      <AlertCircle size={16} className="text-red-600 shrink-0" />
                      <span>{tableEditErrorMessage}</span>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      {isTableEditMode ? (
                        /* Spreadsheet Table Header */
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-3 text-xs font-bold text-slate-500 w-10 text-center">#</th>
                            <th className="px-3 py-3 text-xs font-bold text-slate-600 min-w-[130px]">帳號 (User)</th>
                            <th className="px-3 py-3 text-xs font-bold text-slate-600 min-w-[140px]">顯示名稱</th>
                            <th className="px-3 py-3 text-xs font-bold text-slate-600 w-24">班別</th>
                            <th className="px-3 py-3 text-xs font-bold text-slate-600 w-16 text-center">學號</th>
                            <th className="px-3 py-2.5 text-xs font-bold text-indigo-700 min-w-[110px] text-center bg-indigo-50/50 border-l border-indigo-100">
                              Spelling<br/><span className="text-[10px] font-normal text-indigo-500">L1 / L2 (單選)</span>
                            </th>
                            <th className="px-3 py-2.5 text-xs font-bold text-purple-700 min-w-[110px] text-center bg-purple-50/50 border-l border-purple-100">
                              Unscramble<br/><span className="text-[10px] font-normal text-purple-500">L1 / L2 (單選)</span>
                            </th>
                            <th className="px-3 py-2.5 text-xs font-bold text-pink-700 min-w-[140px] text-center bg-pink-50/50 border-l border-pink-100">
                              Read-Proof<br/><span className="text-[10px] font-normal text-pink-500">L1 / L2 / L3 (單選)</span>
                            </th>
                            <th className="px-3 py-2.5 text-xs font-bold text-emerald-700 min-w-[140px] text-center bg-emerald-50/50 border-l border-emerald-100">
                              Memorize<br/><span className="text-[10px] font-normal text-emerald-500">L1 / L2 / L3 (單選)</span>
                            </th>
                            <th className="px-3 py-2.5 text-xs font-bold text-amber-700 min-w-[110px] text-center bg-amber-50/50 border-l border-amber-100">
                              Proofread<br/><span className="text-[10px] font-normal text-amber-500">L1 / L2 (單選)</span>
                            </th>
                            <th className="px-3 py-2.5 text-xs font-bold text-blue-700 min-w-[180px] bg-blue-50/50 border-l border-blue-100">
                              課外活動 (ECAs)<br/><span className="text-[10px] font-normal text-blue-500">多選 (CHECK BOX)</span>
                            </th>
                            <th className="px-3 py-3 text-xs font-bold text-slate-600 w-16 text-center">金幣</th>
                            <th className="px-3 py-3 text-xs font-bold text-slate-600 w-20 text-center">狀態</th>
                          </tr>
                        </thead>
                      ) : (
                        /* Regular Table Header */
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="px-6 py-4 w-10">
                              <button
                                onClick={() => {
                                  selectAllUsers(visibleUsers.map(u => u.id));
                                }}
                                className="text-slate-400 hover:text-blue-600 transition-colors"
                              >
                                {selectedUserIds.length > 0 && selectedUserIds.length === visibleUsers.length ? (
                                  <CheckSquare size={20} className="text-blue-600" />
                                ) : (
                                  <Square size={20} />
                                )}
                              </button>
                            </th>
                            <th className="px-6 py-4 font-bold text-slate-600">學生</th>
                            <th className="px-6 py-4 font-bold text-slate-600">班別/學號/等級/課外活動</th>
                            <th className="px-6 py-4 font-bold text-slate-600">金幣</th>
                            <th className="px-6 py-4 font-bold text-slate-600 text-right">操作</th>
                          </tr>
                        </thead>
                      )}

                      <tbody>
                        {isLoadingUsers ? (
                          <tr><td colSpan={isTableEditMode ? 13 : 5} className="text-center py-20 text-slate-400">Loading...</td></tr>
                        ) : visibleUsers.length === 0 ? (
                          <tr>
                            <td colSpan={isTableEditMode ? 13 : 5} className="text-center py-16 text-slate-400">
                              {searchQuery.trim() ? (
                                <div className="flex flex-col items-center justify-center gap-2">
                                  <p className="text-slate-500 font-medium">找不到符合「{searchQuery}」的學生數據</p>
                                  {filterClass !== 'all' && hasMatchesInOtherClasses > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => setFilterClass('all')}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg text-sm font-bold transition-colors"
                                    >
                                      在其他班級找到 {hasMatchesInOtherClasses} 位符合的學生，點此切換至「All Classes」
                                    </button>
                                  ) : filterClass !== 'all' ? (
                                    <button
                                      type="button"
                                      onClick={() => setFilterClass('all')}
                                      className="text-xs text-blue-500 hover:underline"
                                    >
                                      在「全部班級」中搜尋？
                                    </button>
                                  ) : null}
                                </div>
                              ) : (
                                '沒有學生數據'
                              )}
                            </td>
                          </tr>
                        ) : isTableEditMode ? (
                          /* Spreadsheet Table Rows */
                          visibleUsers.map((user, idx) => {
                            const edit = editBuffer[user.id] || {
                              display_name: user.display_name || '',
                              class_name: user.class_name || '',
                              class_number: user.class_number != null ? user.class_number.toString() : '',
                              spelling_level: user.spelling_level || 1,
                              reading_rearranging_level: user.reading_rearranging_level || 1,
                              reading_proofreading_level: user.reading_proofreading_level || 1,
                              memorization_level: user.memorization_level || 1,
                              proofreading_level: user.proofreading_level || 1,
                              ecas: user.ecas || []
                            };
                            const isRowChanged = changedUsersList.some(u => u.id === user.id);
                            return (
                              <tr
                                key={user.id}
                                className={`border-b border-slate-100 transition-colors ${
                                  isRowChanged ? 'bg-amber-50/60 hover:bg-amber-50' : 'hover:bg-slate-50/70'
                                }`}
                              >
                                <td className="px-3 py-2.5 text-xs text-slate-400 font-mono text-center">{idx + 1}</td>
                                <td className="px-3 py-2.5">
                                  <div className="font-medium text-slate-600 text-xs truncate max-w-[140px]" title={user.auth_email || user.email}>
                                    {user.email}
                                  </div>
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="text"
                                    value={edit.display_name}
                                    onChange={(e) => handleBufferChange(user.id, 'display_name', e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                                    placeholder="學生姓名"
                                  />
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="text"
                                    list="available-classes-list"
                                    value={edit.class_name}
                                    onChange={(e) => handleBufferChange(user.id, 'class_name', e.target.value)}
                                    className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-bold text-blue-600 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                                    placeholder="Classes (comma-separated)"
                                  />
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <input
                                    type="number"
                                    min="1"
                                    max="99"
                                    value={edit.class_number}
                                    onChange={(e) => handleBufferChange(user.id, 'class_number', e.target.value)}
                                    className="w-14 px-1.5 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-mono text-center font-bold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow mx-auto block"
                                    placeholder="學號"
                                  />
                                </td>

                                {/* Spelling Level - Single Select Checkbox */}
                                <td className="px-2 py-2 text-center bg-indigo-50/20 border-l border-indigo-100">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {[1, 2].map(lv => (
                                      <label
                                        key={lv}
                                        title={`Spelling Level ${lv}`}
                                        className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-xs cursor-pointer select-none transition-all ${
                                          edit.spelling_level === lv
                                            ? 'bg-indigo-600 border-indigo-600 text-white font-bold shadow-xs'
                                            : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={edit.spelling_level === lv}
                                          onChange={() => handleBufferLevelChange(user.id, 'spelling_level', lv)}
                                          className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                        />
                                        <span>L{lv}</span>
                                      </label>
                                    ))}
                                  </div>
                                </td>

                                {/* Unscramble Level - Single Select Checkbox */}
                                <td className="px-2 py-2 text-center bg-purple-50/20 border-l border-purple-100">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {[1, 2].map(lv => (
                                      <label
                                        key={lv}
                                        title={`Unscramble Level ${lv}`}
                                        className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-xs cursor-pointer select-none transition-all ${
                                          edit.reading_rearranging_level === lv
                                            ? 'bg-purple-600 border-purple-600 text-white font-bold shadow-xs'
                                            : 'bg-white border-slate-200 text-slate-600 hover:border-purple-300'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={edit.reading_rearranging_level === lv}
                                          onChange={() => handleBufferLevelChange(user.id, 'reading_rearranging_level', lv)}
                                          className="w-3.5 h-3.5 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
                                        />
                                        <span>L{lv}</span>
                                      </label>
                                    ))}
                                  </div>
                                </td>

                                {/* Read-Proof Level - Single Select Checkbox */}
                                <td className="px-2 py-2 text-center bg-pink-50/20 border-l border-pink-100">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {[1, 2, 3].map(lv => (
                                      <label
                                        key={lv}
                                        title={`Read-Proof Level ${lv}`}
                                        className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-xs cursor-pointer select-none transition-all ${
                                          edit.reading_proofreading_level === lv
                                            ? 'bg-pink-600 border-pink-600 text-white font-bold shadow-xs'
                                            : 'bg-white border-slate-200 text-slate-600 hover:border-pink-300'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={edit.reading_proofreading_level === lv}
                                          onChange={() => handleBufferLevelChange(user.id, 'reading_proofreading_level', lv)}
                                          className="w-3.5 h-3.5 rounded text-pink-600 focus:ring-pink-500 cursor-pointer"
                                        />
                                        <span>L{lv}</span>
                                      </label>
                                    ))}
                                  </div>
                                </td>

                                {/* Memorize Level - Single Select Checkbox */}
                                <td className="px-2 py-2 text-center bg-emerald-50/20 border-l border-emerald-100">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {[1, 2, 3].map(lv => (
                                      <label
                                        key={lv}
                                        title={`Memorize Level ${lv}`}
                                        className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-xs cursor-pointer select-none transition-all ${
                                          edit.memorization_level === lv
                                            ? 'bg-emerald-600 border-emerald-600 text-white font-bold shadow-xs'
                                            : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={edit.memorization_level === lv}
                                          onChange={() => handleBufferLevelChange(user.id, 'memorization_level', lv)}
                                          className="w-3.5 h-3.5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                        />
                                        <span>L{lv}</span>
                                      </label>
                                    ))}
                                  </div>
                                </td>

                                {/* Proofread Level - Single Select Checkbox */}
                                <td className="px-2 py-2 text-center bg-amber-50/20 border-l border-amber-100">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {[1, 2].map(lv => (
                                      <label
                                        key={lv}
                                        title={`Proofread Level ${lv}`}
                                        className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-xs cursor-pointer select-none transition-all ${
                                          edit.proofreading_level === lv
                                            ? 'bg-amber-600 border-amber-600 text-white font-bold shadow-xs'
                                            : 'bg-white border-slate-200 text-slate-600 hover:border-amber-300'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={edit.proofreading_level === lv}
                                          onChange={() => handleBufferLevelChange(user.id, 'proofreading_level', lv)}
                                          className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                                        />
                                        <span>L{lv}</span>
                                      </label>
                                    ))}
                                  </div>
                                </td>

                                {/* Extracurricular Activities - Checkboxes */}
                                <td className="px-2 py-2 bg-blue-50/20 border-l border-blue-100">
                                  <div className="flex flex-wrap gap-1 min-w-[150px] max-w-[280px]">
                                    {allActivitiesList.length === 0 ? (
                                      <span className="text-xs text-slate-400 italic">無活動</span>
                                    ) : (
                                      allActivitiesList.map(activityName => {
                                        const isChecked = (edit.ecas || []).includes(activityName);
                                        return (
                                          <label
                                            key={activityName}
                                            title={activityName}
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs cursor-pointer select-none transition-all ${
                                              isChecked
                                                ? 'bg-blue-600 border-blue-600 text-white font-bold shadow-xs'
                                                : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300'
                                            }`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={isChecked}
                                              onChange={() => handleBufferToggleEca(user.id, activityName)}
                                              className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                                            />
                                            <span className="truncate max-w-[100px]">{activityName}</span>
                                          </label>
                                        );
                                      })
                                    )}
                                  </div>
                                </td>

                                <td className="px-3 py-2.5 text-center text-xs font-bold text-blue-600">
                                  {user.coins || 0}
                                </td>
                                <td className="px-3 py-2.5 text-center">
                                  {isRowChanged ? (
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold text-[11px] shadow-sm">
                                      已修改
                                    </span>
                                  ) : (
                                    <span className="text-slate-300 text-[11px]">未變更</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          /* Regular Table Rows */
                          visibleUsers.map((user) => (
                            <tr key={user.id} className="border-b border-slate-100 hover:bg-slate-50">
                              <td className="px-6 py-4">
                                <button
                                  onClick={() => toggleUserSelection(user.id)}
                                  className={`transition-colors ${selectedUserIds.includes(user.id) ? 'text-blue-600' : 'text-slate-300 hover:text-blue-400'}`}
                                >
                                  {selectedUserIds.includes(user.id) ? (
                                    <CheckSquare size={20} />
                                  ) : (
                                    <Square size={20} />
                                  )}
                                </button>
                              </td>
                              <td className="px-6 py-4">
                                <div className="font-bold text-slate-800">{user.display_name}</div>
                                <div className="text-sm text-gray-500 block mt-1 font-normal">{user.auth_email || user.email}</div>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2 mb-1.5">
                                  <div className="flex flex-wrap gap-1">
                                    {(user.classes?.length ? user.classes : getUserClasses(user)).length > 0 ? (
                                      (user.classes?.length ? user.classes : getUserClasses(user)).map((cn) => (
                                        <span key={cn} className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded-md text-xs font-bold">{cn}</span>
                                      ))
                                    ) : (
                                      <span className="text-slate-400 text-xs font-bold">Unassigned</span>
                                    )}
                                  </div>
                                  <span className="text-slate-400 font-medium">#{user.class_number || '-'}</span>
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100" title="Spelling">
                                    SP: L{user.spelling_level || 1}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-100" title="Unscramble">
                                    UN: L{user.reading_rearranging_level || 1}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-pink-50 text-pink-700 border border-pink-100" title="Read-Proof">
                                    RP: L{user.reading_proofreading_level || 1}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-100" title="Memorize">
                                    ME: L{user.memorization_level || 1}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-100" title="Proofread">
                                    PR: L{user.proofreading_level || 1}
                                  </span>
                                  {(user.ecas || []).map((eca) => (
                                    <span key={eca} className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200" title="課外活動">
                                      {eca}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="px-6 py-4 font-black text-blue-600">{user.coins || 0}</td>
                              <td className="px-6 py-4 text-right space-x-2">
                                <button
                                  onClick={() => setQrUser({ id: user.id, name: user.display_name || user.email, qrToken: user.qr_token || '' })}
                                  className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                                >
                                  <QrCode size={18} />
                                </button>
                                <button
                                  onClick={() => setEditingUserId(user.id)}
                                  className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                                >
                                  <Pencil size={18} />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <CoinAwardModal
        isOpen={showAwardModal}
        onClose={() => setShowAwardModal(false)}
        selectedCount={selectedForAward.length}
        selectedStudentIds={selectedForAward}
        onAward={(amount, reason, kind) => handleAwardCoins(selectedForAward, amount, reason, kind)}
      />

      {
        editingUser && (
          <UserEditModal
            user={editingUser!}
            isOpen={!!editingUserId}
            onClose={() => setEditingUserId(null)}
            onSuccess={fetchUsers}
            adminUserId={forcedAdminId || currentUser?.id || ""}
          />
        )
      }

      <DefaultUserSettingsModal
        isOpen={showDefaultSettings}
        onClose={() => setShowDefaultSettings(false)}
      />

      <StudentQRCodeModal
        isOpen={!!qrUser}
        onClose={() => setQrUser(null)}
        student={qrUser}
      />

      <BulkUserCreationModal
        isOpen={showBulkCreate}
        onClose={() => setShowBulkCreate(false)}
        onSuccess={fetchUsers}
        adminUserId={forcedAdminId || currentUser?.id || ""}
      />

      <BulkUserEditModal
        isOpen={showBulkEdit}
        onClose={() => {
          setShowBulkEdit(false);
          setSelectedUserIds([]);
        }}
        onSuccess={fetchUsers}
        selectedUsers={users.filter(u => selectedUserIds.includes(u.id))}
        adminUserId={forcedAdminId || currentUser?.id || ""}
      />

      <HomeworkModal
        isOpen={!!selectedHomeworkStudentId}
        onClose={() => setSelectedHomeworkStudentId(null)}
        studentName={selectedHomeworkStudent?.display_name || ''}
        onRecord={(reason, coins, items) =>
          selectedHomeworkStudent &&
          handleHomeworkRecord(selectedHomeworkStudent.id, reason, coins, items)
        }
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
            await fetchUsers();
          }}
        />
      )}
    </>
  );

  if (isEmbedded) return content;

  return (
    <AdminLayout title="用戶管理" icon={<Users className="w-6 h-6" />}>
      {content}
    </AdminLayout>
  );
}
