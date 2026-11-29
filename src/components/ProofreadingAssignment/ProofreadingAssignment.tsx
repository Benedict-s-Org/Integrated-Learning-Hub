import React, { useState, useEffect } from 'react';
import { ArrowLeft, Users, CheckCircle, BookOpen, Plus, Play, Search, Filter } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ProofreadingPractice } from '../../types';
import { supabase } from '@/integrations/supabase/client';
import ProofreadingPracticeComponent from '../ProofreadingPractice/ProofreadingPractice';
import { isArchivedClassName } from '../../utils/archiveClassExporter';
import { formatClassesLabel, getUserClasses, userBelongsToClass } from '@/lib/users/classMembership';

interface User {
  id: string;
  username: string;
  role: string;
  display_name?: string;
  class?: string;
  class_number?: number;
}

interface ProofreadingAssignmentProps {
  practice: ProofreadingPractice;
  onBack: () => void;
}

export const ProofreadingAssignment: React.FC<ProofreadingAssignmentProps> = ({ practice, onBack }) => {
  const { user: currentUser, isAdmin, session } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [assignments, setAssignments] = useState<Set<string>>(new Set());
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [view, setView] = useState<'assign' | 'preview'>('assign');
  const [classFilter, setClassFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isAdmin) {
      fetchUsersAndAssignments();
    } else {
      setView('preview');
      setLoading(false);
    }
  }, [isAdmin]);

  const fetchUsersAndAssignments = async () => {
    try {
      setError(null);

      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const { data, error } = await supabase.functions.invoke('user-management/list-users', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: { adminUserId: currentUser?.id }
      });

      if (error) throw error;

      if (!data) throw new Error('No data returned');

      const nonAdminUsers = (data.users || []).filter((u: User) => {
        if (u.role === 'admin') return false;
        const list = getUserClasses(u);
        return list.length === 0 || list.some((c) => !isArchivedClassName(c));
      });
      setUsers(nonAdminUsers);

      const { data: assignmentsResult, error: assignmentsError } = await supabase.functions.invoke('proofreading-assignments/list', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: {
          practiceId: practice.id,
          adminUserId: currentUser?.id,
        }
      });

      if (assignmentsError) throw assignmentsError;

      if (!assignmentsResult) throw new Error('No assignments data returned');

      const assignedUserIds = new Set<string>(assignmentsResult.assignments?.map((a: { user_id: string }) => a.user_id as string) || []);
      setAssignments(assignedUserIds);
    } catch (err) {
      console.error('Error fetching data:', err);
      setError('Failed to load users and assignments');
    } finally {
      setLoading(false);
    }
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUsers(prev => {
      const newSet = new Set(prev);
      if (newSet.has(userId)) {
        newSet.delete(userId);
      } else {
        newSet.add(userId);
      }
      return newSet;
    });
  };

  const availableClasses = Array.from(
    new Set(users.flatMap((u) => getUserClasses(u)).filter((c) => c !== 'Unassigned' && !isArchivedClassName(c)))
  ).sort();

  const filteredUsers = users.filter((u) => {
    if (classFilter === 'unassigned') {
      if (getUserClasses(u).length > 0) return false;
    } else if (classFilter !== 'all') {
      if (!userBelongsToClass(u, classFilter)) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match =
        (u.display_name || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        formatClassesLabel(u).toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const allFilteredSelected =
    filteredUsers.length > 0 && filteredUsers.every((u) => selectedUsers.has(u.id));

  const toggleSelectAll = () => {
    const newSelected = new Set(selectedUsers);
    if (allFilteredSelected) {
      filteredUsers.forEach((u) => newSelected.delete(u.id));
    } else {
      filteredUsers.forEach((u) => newSelected.add(u.id));
    }
    setSelectedUsers(newSelected);
  };

  const handleBulkAssign = async () => {
    if (selectedUsers.size === 0) return;

    const usersToAssign = Array.from(selectedUsers).filter(userId => !assignments.has(userId));

    if (usersToAssign.length === 0) {
      setError('Selected users are already assigned to this practice');
      setTimeout(() => setError(null), 3000);
      return;
    }

    if (usersToAssign.length > 5) {
      const confirmed = window.confirm(
        `Are you sure you want to assign this practice to ${usersToAssign.length} students?`
      );
      if (!confirmed) return;
    }

    try {
      setAssigning(true);
      setError(null);
      setSuccess(null);

      if (!currentUser?.id) {
        setError('User not authenticated');
        return;
      }

      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const { data: result, error: assignError } = await supabase.functions.invoke('proofreading-assignments/assign', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: {
          practiceId: practice.id,
          userIds: usersToAssign,
          assignedBy: currentUser.id,
        }
      });

      if (assignError) throw assignError;

      if (result && !result.success) {
        setError(result.error || 'Failed to assign practice');
        return;
      }

      const newAssignments = new Set(assignments);
      usersToAssign.forEach(userId => newAssignments.add(userId));
      setAssignments(newAssignments);
      setSelectedUsers(new Set());
      setSuccess(`Successfully assigned practice to ${usersToAssign.length} student${usersToAssign.length !== 1 ? 's' : ''}`);

      setTimeout(() => setSuccess(null), 5000);
    } catch (err) {
      console.error('Error assigning practice:', err);
      setError(err instanceof Error ? err.message : 'Failed to assign practice');
    } finally {
      setAssigning(false);
    }
  };

  if (view === 'preview') {
    return (
      <ProofreadingPracticeComponent
        sentences={practice.sentences}
        answers={practice.answers}
        onBack={() => isAdmin ? setView('assign') : onBack()}
        isPreview={true}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-green-50 p-8">
        <div className="max-w-6xl mx-auto">
          <div className="bg-white rounded-2xl shadow-xl p-8">
            <p className="text-center text-gray-600">Loading...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-background p-8"
      data-source-tsx="ProofreadingAssignment|src/components/ProofreadingAssignment/ProofreadingAssignment.tsx"
    >
      <div className="max-w-4xl mx-auto">
        <div className="fixed top-4 left-0 right-0 z-40 flex justify-center gap-4 px-8">
          <button
            onClick={onBack}
            className="flex items-center space-x-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium transition-colors shadow-lg"
          >
            <Plus size={20} />
            <span>Create New Practice</span>
          </button>
          <button
            onClick={onBack}
            className="flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors shadow-lg"
          >
            <BookOpen size={20} />
            <span>Saved Practices</span>
          </button>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8" style={{ marginTop: '80px' }}>
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-800 mb-2">{practice.title}</h1>
            <p className="text-gray-600">{practice.sentences.length} sentences</p>
          </div>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border-2 border-red-200 rounded-lg">
              <p className="text-red-700">{error}</p>
            </div>
          )}

          {success && (
            <div className="mb-6 p-4 bg-green-50 border-2 border-green-200 rounded-lg">
              <p className="text-green-700">{success}</p>
            </div>
          )}

          <div className="mb-6">
            <button
              onClick={() => setView('preview')}
              className="flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors"
            >
              <Play size={20} />
              <span>Preview Practice</span>
            </button>
          </div>

          <div className="mb-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <h2 className="text-xl font-bold text-gray-800 flex items-center space-x-2">
                <Users size={24} />
                <span>Assign to Students</span>
              </h2>
              {filteredUsers.length > 0 && (
                <label className="flex items-center space-x-2 cursor-pointer text-gray-700 hover:text-gray-900">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected && filteredUsers.length > 0}
                    onChange={toggleSelectAll}
                    className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className="font-medium">
                    {allFilteredSelected ? 'Deselect Filtered' : 'Select All Filtered'}
                  </span>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-gray-50 rounded-xl border border-gray-200">
              <div className="flex-1 min-w-[200px] relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search students..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <Filter size={16} className="text-gray-400 shrink-0" />
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none cursor-pointer"
                >
                  <option value="all">All Classes</option>
                  <option value="unassigned">Unassigned</option>
                  {availableClasses.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            {users.length === 0 ? (
              <div className="text-center py-8 bg-gray-50 rounded-lg">
                <p className="text-gray-600">No students found. Create student accounts first.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {(() => {
                  const groups: Record<string, User[]> = {};
                  filteredUsers.forEach(u => {
                    const className = formatClassesLabel(u);
                    if (!groups[className]) groups[className] = [];
                    groups[className].push(u);
                  });

                  const sortedClassNames = Object.keys(groups).sort((a, b) => {
                    if (a === 'Unassigned') return 1;
                    if (b === 'Unassigned') return -1;
                    return a.localeCompare(b);
                  });

                  if (sortedClassNames.length === 0) {
                    return (
                      <div className="text-center py-8 bg-gray-50 rounded-lg text-sm text-gray-500">
                        No students match the current filter.
                      </div>
                    );
                  }

                  return sortedClassNames.map(className => (
                    <div key={className} className="space-y-2">
                      <div className="flex items-center gap-2 px-2">
                        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">{className}</h3>
                        <div className="h-px bg-gray-200 flex-1" />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {groups[className]
                          .sort((a, b) => (a.class_number || 99) - (b.class_number || 99))
                          .map((u) => {
                            const isAssigned = assignments.has(u.id);
                            const isSelected = selectedUsers.has(u.id);
                            const displayName = u.display_name || u.username;

                            return (
                              <div
                                key={u.id}
                                onClick={() => toggleUserSelection(u.id)}
                                className={`flex items-center p-3 rounded-lg border-2 transition-all cursor-pointer ${isAssigned
                                  ? 'bg-green-50 border-green-300'
                                  : isSelected
                                    ? 'bg-blue-50 border-blue-300'
                                    : 'bg-gray-50 border-gray-100 hover:border-gray-200'
                                  }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleUserSelection(u.id)}
                                  className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  onClick={(e) => e.stopPropagation()}
                                />
                                <div className="flex items-center flex-1 ml-3 min-w-0">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-baseline gap-2">
                                      {u.class_number && (
                                        <span className="text-xs font-bold text-gray-400">#{u.class_number}</span>
                                      )}
                                      <p className="font-bold text-gray-800 truncate">
                                        {displayName}
                                      </p>
                                    </div>
                                    <p className="text-[10px] text-gray-400 truncate font-medium uppercase">{u.username}</p>
                                  </div>
                                  {isAssigned && (
                                    <CheckCircle size={16} className="text-green-500 shrink-0 ml-2" />
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  ));
                })()}
              </div>
            )}

            {selectedUsers.size > 0 && (
              <div className="mt-6 flex items-center justify-between p-4 bg-blue-50 border-2 border-blue-200 rounded-lg">
                <p className="text-blue-800 font-medium">
                  {selectedUsers.size} student{selectedUsers.size !== 1 ? 's' : ''} selected
                </p>
                <button
                  onClick={handleBulkAssign}
                  disabled={assigning}
                  className="flex items-center space-x-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                  {assigning ? (
                    <>
                      <span>Assigning...</span>
                    </>
                  ) : (
                    <>
                      <Users size={20} />
                      <span>Assign to Selected</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-start items-center pt-6 border-t border-gray-200">
            <button
              onClick={onBack}
              className="flex items-center space-x-2 px-6 py-3 text-gray-700 hover:bg-gray-100 rounded-lg font-medium transition-colors"
            >
              <ArrowLeft size={20} />
              <span>Back to Practices</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProofreadingAssignment;
