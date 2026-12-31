import React from 'react';
import { Plus } from 'lucide-react';
import type { NavSection } from '../types';
import type { UiStrings } from '../i18n/labels';

interface TopBarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onNewMeeting: () => void;
  strings: UiStrings;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onSelectSection,
  onNewMeeting,
  strings,
}) => {
  const navItems: Array<{ id: NavSection; label: string }> = [
    { id: 'workspace', label: strings.navWorkspace },
    { id: 'library', label: strings.navLibrary },
    { id: 'settings', label: strings.navSettings },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 bg-surface/95 backdrop-blur-md border-b border-line">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('workspace')}
          className="text-base sm:text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer"
        >
          Nād.local
        </button>

        {/* Zone 2: 4 concise single-line text links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-brand"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewMeeting}
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{strings.newMeeting}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
