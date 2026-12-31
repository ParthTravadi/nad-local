import React from 'react';
import { FolderSearch, Mic, Settings } from 'lucide-react';
import type { NavSection } from '../types';
import type { UiStrings } from '../i18n/labels';

interface MobileNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  strings: UiStrings;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeSection,
  onSelectSection,
  strings,
}) => {
  const items: Array<{ id: NavSection; label: string; Icon: React.FC<{ className?: string }> }> = [
    { id: 'workspace', label: strings.navWorkspace, Icon: Mic },
    { id: 'library', label: strings.navLibrary, Icon: FolderSearch },
    { id: 'settings', label: strings.navSettings, Icon: Settings },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 grid grid-cols-3 border-t border-line bg-surface/95 backdrop-blur-md md:hidden pb-safe"
    >
      {items.map(({ id, label, Icon }) => {
        const active = activeSection === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectSection(id)}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors ${
              active ? 'text-brand' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-full">{label}</span>
          </button>
        );
      })}
    </nav>
  );
};
