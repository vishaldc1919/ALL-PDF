import { useCallback } from 'react';
import type { OpenedFile } from '../../platform/types';
import { platformService, readDroppedFiles } from '../../platform/browserPlatform';
import { useAppStore } from '../../store/StoreContext';
import { sanitizeFilename, validatePdfBytes } from './pdfValidation';
import { destroyPdfSession, startLoadingPdf } from './pdfService';

export function useDocumentOpener() {
  const { dispatch } = useAppStore();

  const openParsedFiles = useCallback(
    (files: OpenedFile[]) => {
      for (const file of files) {
        const safeName = sanitizeFilename(file.name);
        dispatch({
          type: 'OPEN_DOCUMENT_TAB',
          id: file.id,
          name: safeName,
          fileSize: file.size,
        });

        const check = validatePdfBytes(file.bytes, safeName);
        if (!check.valid) {
          dispatch({
            type: 'DOCUMENT_ERROR',
            id: file.id,
            message: check.message ?? `"${safeName}" could not be opened as a PDF.`,
          });
          continue;
        }

        startLoadingPdf(file.id, safeName, file.bytes, {
          onPasswordRequired: (incorrect) => {
            dispatch({
              type: 'DOCUMENT_PASSWORD_REQUIRED',
              id: file.id,
              incorrect,
            });
          },
          onReady: (numPages, pageDimensions) => {
            dispatch({
              type: 'DOCUMENT_READY',
              id: file.id,
              numPages,
              pageDimensions,
            });
          },
          onError: (message) => {
            dispatch({
              type: 'DOCUMENT_ERROR',
              id: file.id,
              message,
            });
          },
          onOutline: (outline) => {
            dispatch({
              type: 'SET_OUTLINE',
              id: file.id,
              outline,
            });
          },
          onAttachments: (attachments) => {
            dispatch({
              type: 'SET_ATTACHMENTS',
              id: file.id,
              attachments,
            });
          },
        });
      }
    },
    [dispatch]
  );

  const openViaDialog = useCallback(async () => {
    const files = await platformService.openFiles();
    if (files.length > 0) {
      openParsedFiles(files);
    }
  }, [openParsedFiles]);

  const openDroppedFileList = useCallback(
    async (fileList: FileList | File[]) => {
      const files = await readDroppedFiles(fileList);
      if (files.length > 0) {
        openParsedFiles(files);
      }
    },
    [openParsedFiles]
  );

  const closeDocument = useCallback(
    (id: string) => {
      destroyPdfSession(id);
      dispatch({ type: 'CLOSE_DOCUMENT_TAB', id });
    },
    [dispatch]
  );

  return { openViaDialog, openDroppedFileList, closeDocument, openParsedFiles };
}
