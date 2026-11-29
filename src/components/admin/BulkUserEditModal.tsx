import React, { useState, useEffect, useMemo } from "react";
import { X, Loader2, Users, Save, CheckCircle2, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { getUserClasses, normalizeClasses } from "@/lib/users/classMembership";
import { isArchivedClassName } from "@/utils/archiveClassExporter";

interface UserWithProfile {
    id: string;
    email: string;
    display_name: string | null;
    class_name?: string | null;
    classes?: string[];
    class_number?: number | null;
    spelling_level?: number;
    reading_rearranging_level?: number;
    reading_proofreading_level?: number;
    memorization_level?: number;
    proofreading_level?: number;
    ecas?: string[];
}

interface BulkItemUpdates {
    display_name: string;
    classes: string[];
    classNumber: string;
    spelling_level: number;
    reading_rearranging_level: number;
    reading_proofreading_level: number;
    memorization_level: number;
    proofreading_level: number;
    ecas: string[];
}

interface BulkUserEditModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    selectedUsers: UserWithProfile[];
    adminUserId: string;
}

export function BulkUserEditModal({
    isOpen,
    onClose,
    onSuccess,
    selectedUsers,
    adminUserId,
}: BulkUserEditModalProps) {
    const { session } = useAuth();
    const [userUpdates, setUserUpdates] = useState<Record<string, BulkItemUpdates>>({});
    const [globalClass, setGlobalClass] = useState("");
    const [availableActivities, setAvailableActivities] = useState<{ id: string; name: string }[]>([]);
    const [availableClasses, setAvailableClasses] = useState<{ id: string; name: string }[]>([]);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        if (isOpen) {
            const initialUpdates: Record<string, BulkItemUpdates> = {};
            selectedUsers.forEach((user) => {
                initialUpdates[user.id] = {
                    display_name: user.display_name || "",
                    classes: getUserClasses({
                        classes: user.classes,
                        class_name: user.class_name,
                        class: user.class_name,
                    }),
                    classNumber: user.class_number ? user.class_number.toString() : "",
                    spelling_level: user.spelling_level || 1,
                    reading_rearranging_level: user.reading_rearranging_level || 1,
                    reading_proofreading_level: user.reading_proofreading_level || 1,
                    memorization_level: user.memorization_level || 1,
                    proofreading_level: user.proofreading_level || 1,
                    ecas: Array.isArray(user.ecas) ? [...user.ecas] : [],
                };
            });
            setUserUpdates(initialUpdates);
            setGlobalClass("");
            setError(null);
            setSuccess(false);

            (supabase as any).from('activities').select('id, name').order('name').then(({ data }: any) => {
                if (data) setAvailableActivities(data);
            });

            (supabase as any)
                .from('classes')
                .select('id, name, is_archived')
                .order('name')
                .then(({ data }: any) => {
                    if (data) {
                        const active = (data as any[]).filter(
                            (c) => !c.is_archived && !isArchivedClassName(c.name),
                        );
                        setAvailableClasses(active as { id: string; name: string }[]);
                    }
                });
        }
    }, [isOpen, selectedUsers]);

    const allActivitiesList = useMemo(() => {
        const actSet = new Set<string>();
        availableActivities.forEach(a => { if (a.name) actSet.add(a.name); });
        selectedUsers.forEach(u => {
            (u.ecas || []).forEach(e => { if (e) actSet.add(e); });
        });
        return Array.from(actSet).sort();
    }, [availableActivities, selectedUsers]);

    const handleUpdateUser = (userId: string, field: keyof BulkItemUpdates, value: any) => {
        setUserUpdates((prev) => ({
            ...prev,
            [userId]: {
                ...prev[userId],
                [field]: value,
            },
        }));
    };

    const handleToggleEca = (userId: string, activityName: string) => {
        setUserUpdates((prev) => {
            const current = prev[userId]?.ecas || [];
            const next = current.includes(activityName)
                ? current.filter(a => a !== activityName)
                : [...current, activityName];
            return {
                ...prev,
                [userId]: {
                    ...prev[userId],
                    ecas: next,
                },
            };
        });
    };

    const handleToggleClass = (userId: string, className: string) => {
        setUserUpdates((prev) => {
            const current = normalizeClasses(prev[userId]?.classes);
            const next = current.includes(className)
                ? current.filter((c) => c !== className)
                : [...current, className];
            return {
                ...prev,
                [userId]: {
                    ...prev[userId],
                    classes: next,
                },
            };
        });
    };

    const applyGlobalClass = () => {
        const target = globalClass.trim();
        if (!target) return;
        const newUpdates = { ...userUpdates };
        selectedUsers.forEach((user) => {
            if (newUpdates[user.id]) {
                newUpdates[user.id] = {
                    ...newUpdates[user.id],
                    classes: [target],
                };
            }
        });
        setUserUpdates(newUpdates);
    };

    const handleSave = async () => {
        setIsSaving(true);
        setError(null);

        try {
            const updates = selectedUsers.map((user) => {
                const item = userUpdates[user.id];
                const rawNum = item.classNumber.trim();
                const parsedNum = rawNum === '' ? null : parseInt(rawNum, 10);
                const classes = normalizeClasses(item.classes);
                return {
                    id: user.id,
                    display_name: item.display_name.trim(),
                    classes,
                    classNumber: isNaN(parsedNum as any) ? null : parsedNum,
                    spellingLevel: item.spelling_level,
                    readingRearrangingLevel: item.reading_rearranging_level,
                    readingProofreadingLevel: item.reading_proofreading_level,
                    memorizationLevel: item.memorization_level,
                    proofreadingLevel: item.proofreading_level,
                    ecas: item.ecas,
                };
            });

            const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
            const { data, error: fnError } = await supabase.functions.invoke("user-management/bulk-update-users", {
                headers: {
                    'Authorization': `Bearer ${session?.access_token || anonKey}`,
                    'apikey': anonKey
                },
                body: {
                    adminUserId,
                    updates,
                }
            });

            if (fnError) throw fnError;
            if (data?.error) throw new Error(data.error);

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

            setSuccess(true);
            setTimeout(() => {
                onSuccess();
                onClose();
            }, 1500);
        } catch (err: any) {
            console.error("Bulk update error:", err);
            setError(err.message || "Batch update failed");
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-[hsl(var(--card))] rounded-2xl border border-[hsl(var(--border))] w-full max-w-7xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
                <div className="flex items-center justify-between p-5 border-b border-[hsl(var(--border))] bg-indigo-50/50">
                    <div>
                        <h2 className="text-xl font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                            <Users className="w-6 h-6 text-indigo-600" />
                            Bulk edit users ({selectedUsers.length})
                        </h2>
                        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                            Edit display name, classes, class number, learning levels, and ECAs.
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl hover:bg-white transition-colors">
                        <X className="w-5 h-5 text-[hsl(var(--muted-foreground))]" />
                    </button>
                </div>

                <div className="p-3.5 bg-slate-50 border-b border-[hsl(var(--border))] flex items-end gap-4">
                    <div className="flex-1 max-w-xs">
                        <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wider">
                            Set class for all
                        </label>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={globalClass}
                                onChange={(e) => setGlobalClass(e.target.value)}
                                placeholder="e.g. 4A"
                                className="flex-1 px-3 py-1.5 rounded-lg border border-[hsl(var(--input))] bg-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                            <button
                                onClick={applyGlobalClass}
                                disabled={!globalClass.trim()}
                                className="px-4 py-1.5 bg-indigo-600 disabled:opacity-40 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors"
                            >
                                Apply
                            </button>
                        </div>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                    {error && (
                        <div className="p-4 rounded-xl bg-red-50 text-red-600 text-sm flex items-center gap-3 border border-red-100">
                            <AlertCircle className="w-5 h-5 flex-shrink-0" />
                            {error}
                        </div>
                    )}

                    {success && (
                        <div className="p-4 rounded-xl bg-green-50 text-green-600 text-sm flex items-center gap-3 border border-green-100">
                            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                            Saved. Closing…
                        </div>
                    )}

                    <div className="border border-[hsl(var(--border))] rounded-xl overflow-hidden bg-white shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm whitespace-nowrap">
                                <thead className="bg-slate-50 border-b border-[hsl(var(--border))]">
                                    <tr>
                                        <th className="px-3 py-3 font-bold text-slate-500 uppercase tracking-wider text-[11px] w-10 text-center">#</th>
                                        <th className="px-3 py-3 font-bold text-slate-600 uppercase tracking-wider text-[11px] min-w-[130px]">Account</th>
                                        <th className="px-3 py-3 font-bold text-slate-600 uppercase tracking-wider text-[11px] min-w-[140px]">Display name</th>
                                        <th className="px-3 py-3 font-bold text-slate-600 uppercase tracking-wider text-[11px] min-w-[200px]">Classes</th>
                                        <th className="px-3 py-3 font-bold text-slate-600 uppercase tracking-wider text-[11px] w-16 text-center">No.</th>
                                        <th className="px-3 py-2.5 font-bold text-indigo-700 uppercase tracking-wider text-[11px] min-w-[110px] text-center bg-indigo-50/50 border-l border-indigo-100">Spelling</th>
                                        <th className="px-3 py-2.5 font-bold text-purple-700 uppercase tracking-wider text-[11px] min-w-[110px] text-center bg-purple-50/50 border-l border-purple-100">Unscramble</th>
                                        <th className="px-3 py-2.5 font-bold text-pink-700 uppercase tracking-wider text-[11px] min-w-[140px] text-center bg-pink-50/50 border-l border-pink-100">Read-Proof</th>
                                        <th className="px-3 py-2.5 font-bold text-emerald-700 uppercase tracking-wider text-[11px] min-w-[140px] text-center bg-emerald-50/50 border-l border-emerald-100">Memorize</th>
                                        <th className="px-3 py-2.5 font-bold text-amber-700 uppercase tracking-wider text-[11px] min-w-[110px] text-center bg-amber-50/50 border-l border-amber-100">Proofread</th>
                                        <th className="px-3 py-2.5 font-bold text-blue-700 uppercase tracking-wider text-[11px] min-w-[180px] bg-blue-50/50 border-l border-blue-100">ECAs</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[hsl(var(--border))]">
                                    {selectedUsers.map((user, idx) => {
                                        const update = userUpdates[user.id] || {
                                            display_name: user.display_name || "",
                                            classes: getUserClasses(user),
                                            classNumber: user.class_number ? user.class_number.toString() : "",
                                            spelling_level: user.spelling_level || 1,
                                            reading_rearranging_level: user.reading_rearranging_level || 1,
                                            reading_proofreading_level: user.reading_proofreading_level || 1,
                                            memorization_level: user.memorization_level || 1,
                                            proofreading_level: user.proofreading_level || 1,
                                            ecas: user.ecas || []
                                        };
                                        return (
                                            <tr key={user.id} className="hover:bg-slate-50/60 transition-colors">
                                                <td className="px-3 py-2 text-xs text-slate-400 font-mono text-center">{idx + 1}</td>
                                                <td className="px-3 py-2">
                                                    <div className="font-medium text-slate-600 truncate max-w-[140px]" title={user.email}>
                                                        {user.email}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2">
                                                    <input
                                                        type="text"
                                                        value={update.display_name}
                                                        onChange={(e) => handleUpdateUser(user.id, "display_name", e.target.value)}
                                                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                                                    />
                                                </td>
                                                <td className="px-3 py-2">
                                                    <div className="flex flex-wrap gap-1 max-w-[240px]">
                                                        {availableClasses.map((cls) => {
                                                            const checked = (update.classes || []).includes(cls.name);
                                                            return (
                                                                <label
                                                                    key={cls.id}
                                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs cursor-pointer ${
                                                                        checked
                                                                            ? 'bg-blue-600 border-blue-600 text-white font-bold'
                                                                            : 'bg-white border-slate-200 text-slate-600'
                                                                    }`}
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={checked}
                                                                        onChange={() => handleToggleClass(user.id, cls.name)}
                                                                        className="w-3 h-3"
                                                                    />
                                                                    <span>{cls.name}</span>
                                                                </label>
                                                            );
                                                        })}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        max="99"
                                                        value={update.classNumber}
                                                        onChange={(e) => handleUpdateUser(user.id, "classNumber", e.target.value)}
                                                        className="w-14 px-1.5 py-1.5 rounded-md border border-slate-200 text-sm font-mono text-center mx-auto block"
                                                    />
                                                </td>
                                                {([['spelling_level', 2], ['reading_rearranging_level', 2], ['reading_proofreading_level', 3], ['memorization_level', 3], ['proofreading_level', 2]] as const).map(([field, levels]) => (
                                                        <td key={field} className="px-2 py-2 text-center border-l border-slate-100">
                                                            <div className="flex justify-center gap-1">
                                                                {Array.from({ length: levels }, (_, i) => i + 1).map((lv) => (
                                                                    <label key={lv} className="inline-flex items-center gap-1 text-xs">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={update[field] === lv}
                                                                            onChange={() => handleUpdateUser(user.id, field, lv)}
                                                                        />
                                                                        L{lv}
                                                                    </label>
                                                                ))}
                                                            </div>
                                                        </td>
                                                    ))}
                                                <td className="px-2 py-2 border-l border-blue-100">
                                                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                                                        {allActivitiesList.map((activityName) => {
                                                            const isChecked = (update.ecas || []).includes(activityName);
                                                            return (
                                                                <label key={activityName} className="inline-flex items-center gap-1 text-xs">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={isChecked}
                                                                        onChange={() => handleToggleEca(user.id, activityName)}
                                                                    />
                                                                    <span className="truncate max-w-[80px]">{activityName}</span>
                                                                </label>
                                                            );
                                                        })}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <div className="p-4 sm:p-6 border-t border-[hsl(var(--border))] bg-slate-50 flex justify-end gap-3">
                    <button onClick={onClose} className="px-6 py-2 text-sm font-bold text-slate-500">
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={isSaving || success}
                        className="flex items-center gap-2 px-8 py-2.5 bg-indigo-600 text-white rounded-xl font-bold disabled:opacity-50"
                    >
                        {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                        Save
                    </button>
                </div>
            </div>
        </div>
    );
}