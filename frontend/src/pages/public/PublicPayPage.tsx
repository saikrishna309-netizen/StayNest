import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../api/client';

interface LatestProof {
  id: string;
  utrNumber: string;
  payerUpiApp: string;
  tenantNote?: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  rejectionReason?: string | null;
  receiptNumber?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
}

interface PublicPayData {
  token: string;
  upiUri: string;
  upiId: string;
  ownerName: string;
  propertyName: string;
  tenantName: string;
  roomLabel: string;
  billingMonth: string;
  amountPaise: number;
  amountRupees: number;
  breakdown?: string;
  status: string;
  latestProof?: LatestProof | null;
}

interface PublicPayPageProps {
  token: string;
  onBackHome: () => void;
}

const UPI_APPS = ['PhonePe', 'Google Pay', 'Paytm', 'BHIM', 'Other UPI'] as const;

const compressImageFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result || ''));
      img.onload = () => {
        try {
          const maxDim = 960;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result || ''));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } catch {
          resolve(String(reader.result || ''));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });

export const PublicPayPage: React.FC<PublicPayPageProps> = ({ token, onBackHome }) => {
  const [data, setData] = useState<PublicPayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [copiedKey, setCopiedKey] = useState<'upi' | 'amt' | null>(null);
  const [showQr, setShowQr] = useState(true);

  const [payerUpiApp, setPayerUpiApp] = useState<string>('PhonePe');
  const [utrNumber, setUtrNumber] = useState('');
  const [tenantNote, setTenantNote] = useState('');
  const [screenshotData, setScreenshotData] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const fetchPayDetails = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setLoadError('');
    }
    try {
      const res = await apiClient<PublicPayData>(`/public/pay/${encodeURIComponent(token)}`, {
        timeoutMs: 30000,
      });
      setData(res);
    } catch (err: any) {
      if (!silent) {
        setLoadError(err?.message || 'Payment link not found or expired.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchPayDetails(false);
  }, [fetchPayDetails]);

  useEffect(() => {
    if (data?.latestProof?.status !== 'PENDING_APPROVAL') return;
    const interval = setInterval(() => {
      fetchPayDetails(true);
    }, 12000);
    return () => clearInterval(interval);
  }, [data?.latestProof?.status, fetchPayDetails]);

  const handleCopy = async (text: string, which: 'upi' | 'amt') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(which);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Fallback
    }
  };

  const openUpiIntent = (schemePrefix: string) => {
    if (!data?.upiUri) return;
    const queryPart = data.upiUri.replace(/^upi:\/\/pay\?/, '');
    const targetUrl = `${schemePrefix}${queryPart}`;
    window.location.href = targetUrl;
  };

  const handleScreenshotChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setScreenshotData(compressed);
    } catch {
      setSubmitError('Unable to read image. Please try another screenshot.');
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUtr = utrNumber.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Za-z0-9]{6,35}$/.test(cleanedUtr)) {
      setSubmitError('Enter your valid 12-digit UPI Ref / UTR number (6–35 letters/numbers).');
      return;
    }
    setSubmitError('');
    setSubmitting(true);
    try {
      await apiClient(`/public/pay/${encodeURIComponent(token)}/proof`, {
        method: 'POST',
        timeoutMs: 30000,
        body: JSON.stringify({
          utrNumber: cleanedUtr,
          payerUpiApp,
          tenantNote: tenantNote.trim(),
          screenshotData: screenshotData || undefined,
        }),
      });
      await fetchPayDetails(true);
    } catch (err: any) {
      setSubmitError(err?.message || 'Could not submit payment proof. Please check your UTR and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-lg mx-auto w-full px-4 py-12">
        <div className="bg-white rounded-3xl border border-[#EAE6DF] p-8 shadow-sm text-center">
          <div className="w-12 h-12 rounded-full border-4 border-orange-100 border-t-orange-600 animate-spin mx-auto mb-4" />
          <p className="text-sm font-bold text-slate-800">Loading StayNests Pay...</p>
          <p className="text-xs text-slate-500 mt-1">Fetching verified rent bill details</p>
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="max-w-lg mx-auto w-full px-4 py-12">
        <div className="bg-white rounded-3xl border border-red-200 p-8 shadow-sm text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4 text-2xl font-black">
            !
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Payment Link Unavailable</h2>
          <p className="text-sm text-slate-600 mt-2">
            {loadError || 'This payment link is invalid or expired. Please ask your PG manager for a fresh link.'}
          </p>
          <button
            onClick={onBackHome}
            className="mt-6 w-full py-3 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition"
          >
            Explore PGs on StayNests
          </button>
        </div>
      </div>
    );
  }

  const latestProof = data.latestProof;
  const isPaid = data.status === 'PAID' || latestProof?.status === 'APPROVED';
  const isPendingApproval = !isPaid && latestProof?.status === 'PENDING_APPROVAL';
  const isRejected = !isPaid && latestProof?.status === 'REJECTED';
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(data.upiUri)}`;

  return (
    <div className="max-w-lg mx-auto w-full px-4 py-6 sm:py-10 space-y-4">
      {/* Top PG Rent Summary Card */}
      <div className="bg-white rounded-3xl border border-[#EAE6DF] shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-4 text-white flex items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              0% Extra Fee • Direct to Owner
            </span>
            <h1 className="text-lg font-extrabold mt-0.5 leading-snug">{data.propertyName}</h1>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-300">Total Due</p>
            <p className="text-2xl font-black text-white tabular-nums">
              ₹{Number(data.amountRupees || 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="p-5 space-y-2.5 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-slate-500">Resident</span>
            <span className="font-bold text-slate-900 text-right">{data.tenantName}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-500">Stay Details</span>
            <span className="font-semibold text-slate-800 text-right">
              {data.roomLabel} • {data.billingMonth}
            </span>
          </div>
          {data.breakdown ? (
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Breakdown</span>
              <span className="font-medium text-slate-700 text-right">{data.breakdown}</span>
            </div>
          ) : null}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Owner UPI ID</p>
              <p className="font-bold text-slate-900 text-sm break-all">{data.upiId}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy(data.upiId, 'upi')}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
              >
                {copiedKey === 'upi' ? 'Copied ✓' : 'Copy UPI'}
              </button>
              <button
                type="button"
                onClick={() => handleCopy(String(data.amountRupees), 'amt')}
                className="px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold transition"
              >
                {copiedKey === 'amt' ? 'Copied ✓' : 'Copy ₹'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* State 1: Verified Paid Receipt */}
      {isPaid && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-6 text-center shadow-sm space-y-3">
          <div className="w-14 h-14 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto text-2xl font-black">
            ✓
          </div>
          <h2 className="text-xl font-extrabold text-emerald-950">Rent Payment Verified!</h2>
          <p className="text-xs text-emerald-800">
            Your PG owner has confirmed receipt of ₹{Number(data.amountRupees || 0).toLocaleString('en-IN')}.
          </p>
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 text-left text-xs space-y-2 mt-2">
            {latestProof?.receiptNumber ? (
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt No</span>
                <span className="font-extrabold text-slate-900">{latestProof.receiptNumber}</span>
              </div>
            ) : null}
            {latestProof?.utrNumber ? (
              <div className="flex justify-between">
                <span className="text-slate-500">UPI Ref / UTR</span>
                <span className="font-bold text-slate-900">{latestProof.utrNumber}</span>
              </div>
            ) : null}
            {latestProof?.payerUpiApp ? (
              <div className="flex justify-between">
                <span className="text-slate-500">Paid via</span>
                <span className="font-semibold text-slate-800">{latestProof.payerUpiApp}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-slate-500">Gateway Fee</span>
              <span className="font-bold text-emerald-700">₹0</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition"
          >
            Print / Save Receipt
          </button>
        </div>
      )}

      {/* State 2: Waiting for Owner Check */}
      {isPendingApproval && latestProof && (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-6 shadow-sm space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center text-lg font-black shrink-0">
              ⏳
            </div>
            <div>
              <h2 className="text-base font-extrabold text-amber-950">Proof Submitted — Awaiting Owner Check</h2>
              <p className="text-xs text-amber-800 mt-1">
                We sent your payment reference to {data.ownerName}. Once confirmed in their UPI app, your receipt appears here automatically.
              </p>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-amber-200 p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Submitted UTR</span>
              <span className="font-extrabold text-slate-900">{latestProof.utrNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Payment App</span>
              <span className="font-semibold text-slate-800">{latestProof.payerUpiApp}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchPayDetails(false)}
            className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold transition"
          >
            Refresh Verification Status
          </button>
        </div>
      )}

      {/* Rejection Notice */}
      {isRejected && latestProof && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-900 space-y-1">
          <p className="font-extrabold">Previous Proof Not Confirmed (UTR: {latestProof.utrNumber})</p>
          <p>{latestProof.rejectionReason || 'Owner could not locate this credit yet. Please check your UTR and resubmit below.'}</p>
        </div>
      )}

      {/* Step 1 & Step 2 Forms when Active or Rejected */}
      {!isPaid && !isPendingApproval && (
        <>
          {/* Step 1: Pay via UPI App or QR */}
          <div className="bg-white rounded-3xl border border-[#EAE6DF] p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-600">Step 1</span>
                <h2 className="text-base font-extrabold text-slate-900">Pay via PhonePe / GPay / Paytm</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                className="text-xs font-bold text-orange-600 hover:text-orange-700"
              >
                {showQr ? 'Hide QR' : 'Show QR'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => openUpiIntent('phonepe://pay?')}
                className="py-2.5 px-3 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-extrabold transition"
              >
                Open PhonePe
              </button>
              <button
                type="button"
                onClick={() => openUpiIntent('tez://upi/pay?')}
                className="py-2.5 px-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-extrabold transition"
              >
                Open Google Pay
              </button>
              <button
                type="button"
                onClick={() => openUpiIntent('paytmmp://pay?')}
                className="py-2.5 px-3 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-extrabold transition"
              >
                Open Paytm
              </button>
              <button
                type="button"
                onClick={() => openUpiIntent('upi://pay?')}
                className="py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900 text-xs font-extrabold transition"
              >
                Any UPI App
              </button>
            </div>

            {showQr && (
              <div className="bg-[#FAF9F6] border border-[#EAE6DF] rounded-2xl p-4 flex flex-col items-center text-center">
                <img
                  src={qrImgUrl}
                  alt="UPI QR Code"
                  className="w-44 h-44 rounded-xl bg-white p-2 border border-slate-200"
                />
                <p className="text-xs font-bold text-slate-800 mt-2.5">
                  Scan QR in any UPI app or pay {data.upiId}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Note: If your phone restricts links above ₹2,000, simply scan the QR from Gallery or copy UPI ID above.
                </p>
              </div>
            )}
          </div>

          {/* Step 2: Enter UTR / Ref Number */}
          <form onSubmit={handleSubmitProof} className="bg-white rounded-3xl border border-[#EAE6DF] p-5 shadow-sm space-y-4">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600">Step 2</span>
              <h2 className="text-base font-extrabold text-slate-900">Enter 12-Digit UTR / UPI Ref No.</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                After paying ₹{Number(data.amountRupees || 0).toLocaleString('en-IN')}, copy the UTR / UPI Ref number from your app so your rent marks Paid.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Which app did you pay with?</label>
              <div className="flex flex-wrap gap-1.5">
                {UPI_APPS.map((app) => (
                  <button
                    key={app}
                    type="button"
                    onClick={() => setPayerUpiApp(app)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      payerUpiApp === app
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {app}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                UPI Transaction Ref / UTR Number *
              </label>
              <input
                type="text"
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="e.g. 435112345678"
                maxLength={35}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-orange-500 focus:outline-none text-sm font-bold tracking-wide text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Payment Screenshot (Optional)
              </label>
              <label className="flex items-center justify-center w-full py-3 px-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-bold text-slate-700 transition">
                <span>{screenshotData ? 'Change Screenshot Image' : 'Upload Payment Screenshot'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleScreenshotChange}
                  className="hidden"
                />
              </label>
              {screenshotData ? (
                <div className="mt-2 flex items-center gap-3 bg-slate-50 p-2 rounded-xl border border-slate-200">
                  <img src={screenshotData} alt="Uploaded proof" className="w-14 h-14 object-cover rounded-lg" />
                  <div className="flex-1 text-xs text-slate-600 font-medium">Screenshot ready to send</div>
                  <button
                    type="button"
                    onClick={() => setScreenshotData('')}
                    className="text-xs font-bold text-red-600 px-2 py-1"
                  >
                    Remove
                  </button>
                </div>
              ) : null}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Note for PG Owner (Optional)</label>
              <input
                type="text"
                value={tenantNote}
                onChange={(e) => setTenantNote(e.target.value)}
                placeholder="e.g. Paid from family account"
                maxLength={160}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:border-orange-500 focus:outline-none text-xs text-slate-800"
              />
            </div>

            {submitError ? (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                {submitError}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition"
            >
              {submitting ? 'Submitting Proof...' : 'Submit Payment Proof ✓'}
            </button>
          </form>
        </>
      )}
    </div>
  );
};
