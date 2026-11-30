import React, { useState } from 'react';
import {
  ArrowRight,
  Edit3,
  Mic,
  Plus,
  Settings,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { createBusiness, deleteBusinessCascade, updateBusinessDetails } from '../lib/firestoreService';
import type { Business } from '../types';
import { BrandLogo, BUSINESS_ICONS, BusinessIcon } from './BrandLogo';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/types';

interface HomePageProps {
  uid: string;
  businesses: Business[];
  loading: boolean;
  isListening: boolean;
  isProcessingVoice: boolean;
  onVoiceClick: () => void;
  onOpenBusiness: (business: Business) => void;
  onOpenSettings: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const CATEGORY_KEYS: Array<{ value: string; key: TranslationKey }> = [
  { value: 'Retail', key: 'catRetail' },
  { value: 'Manufacturing', key: 'catManufacturing' },
  { value: 'Wholesale', key: 'catWholesale' },
  { value: 'Grocery', key: 'catGrocery' },
  { value: 'Services', key: 'catServices' },
  { value: 'Agriculture', key: 'catAgriculture' },
  { value: 'Food & Beverage', key: 'catFood' },
  { value: 'Other', key: 'catOther' },
];

const ICON_KEY_MAP: Record<string, TranslationKey> = {
  store: 'iconStore',
  water: 'iconWater',
  factory: 'iconFactory',
  grocery: 'iconGrocery',
  food: 'iconFood',
  farm: 'iconFarm',
  transport: 'iconTransport',
  service: 'iconService',
};

export function HomePage({
  uid,
  businesses,
  loading,
  isListening,
  isProcessingVoice,
  onVoiceClick,
  onOpenBusiness,
  onOpenSettings,
  onToast,
}: HomePageProps) {
  const { t, languageMeta } = useI18n();

  const [showModal, setShowModal] = useState(false);
  const [editingBiz, setEditingBiz] = useState<Business | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Retail');
  const [address, setAddress] = useState('');
  const [mobile, setMobile] = useState('');
  const [icon, setIcon] = useState('store');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteBiz, setConfirmDeleteBiz] = useState<Business | null>(null);
  const [deleting, setDeleting] = useState(false);

  const getCategoryLabel = (val: string): string => {
    const found = CATEGORY_KEYS.find((c) => c.value.toLowerCase() === val.toLowerCase());
    return found ? t(found.key) : val;
  };

  const openAddModal = () => {
    setEditingBiz(null);
    setName('');
    setCategory('Retail');
    setAddress('');
    setMobile('');
    setIcon('store');
    setShowModal(true);
  };

  const openEditModal = (biz: Business, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingBiz(biz);
    setName(biz.name);
    setCategory(biz.category);
    setAddress(biz.address || '');
    setMobile(biz.mobile || '');
    setIcon(biz.icon || 'store');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast(t('errEnterBusinessName'), 'error');
      return;
    }
    setSaving(true);
    try {
      if (editingBiz) {
        await updateBusinessDetails(uid, editingBiz.id, {
          name,
          category,
          address,
          mobile,
          icon,
        });
        onToast(t('toastBusinessUpdated', { name: name.trim() }));
      } else {
        await createBusiness(uid, {
          name,
          category,
          address,
          mobile,
          icon,
        });
        onToast(t('toastBusinessCreated', { name: name.trim() }));
      }
      setShowModal(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t('errSaveBusiness'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteBiz) return;
    setDeleting(true);
    try {
      await deleteBusinessCascade(uid, confirmDeleteBiz.id);
      onToast(t('toastDeletedItem', { name: confirmDeleteBiz.name }));
      setConfirmDeleteBiz(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t('errDeleteFailed'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="pb-28">
      {/* Header */}
      <header className="bg-white border-b border-emerald-100 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="md" />
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 truncate">
                {t('appName')}
              </h1>
              <p className="text-xs text-emerald-700 font-medium truncate">
                {t('appTagline')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t('settings')}
            className="w-10 h-10 rounded-full bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 flex items-center justify-center transition cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-6">
        {/* Main Voice Hero Section */}
        <section className="bg-gradient-to-b from-emerald-50 to-white border border-emerald-100 rounded-3xl p-6 text-center shadow-sm">
          <div className="flex flex-col items-center">
            {/* Waveform Bars */}
            <div className="flex items-center justify-center gap-1.5 h-8 mb-3">
              {[0.4, 0.7, 1, 0.6, 0.9, 0.5, 0.85, 0.45].map((h, i) => (
                <span
                  key={i}
                  style={{
                    height: isListening ? `${Math.round(h * 28)}px` : `${Math.round(h * 14)}px`,
                    animationDelay: `${i * 0.1}s`,
                  }}
                  className={`w-1.5 rounded-full transition-all ${
                    isListening
                      ? 'bg-emerald-600 animate-voice-bar'
                      : isProcessingVoice
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-emerald-300'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={onVoiceClick}
              aria-label={t('voiceClickToSpeak')}
              className={`w-24 h-24 rounded-full flex items-center justify-center shadow-xl transition-transform active:scale-95 cursor-pointer ${
                isListening
                  ? 'bg-red-600 hover:bg-red-700 ring-8 ring-red-200 animate-pulse'
                  : 'bg-[#16A34A] hover:bg-[#15803D] ring-8 ring-emerald-100'
              }`}
            >
              {isListening ? (
                <Square className="w-8 h-8 text-white fill-white" />
              ) : (
                <Mic className="w-10 h-10 text-white" />
              )}
            </button>

            <p className="mt-4 text-xl font-bold text-emerald-900">
              {isListening
                ? t('voiceListeningPrompt')
                : isProcessingVoice
                ? t('voiceProcessingPrompt')
                : t('voiceSpeakPrompt')}
            </p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {isListening ? t('voiceTapToStop') : t('voiceClickToSpeak')}
            </p>
            <p className="mt-2 text-xs text-slate-500 max-w-sm">
              {t('voiceTryExamplePrefix', { example: languageMeta.voiceExample })}
            </p>
          </div>
        </section>

        {/* My Businesses Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{t('myBusinesses')}</h2>
            <button
              type="button"
              onClick={openAddModal}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {t('addNew')}
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {businesses.map((biz) => (
                <div
                  key={biz.id}
                  onClick={() => onOpenBusiness(biz)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onOpenBusiness(biz);
                  }}
                  className="group bg-white hover:bg-emerald-50/40 border border-slate-200 hover:border-emerald-400 rounded-2xl p-4 shadow-sm transition flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <BusinessIcon icon={biz.icon} className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 text-base truncate">{biz.name}</h3>
                      <p className="text-xs text-slate-500 font-medium truncate">{getCategoryLabel(biz.category)}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => openEditModal(biz, e)}
                      aria-label={`${t('edit')} ${biz.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-100/70 transition cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteBiz(biz);
                      }}
                      aria-label={`${t('delete')} ${biz.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center ml-1 group-hover:translate-x-0.5 transition">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              ))}

              {/* Add Business Card */}
              <button
                type="button"
                onClick={openAddModal}
                className="bg-white hover:bg-emerald-50 border-2 border-dashed border-emerald-300 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer min-h-[82px]"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Plus className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-emerald-900 text-base">{t('addBusiness')}</h3>
                    <p className="text-xs text-emerald-700">{t('addBusinessSubtitle')}</p>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-emerald-600" />
              </button>
            </div>
          )}

          {!loading && businesses.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 text-center text-sm text-slate-500">
              {t('noBusinessesEmpty')}
            </div>
          )}
        </section>
      </main>

      {/* Add / Edit Business Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingBiz ? t('editBusiness') : t('addNewBusinessTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('businessNameLabel')}</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('businessNamePlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('businessCategoryLabel')}</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-600"
                >
                  {CATEGORY_KEYS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {t(c.key)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">{t('businessIconLabel')}</label>
                <div className="grid grid-cols-4 gap-2">
                  {BUSINESS_ICONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setIcon(item.id)}
                      className={`p-2 rounded-xl border text-xs flex flex-col items-center gap-1 cursor-pointer transition ${
                        icon === item.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <BusinessIcon icon={item.id} className="w-5 h-5" />
                      <span className="truncate w-full text-center text-[10px]">
                        {t(ICON_KEY_MAP[item.id] ?? 'iconStore')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('businessAddressLabel')}</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={t('businessAddressPlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('businessMobileLabel')}</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder={t('businessMobilePlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-bold text-sm shadow-md cursor-pointer"
              >
                {saving ? t('saving') : t('saveBusiness')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteBiz && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-2xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">
              {t('deleteBusinessTitle', { name: confirmDeleteBiz.name })}
            </h3>
            <p className="mt-2 text-sm text-slate-600">{t('deleteBusinessWarning')}</p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteBiz(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm cursor-pointer"
              >
                {deleting ? t('deleting') : t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
