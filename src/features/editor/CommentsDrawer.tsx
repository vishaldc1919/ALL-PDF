import { Delete20Regular } from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';
import type { DocumentTabState } from '../../store/types';

export function CommentsDrawer({ doc }: { doc: DocumentTabState }) {
  const { dispatch } = useAppStore();

  const items = doc.annotations;

  return (
    <div className="folio-scroll flex-1 overflow-y-auto p-2">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-[11.5px] text-[#6C7387] tabular-nums">
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
        <button
          type="button"
          onClick={() =>
            dispatch({ type: 'SET_EDITOR_SUB_TOOL', id: doc.id, tool: 'highlight' })
          }
          className="text-[11.5px] font-medium text-[#3F51B5] hover:underline"
        >
          + Add comment
        </button>
      </div>

      {items.length === 0 ? (
        <p className="px-2 py-4 text-[12px] text-[#6C7387]">
          No comments or highlights yet. Pick Comment or Highlight in the toolbar to mark up pages.
          Changes are saved as standard PDF annotations.
        </p>
      ) : (
        <ul className="flex flex-col gap-2" role="list">
          {items.map((ann) => {
            const selected = doc.selectedOverlayId === ann.id;
            return (
              <li
                key={ann.id}
                className={`rounded border p-2 text-[12px] ${
                  selected
                    ? 'border-[#3F51B5] bg-[#ECEFFA]/50'
                    : 'border-[#E5E7EE] bg-[#F8F9FB]'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({
                        type: 'REQUEST_JUMP_TO_PAGE',
                        id: doc.id,
                        page: ann.pageNumber,
                      });
                      dispatch({ type: 'SELECT_OVERLAY', id: doc.id, overlayId: ann.id });
                    }}
                    className="flex min-w-0 items-center gap-1.5 font-medium text-[#1E2028] hover:text-[#3F51B5]"
                  >
                    <span
                      style={{ backgroundColor: ann.color }}
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                    />
                    <span className="capitalize truncate">{ann.kind}</span>
                    <span className="shrink-0 text-[11px] font-normal text-[#6C7387] tabular-nums">
                      · p.{ann.pageNumber}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${ann.kind} on page ${ann.pageNumber}`}
                    onClick={() =>
                      dispatch({
                        type: 'DELETE_ANNOTATION',
                        id: doc.id,
                        annotationId: ann.id,
                      })
                    }
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#6C7387] hover:bg-[#FEE4E2] hover:text-[#B42318]"
                  >
                    <Delete20Regular className="h-3.5 w-3.5" />
                  </button>
                </div>

                <textarea
                  aria-label={`Note for ${ann.kind} on page ${ann.pageNumber}`}
                  placeholder="Optional comment note…"
                  value={ann.text}
                  onChange={(e) =>
                    dispatch({
                      type: 'UPDATE_ANNOTATION',
                      id: doc.id,
                      annotationId: ann.id,
                      patch: { text: e.target.value },
                    })
                  }
                  rows={2}
                  className="w-full resize-none rounded border border-[#D6D9E2] bg-white px-2 py-1 text-[11.5px] text-[#1E2028] placeholder:text-[#8F96A8]"
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
