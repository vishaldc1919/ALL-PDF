import { useEffect, useRef, useState } from 'react';
import { Dismiss16Regular } from '@fluentui/react-icons';
import { useAppStore } from '../../store/StoreContext';

export function SignModal() {
  const { state, activeDocument, dispatch } = useAppStore();
  const [tab, setTab] = useState<'draw' | 'type' | 'image'>('draw');
  const [typedName, setTypedName] = useState('');
  const [inkColor, setInkColor] = useState('#1E2028');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [hasStroke, setHasStroke] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (state.activeModal !== 'sign') return;
    setTypedName('');
    setImagePreview(null);
    setHasStroke(false);
  }, [state.activeModal]);

  if (state.activeModal !== 'sign' || !activeDocument) return null;

  const close = () => dispatch({ type: 'SET_ACTIVE_MODAL', modal: null });

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    drawingRef.current = true;
    canvas.setPointerCapture(e.pointerId);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseSignature = () => {
    let dataUrl = '';
    if (tab === 'draw') {
      if (!canvasRef.current || !hasStroke) return;
      dataUrl = canvasRef.current.toDataURL('image/png');
    } else if (tab === 'type') {
      if (!typedName.trim()) return;
      const off = document.createElement('canvas');
      off.width = 520;
      off.height = 160;
      const ctx = off.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, off.width, off.height);
      ctx.fillStyle = inkColor;
      ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(typedName.trim(), off.width / 2, off.height / 2);
      dataUrl = off.toDataURL('image/png');
    } else {
      if (!imagePreview) return;
      dataUrl = imagePreview;
    }

    dispatch({ type: 'SET_PENDING_SIGNATURE', id: activeDocument.id, dataUrl });
    close();
  };

  const canConfirm =
    (tab === 'draw' && hasStroke) ||
    (tab === 'type' && typedName.trim().length > 0) ||
    (tab === 'image' && Boolean(imagePreview));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sign-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-full max-w-[520px] rounded border border-[#C6CBD6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E7EE] px-4 py-3">
          <h2 id="sign-modal-title" className="text-[14px] font-semibold text-[#1E2028]">
            Create signature
          </h2>
          <button
            type="button"
            aria-label="Close sign dialog"
            onClick={close}
            className="flex h-6 w-6 items-center justify-center rounded text-[#53596B] hover:bg-[#ECEDF2]"
          >
            <Dismiss16Regular className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12.5px]">
          <p className="rounded border border-[#D6D9E2] bg-[#F8F9FB] px-3 py-2 text-[11.5px] text-[#53596B]">
            This adds a <strong className="text-[#1E2028]">visual signature image</strong>, not a
            certificate-based digital signature.
          </p>

          <div className="flex gap-1 border-b border-[#E5E7EE]">
            {(['draw', 'type', 'image'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTab(mode)}
                className={`px-3 py-1.5 text-[12.5px] font-medium capitalize border-b-2 transition-colors ${
                  tab === mode
                    ? 'border-[#3F51B5] text-[#3F51B5]'
                    : 'border-transparent text-[#53596B] hover:text-[#1E2028]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {tab === 'draw' && (
            <div className="space-y-2">
              <canvas
                ref={canvasRef}
                width={480}
                height={150}
                onPointerDown={startDraw}
                onPointerMove={moveDraw}
                onPointerUp={endDraw}
                onPointerCancel={endDraw}
                className="w-full touch-none cursor-crosshair rounded border border-[#C6CBD6] bg-white"
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11.5px] text-[#53596B]">Ink:</span>
                  {['#1E2028', '#1D4ED8', '#3F51B5'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Ink ${c}`}
                      onClick={() => setInkColor(c)}
                      style={{ backgroundColor: c }}
                      className={`h-4.5 w-4.5 rounded-full border ${
                        inkColor === c ? 'ring-2 ring-[#3F51B5]/50 border-white' : 'border-black/20'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="text-[12px] text-[#53596B] hover:text-[#1E2028] hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {tab === 'type' && (
            <div className="space-y-2.5">
              <input
                type="text"
                placeholder="Type your full name"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                className="h-8 w-full rounded border border-[#C6CBD6] px-2.5 text-[13px]"
              />
              <div className="flex h-[110px] items-center justify-center rounded border border-[#D6D9E2] bg-[#F8F9FB] px-4">
                <span
                  style={{ color: inkColor, fontFamily: 'Georgia, "Times New Roman", serif' }}
                  className="text-[38px] italic"
                >
                  {typedName || 'Your Signature'}
                </span>
              </div>
            </div>
          )}

          {tab === 'image' && (
            <div className="space-y-2.5">
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImageUpload(f);
                }}
                className="block w-full text-[12px] text-[#53596B] file:mr-3 file:rounded file:border file:border-[#C6CBD6] file:bg-[#F4F5F8] file:px-3 file:py-1 file:text-[12px] file:font-medium file:text-[#1E2028]"
              />
              {imagePreview && (
                <div className="flex h-[120px] items-center justify-center rounded border border-[#D6D9E2] bg-[#F8F9FB] p-2">
                  <img
                    src={imagePreview}
                    alt="Signature preview"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              )}
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 pt-1 text-[12px] text-[#1E2028]">
            <input
              type="checkbox"
              checked={activeDocument.flattenOnSave}
              onChange={(e) =>
                dispatch({
                  type: 'SET_FLATTEN_ON_SAVE',
                  id: activeDocument.id,
                  flatten: e.target.checked,
                })
              }
              className="h-4 w-4 accent-[#3F51B5]"
            />
            <span>Flatten form fields on Save</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E5E7EE] px-4 py-2.5">
          <button
            type="button"
            onClick={close}
            className="h-8 rounded border border-[#C6CBD6] bg-white px-3 text-[12.5px] font-medium text-[#1E2028] hover:bg-[#F4F5F8]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={handleUseSignature}
            className="h-8 rounded bg-[#3F51B5] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#354499] disabled:opacity-50"
          >
            Place signature
          </button>
        </div>
      </div>
    </div>
  );
}
