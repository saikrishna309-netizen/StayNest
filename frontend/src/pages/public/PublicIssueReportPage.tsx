import React, { useState } from 'react';
import { apiClient } from '../../api/client';

interface PublicIssueReportPageProps {
  propertyId: string;
  propertyName: string;
  onBackHome: () => void;
}

const CATEGORIES = [
  { label: 'Electrical', options: ['No power', 'Fan / Light', 'Switchboard', 'MCB tripping'] },
  { label: 'Plumbing', options: ['Tap / Leakage', 'Drainage', 'Low pressure', 'Geyser'] },
  { label: 'Appliances', options: ['AC', 'Refrigerator', 'Washing machine', 'TV'] },
  { label: 'Internet', options: ['No connectivity', 'Slow speed', 'Router'] },
  { label: 'Housekeeping', options: ['Room cleaning', 'Washroom', 'Garbage', 'Pest control'] },
];

export const PublicIssueReportPage: React.FC<PublicIssueReportPageProps> = ({
  propertyId,
  propertyName,
  onBackHome,
}) => {
  const [selectedCategory, setSelectedCategory] = useState(CATEGORIES[0].label);
  const [selectedOption, setSelectedOption] = useState(CATEGORIES[0].options[0]);
  const [roomNumber, setRoomNumber] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3 - photos.length);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => [...prev.slice(0, 2), reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomNumber.trim() || !description.trim()) {
      setError('Please enter your Room / Bed number and describe the issue.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await apiClient('/public/issues', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify({
          propertyId,
          propertyName,
          roomNumber: roomNumber.trim(),
          issueCategory: selectedCategory,
          selectedOption,
          description: description.trim(),
          priority,
          photosJson: JSON.stringify(photos),
        }),
      });
      setSubmitted(true);
    } catch (err: any) {
      setError(err?.message || 'Could not submit issue. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-lg mx-auto w-full px-4 py-12">
        <div className="bg-white rounded-3xl border border-orange-200 p-8 text-center shadow-sm">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-4 text-emerald-600 text-2xl">
            <i className="fa-solid fa-check"></i>
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Issue Reported!</h2>
          <p className="text-xs text-slate-600 mt-2">
            Your complaint for <strong>{propertyName}</strong> (Room {roomNumber}) has been sent directly to the PG Owner.
          </p>
          <button
            onClick={() => {
              setSubmitted(false);
              setDescription('');
              setPhotos([]);
            }}
            className="mt-6 w-full py-3 rounded-xl bg-orange-600 text-white text-xs font-extrabold hover:bg-orange-700 transition"
          >
            Report Another Issue
          </button>
          <button
            onClick={onBackHome}
            className="mt-3 w-full py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 transition"
          >
            Explore StayNests PGs
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto w-full px-4 py-8">
      <div className="bg-white rounded-3xl border border-orange-200 p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between border-b border-orange-100 pb-4 mb-5">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-orange-600">StayNests Quick Support</span>
            <h1 className="text-lg font-extrabold text-slate-900 mt-0.5">Log Maintenance Issue</h1>
            <p className="text-xs text-slate-500">{propertyName}</p>
          </div>
          <img src="/logo.png" alt="StayNests" className="h-9 object-contain" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Issue Category</label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  type="button"
                  key={cat.label}
                  onClick={() => {
                    setSelectedCategory(cat.label);
                    setSelectedOption(cat.options[0]);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    selectedCategory === cat.label
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Specific Issue</label>
            <div className="flex flex-wrap gap-2">
              {(CATEGORIES.find((c) => c.label === selectedCategory)?.options || []).map((opt) => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => setSelectedOption(opt)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                    selectedOption === opt
                      ? 'bg-orange-50 text-orange-700 border-orange-400'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Room / Bed / Area *</label>
            <input
              type="text"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="e.g. Room 201 - Bed A"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Describe the Issue *</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what needs fixing..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Priority</label>
            <div className="grid grid-cols-3 gap-2">
              {(['Low', 'Medium', 'High'] as const).map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPriority(p)}
                  className={`py-2 rounded-xl text-xs font-bold border transition ${
                    priority === p
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Add Photos (Optional, up to 3)</label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoChange}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-orange-50 file:text-orange-700"
            />
            {photos.length > 0 && (
              <div className="flex gap-2 mt-2">
                {photos.map((ph, idx) => (
                  <img key={idx} src={ph} alt="Issue" className="w-16 h-16 rounded-xl object-cover border border-slate-200" />
                ))}
              </div>
            )}
          </div>

          {error && <p className="text-xs font-bold text-rose-600">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold transition disabled:opacity-60"
          >
            {submitting ? 'Submitting Issue...' : 'Submit Maintenance Issue'}
          </button>
        </form>
      </div>
    </div>
  );
};
