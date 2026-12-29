import {
  Attach20Regular,
  Bookmark20Regular,
  Comment20Regular,
  Form20Regular,
  PanelLeft20Regular,
} from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import type { LeftRailTab } from '../../store/types';

export function LeftRail() {
  const { state, activeDocument, dispatch } = useAppStore();
  const isReady = activeDocument?.status === 'ready';

  const items: Array<{
    id: Exclude<LeftRailTab, null>;
    label: string;
    Icon: typeof PanelLeft20Regular;
  }> = [
    { id: 'thumbnails', label: 'Thumbnails', Icon: PanelLeft20Regular },
    { id: 'bookmarks', label: 'Bookmarks', Icon: Bookmark20Regular },
    { id: 'attachments', label: 'Attachments', Icon: Attach20Regular },
    { id: 'comments', label: 'Comments', Icon: Comment20Regular },
    { id: 'forms', label: 'Fill & Sign Forms', Icon: Form20Regular },
  ];

  return (
    <nav
      aria-label="Document panels"
      className="no-print flex w-11 shrink-0 flex-col items-center gap-1 border-r border-[#D6D9E2] bg-[#F8F9FB] py-2"
    >
      {items.map(({ id, label, Icon }) => {
        const active = isReady && state.leftRailTab === id;
        return (
          <button
            key={id}
            type="button"
            disabled={!isReady}
            aria-label={label}
            aria-pressed={active}
            title={
              isReady
                ? label
                : activeDocument?.status === 'password-required'
                ? `${label} (unlock PDF first)`
                : `${label} (open a PDF first)`
            }
            onClick={() => dispatch({ type: 'SET_LEFT_RAIL_TAB', tab: id })}
            className={`relative flex h-8 w-8 items-center justify-center rounded transition-colors ${
              !isReady
                ? 'cursor-not-allowed text-[#A8AEBD]'
                : active
                ? 'bg-[#ECEFFA] text-[#3F51B5]'
                : 'text-[#53596B] hover:bg-[#ECEDF2] hover:text-[#1E2028]'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
          </button>
        );
      })}
    </nav>
  );
}
