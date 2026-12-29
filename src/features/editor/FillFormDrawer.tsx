import { useEffect, useState } from 'react';
import { useAppStore } from '../../store/StoreContext';
import type { DocumentTabState } from '../../store/types';
import { getPdfSession } from '../pdf-core/pdfService';
import { inspectPdfFormFields, type DetectedFormField } from './pdfSaveService';

export function FillFormDrawer({ doc }: { doc: DocumentTabState }) {
  const { dispatch } = useAppStore();
  const [fields, setFields] = useState<DetectedFormField[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const session = getPdfSession(doc.id);
      if (!session) {
        setFields([]);
        setLoading(false);
        return;
      }
      try {
        const detected = await inspectPdfFormFields(session.bytes);
        if (!cancelled) setFields(detected);
      } catch {
        if (!cancelled) setFields([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [doc.id, doc.fileSize]);

  return (
    <div className="folio-scroll flex-1 overflow-y-auto p-2.5 text-[12px]">
      <div className="mb-3 rounded border border-[#D6D9E2] bg-[#F8F9FB] p-2.5 text-[11.5px] leading-relaxed text-[#53596B]">
        <p className="font-semibold text-[#1E2028]">Visual signature only</p>
        <p className="mt-0.5">
          Signatures added in VISHALDC_PDFE are visual images placed on the page — not certificate-based
          digital signatures.
        </p>
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_ACTIVE_MODAL', modal: 'sign' })}
          className="mt-2 h-7 w-full rounded bg-[#3F51B5] px-2.5 text-[12px] font-medium text-white hover:bg-[#354499]"
        >
          Create & place signature
        </button>
      </div>

      <label className="mb-3 flex cursor-pointer items-center gap-2 rounded border border-[#E5E7EE] bg-white px-2.5 py-2 text-[11.5px] text-[#1E2028]">
        <input
          type="checkbox"
          checked={doc.flattenOnSave}
          onChange={(e) =>
            dispatch({ type: 'SET_FLATTEN_ON_SAVE', id: doc.id, flatten: e.target.checked })
          }
          className="h-3.5 w-3.5 accent-[#3F51B5]"
        />
        <span>Flatten form fields on Save</span>
      </label>

      <h3 className="mb-1.5 text-[11.5px] font-semibold text-[#53596B]">
        Form fields ({fields.length})
      </h3>

      {loading ? (
        <p className="py-2 text-[#6C7387]">Scanning form fields…</p>
      ) : fields.length === 0 ? (
        <p className="py-2 text-[#6C7387]">
          This PDF has no interactive form fields. You can still place text or a visual signature
          anywhere on a page.
        </p>
      ) : (
        <div className="space-y-2.5">
          {fields.map((field) => {
            const currentValue =
              field.name in doc.formValues ? doc.formValues[field.name] : field.value;
            return (
              <div key={field.name} className="space-y-1">
                <label className="block truncate text-[11.5px] font-medium text-[#1E2028]" title={field.name}>
                  {field.name}
                </label>
                {field.type === 'checkbox' ? (
                  <label className="flex items-center gap-2 text-[12px] text-[#53596B]">
                    <input
                      type="checkbox"
                      disabled={field.readOnly}
                      checked={Boolean(currentValue)}
                      onChange={(e) =>
                        dispatch({
                          type: 'SET_FORM_VALUE',
                          id: doc.id,
                          fieldName: field.name,
                          value: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#3F51B5]"
                    />
                    <span>{currentValue ? 'Checked' : 'Unchecked'}</span>
                  </label>
                ) : field.type === 'dropdown' || field.type === 'radio' ? (
                  <select
                    disabled={field.readOnly}
                    value={typeof currentValue === 'string' ? currentValue : ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_FORM_VALUE',
                        id: doc.id,
                        fieldName: field.name,
                        value: e.target.value,
                      })
                    }
                    className="h-7 w-full rounded border border-[#C6CBD6] bg-white px-2 text-[12px] text-[#1E2028]"
                  >
                    <option value="">Select…</option>
                    {field.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'text' ? (
                  <input
                    type="text"
                    disabled={field.readOnly}
                    value={typeof currentValue === 'string' ? currentValue : ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_FORM_VALUE',
                        id: doc.id,
                        fieldName: field.name,
                        value: e.target.value,
                      })
                    }
                    className="h-7 w-full rounded border border-[#C6CBD6] bg-white px-2 text-[12px] text-[#1E2028]"
                  />
                ) : (
                  <p className="text-[11px] text-[#6C7387]">Unsupported field type ({field.type}).</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
