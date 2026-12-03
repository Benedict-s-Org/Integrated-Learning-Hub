import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './AuthContext';
import { NavigationSettings, UserProfile } from '@/types';

const DEFAULT_SETTINGS: NavigationSettings = {
  learning: [
    {id: "classDashboard", label: "Class Dashboard", visible: false},
    {id: "new", label: "Paragraph Memorization", visible: false},
    {id: "learningSystem", label: "Learning System", visible: true},
    {id: "proofreading", label: "Proofreading Exercise", visible: false},
    {id: "spelling", label: "Spelling Practice", visible: false},
    {id: "spacedRepetition", label: "Spaced Repetition", visible: true},
    {id: "readingComprehension", label: "Reading Practice", visible: false},
    {id: "wordSnake", label: "iPad Interactive Zone", visible: false},
    {id: "learningHub", label: "My Learning Community", visible: false},
    {id: "notionHub", label: "Notion Hub", visible: false},
    {id: "phonics", label: "Phonics Sound Wall", visible: false},
    {id: "interactiveScanner", label: "QR Up!", visible: false},
    {id: "morningDuties", label: "Morning Duties", visible: true}
  ],
  progress: [
    {id: "progress", label: "Progress", visible: false},
    {id: "assignments", label: "Assignments", visible: false},
    {id: "saved", label: "Saved Content", visible: false}
  ],
  admin: [
    {id: "adminUsers", label: "Admin Panel", visible: false},
    {id: "navigationManagement", label: "Navigation Management", visible: true},
    {id: "adminAnalytics", label: "Analytics Dashboard", visible: false},
    {id: "superAdmin", label: "Super Admin Panel", visible: false},
    {id: "homeworkRecord", label: "Homework Management", visible: false},
    {id: "habitTracker", label: "Habit Tracker", visible: false},
    {id: "broadcast", label: "Broadcasts", visible: false},
    {id: "progressLog", label: "Progress Log", visible: false},
    {id: "assignmentManagement", label: "Assignment Management", visible: true},
    {id: "readingManagement", label: "Reading Practice Management", visible: false},
    {id: "markerGenerator", label: "Marker Generator", visible: false},
    {id: "legacyScanner", label: "Legacy Scanner", visible: false},
    {id: "avatarBuilderStudio", label: "Avatar Builder", visible: false},
    {id: "groupCompetition", label: "Group Competition", visible: false},
    {id: "mobileTest", label: "Mobile Test", visible: false},
    {id: "notionDatabaseConfig", label: "Notion Database IDs", visible: true},
    {id: "codebaseManifest", label: "Codebase Manifest", visible: false},
    {id: "localMarkdownPipeline", label: "Local Markdown Pipeline", visible: false}
  ],
  teacher: [
    {id: "essayMarking", label: "Essay Marking", visible: true},
    {id: "teacherPlaceholder", label: "Exam Paper Formatter", visible: true},
    {id: "vocabImagePicker", label: "Vocab Image Picker", visible: false},
    {id: "phonicsDashboard", label: "Phonics Dashboard", visible: false},
    {id: "audioRepository", label: "Audio Repository", visible: false}
  ]
};

interface NavigationSettingsContextType {
  settings: NavigationSettings;
  updateSettings: (section: keyof NavigationSettings, itemId: string, visible: boolean) => void;
  saveSettings: () => Promise<void>;
  resetSettings: () => Promise<void>;
  isItemVisible: (itemId: string, userOverride?: UserProfile | null) => boolean;
  updateUserPermissions: (userId: string, permissions: Record<string, boolean>) => Promise<void>;
}

const NavigationSettingsContext = createContext<NavigationSettingsContextType>({
  settings: DEFAULT_SETTINGS,
  updateSettings: () => { },
  saveSettings: async () => { },
  resetSettings: async () => { },
  isItemVisible: () => true,
  updateUserPermissions: async () => { },
});

export const useNavigationSettings = () => useContext(NavigationSettingsContext);

export const NavigationSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<NavigationSettings>(DEFAULT_SETTINGS);
  const { user, session, profileLoaded, isAdmin, isUserView } = useAuth();

  // Fetch initial settings
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data, error } = await (supabase
          .from('system_config' as any)
          .select('value')
          .eq('key', 'navigation_settings') as any)
          .single();

        if (error) {
          if (error.code !== 'PGRST116') {
            console.error('Error fetching navigation settings:', error);
          }
          return;
        }

        if (data && (data as any).value) {
          try {
            const parsed = JSON.parse((data as any).value);
            // Deep merge sections to ensure new items from DEFAULT_SETTINGS are preserved
            const merged = { ...DEFAULT_SETTINGS };
            (Object.keys(DEFAULT_SETTINGS) as Array<keyof typeof DEFAULT_SETTINGS>).forEach(sectionKey => {
              const section = sectionKey as keyof NavigationSettings;
              if (parsed[section] && Array.isArray(parsed[section])) {
                // For each item in the default section, see if we have a stored value
                merged[section] = DEFAULT_SETTINGS[section].map(defaultItem => {
                  const storedItem = (parsed[section] as any[]).find((i: any) => i.id === defaultItem.id);
                  // Keep label from code (DEFAULT_SETTINGS) to allow easy renaming, 
                  // but use visibility from DB if present
                  return storedItem ? { ...defaultItem, visible: storedItem.visible } : defaultItem;
                }) as any;
              }
            });
            setSettings(merged);
          } catch (e) {
            console.error('Error parsing navigation settings JSON:', e);
          }
        }
      } catch (err) {
        console.error('Error in fetchSettings:', err);
      }
    };

    fetchSettings();
  }, []);

  // Subscribe to real-time changes (skip on login route to avoid unused sockets)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/login') {
      return;
    }

    const subscription = supabase
      .channel('public:system_config_nav')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'system_config',
          filter: "key=eq.navigation_settings",
        },
        (payload: any) => {
          const newValue = payload.new.value;
          if (newValue) {
            try {
              const parsed = JSON.parse(newValue);
              // Deep merge sections to ensure new items from DEFAULT_SETTINGS are preserved
              const merged = { ...DEFAULT_SETTINGS };
              (Object.keys(DEFAULT_SETTINGS) as Array<keyof typeof DEFAULT_SETTINGS>).forEach(sectionKey => {
                const section = sectionKey as keyof NavigationSettings;
                if (parsed[section] && Array.isArray(parsed[section])) {
                  // For each item in the default section, see if we have a stored value
                  merged[section] = DEFAULT_SETTINGS[section].map(defaultItem => {
                    const storedItem = (parsed[section] as any[]).find((i: any) => i.id === defaultItem.id);
                    return storedItem ? { ...defaultItem, visible: storedItem.visible } : defaultItem;
                  }) as any;
                }
              });
              setSettings(merged);
            } catch (e) {
              console.error('Error parsing navigation settings update:', e);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  const updateSettings = useCallback((section: keyof NavigationSettings, itemId: string, visible: boolean) => {
    setSettings((prev) => ({
      ...prev,
      [section]: prev[section].map((item) =>
        item.id === itemId ? { ...item, visible } : item
      ),
    }));
  }, []);

  const saveSettings = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const { error } = await (supabase
        .from('system_config' as any)
        .update({ value: JSON.stringify(settings) }) as any)
        .eq('key', 'navigation_settings');

      if (error) throw error;
    } catch (err) {
      console.error('Error saving navigation settings:', err);
      throw err;
    }
  }, [settings, isAdmin]);

  const resetSettings = useCallback(async () => {
    if (!isAdmin) return;
    setSettings(DEFAULT_SETTINGS);
    try {
      const { error } = await (supabase
        .from('system_config' as any)
        .update({ value: JSON.stringify(DEFAULT_SETTINGS) }) as any)
        .eq('key', 'navigation_settings');

      if (error) throw error;
    } catch (err) {
      console.error('Error resetting navigation settings:', err);
    }
  }, [isAdmin]);

  const updateUserPermissions = useCallback(async (userId: string, permissions: Record<string, boolean>) => {
    if (!user || user.role !== 'admin') return;
    try {
      const anonKey = (import.meta as any).env.VITE_SUPABASE_ANON_KEY;
      const { data, error } = await supabase.functions.invoke('user-management/update-user', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: {
          action: 'update-user',
          adminUserId: user.id,
          userId,
          navigation_permissions: permissions
        }
      });

      if (error) throw error;
      console.log(`[NavigationSettings] Successfully updated permissions for ${userId} via Edge Function`);
    } catch (err) {
      console.error('[NavigationSettings] Error updating user permissions via Edge Function:', err);
      throw err;
    }
  }, [user, session]);

  const isItemVisible = useCallback((itemId: string, userOverride?: UserProfile | null): boolean => {
    // 1. Get the target user context
    const targetUser = userOverride || user;

    // 2. Real admin view sees everything. Switch to User must NOT short-circuit —
    // follow 4atest navigation_permissions / global Navigation Management instead.
    if (targetUser?.role === 'admin' && !isUserView) {
      return true;
    }

    // 2b. Class staff always see Class Dashboard + Homework Management (scoped in those pages)
    if (targetUser?.role === 'class_staff' && !isUserView) {
      if (itemId === 'classDashboard' || itemId === 'homeworkRecord') {
        return true;
      }
    }

    // 3. Check user-specific permissions for students/staff
    let result: boolean | undefined = undefined;
    const perms = targetUser?.navigation_permissions || (targetUser as any)?.navigation_permissions;

    if (perms) {
      if (Array.isArray(perms)) {
        // Handle array of strings format
        result = perms.includes(itemId);
      } else if (typeof perms === 'object') {
        // Handle boolean map format — only treat as explicit when key is present
        if (Object.prototype.hasOwnProperty.call(perms, itemId)) {
          result = Boolean(perms[itemId]);
        }
      }
    }

    // 4. Fallback to global settings if no explicit user permission found
    if (result === undefined) {
      for (const section of Object.values(settings)) {
        const item = section.find((i: any) => i.id === itemId);
        if (item) {
          result = item.visible;
          break;
        }
      }
    }

    // Final fallback: If not found in user perms OR global settings, default to false for safety
    if (result === undefined) result = false;

    if (itemId !== 'adminUsers') { // Skip noise from admin panel checks
      const color = result ? 'color: #10b981' : 'color: #ef4444';
      console.log(`%c[Navigation] ID: ${itemId}, User: ${targetUser?.username || 'Guest'}, Role: ${targetUser?.role || 'none'}, Visible: ${result}`, `font-weight: bold; ${color}`);
    }
    
    return result;
  }, [settings, user, profileLoaded, isUserView]);

  return (
    <NavigationSettingsContext.Provider value={{ 
      settings, 
      updateSettings, 
      saveSettings, 
      resetSettings, 
      isItemVisible,
      updateUserPermissions
    }}>
      {children}
    </NavigationSettingsContext.Provider>
  );
};
