import React from 'react';
import { Plus, BookOpen } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface MemorizationTopNavProps {
  onCreateNew: () => void;
  onViewSaved: () => void;
  currentView?: 'create' | 'saved';
}

const MemorizationTopNav: React.FC<MemorizationTopNavProps> = ({ onCreateNew, onViewSaved, currentView = 'create' }) => {
  const { isAdmin } = useAuth();

  return (
    <div className="fixed top-0 left-0 md:left-64 right-0 z-40 bg-white border-b-2 border-gray-200 shadow-md">
      <div className="flex justify-center gap-4 px-4 py-3 md:px-8 md:py-4">
        {isAdmin && (
          <button
            onClick={onCreateNew}
            data-ui="BTN-CREATE-NEW"
            className={`flex items-center space-x-2 px-6 py-3 rounded-lg font-medium transition-colors shadow-lg ${currentView === 'create'
              ? 'bg-green-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
          >
            <Plus size={20} />
            <span>Create New</span>
          </button>
        )}
        <button
          onClick={onViewSaved}
          data-ui="BTN-VIEW-SAVED"
          className={`flex items-center space-x-2 px-6 py-3 rounded-lg font-medium transition-colors shadow-lg ${currentView === 'saved'
            ? 'bg-blue-600 text-white'
            : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
        >
          <BookOpen size={20} />
          <span>Saved</span>
        </button>
      </div>
    </div>
  );
};

export default MemorizationTopNav;
