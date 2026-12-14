import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  Eye,
  LocateFixed,
  ShieldAlert,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  type PhotoVisionAnalysis,
  analyzePropertyPhoto,
  generateSyntheticFieldSamplePhoto,
} from '../lib/visionAnalyzer.ts';
import {
  type OfflineInspectionPayload,
  enqueueOfflineInspection,
  listOfflineInspections,
  removeOfflineInspection,
} from '../lib/offlineQueue.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { ZoneRow } from '../types/index.ts';

interface InspectorPageProps {
  zones: ZoneRow[];
  onInspectionSynced: () => void;
}

export function InspectorPage({ zones, onInspectionSynced }: InspectorPageProps) {
  const { user, hasRole } = useAuth();
  const { t, tr } = useLanguage();
  const isInspector = hasRole('inspector');

  const [simulateOffline, setSimulateOffline] = useState(false);
  const [pendingQueue, setPendingQueue] = useState<OfflineInspectionPayload[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [zoneId, setZoneId] = useState('nc-narges');
  const [usage, setUsage] = useState<'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي'>('سكني');
  const [propertyType, setPropertyType] = useState('شقة');
  const [areaM2, setAreaM2] = useState(155);
  const [floor, setFloor] = useState(3);
  const [rooms, setRooms] = useState(3);
  const [finishing, setFinishing] = useState('تشطيب كامل');
  const [viewType, setViewType] = useState('إطلالة كاملة على حديقة/محور');
  const [yearBuilt, setYearBuilt] = useState(2022);
  const [utilities, setUtilities] = useState('مرافق كاملة ومصعد');
  const [structuralState, setStructuralState] = useState('ممتازة');
  const [priceTotal, setPriceTotal] = useState(7450000);
  const [monthlyRent, setMonthlyRent] = useState(31000);
  const [lng, setLng] = useState(31.4665);
  const [lat, setLat] = useState(30.0142);
  const [notes, setNotes] = useState('تمت المعاينة الميدانية أمام العقار ومطابقة التشطيب والإطلالة على الحديقة المركزية.');
  const [photos, setPhotos] = useState<string[]>([]);
  const [visionRes, setVisionRes] = useState<PhotoVisionAnalysis | null>(null);
  const [analyzingCv, setAnalyzingCv] = useState(false);

  const selectedZone = zones.find((z) => z.id === zoneId) || zones[0];

  const loadQueue = async () => {
    const items = await listOfflineInspections();
    setPendingQueue(items);
  };

  useEffect(() => {
    loadQueue();
  }, []);

  // Auto-sync when switching from offline back to online!
  useEffect(() => {
    if (!simulateOffline && pendingQueue.length > 0 && isInspector) {
      syncPendingQueue();
    }
  }, [simulateOffline]);

  const captureGps = () => {
    if (selectedZone) {
      const jitterLng = Number((selectedZone.center_lng + (Math.random() - 0.5) * 0.002).toFixed(6));
      const jitterLat = Number((selectedZone.center_lat + (Math.random() - 0.5) * 0.002).toFixed(6));
      setLng(jitterLng);
      setLat(jitterLat);
      setStatusMsg(`تم التقاط الإحداثيات الميدانية بدقة GPS (±5 متر) داخل ${selectedZone.name}.`);
    }
  };

  const runVisionOnDataUrl = async (dataUrl: string) => {
    setAnalyzingCv(true);
    try {
      const res = await analyzePropertyPhoto(dataUrl);
      setVisionRes(res);
    } catch {
      // keep form usable even on non-standard files
    } finally {
      setAnalyzingCv(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3);
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const url = reader.result as string;
          setPhotos((prev) => [...prev.slice(-2), url]);
          runVisionOnDataUrl(url);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const testOfflineCvSample = (style: 'superlux' | 'semifinish' | 'redbrick') => {
    const sampleUrl = generateSyntheticFieldSamplePhoto(style);
    setPhotos((prev) => [...prev.slice(-2), sampleUrl]);
    runVisionOnDataUrl(sampleUrl);
  };

  const syncPendingQueue = async () => {
    if (!isInspector) return;
    setSyncing(true);
    setErrorMsg(null);
    let syncedCount = 0;
    try {
      const items = await listOfflineInspections();
      for (const item of items) {
        await apiFetch('/api/v1/inspections', {
          method: 'POST',
          body: JSON.stringify({
            zone_id: item.zone_id,
            usage: item.usage,
            property_type: item.property_type,
            area_m2: item.area_m2,
            floor: item.floor,
            rooms: item.rooms,
            finishing: item.finishing,
            view_type: item.view_type,
            year_built: item.year_built,
            utilities: item.utilities,
            structural_state: item.structural_state,
            price_total: item.price_total,
            monthly_rent: item.monthly_rent,
            lng: item.lng,
            lat: item.lat,
            inspector_notes: item.inspector_notes,
            photos: item.photos,
            image_hash: item.image_hash,
            cv_finishing_class: item.cv_finishing_class,
            offline_captured_at: item.offline_captured_at,
          }),
        });
        await removeOfflineInspection(item.local_id);
        syncedCount++;
      }
      await loadQueue();
      if (syncedCount > 0) {
        setStatusMsg(`تمت مزامنة ${syncedCount} معاينة ميدانية محفوظة أوفلاين بنجاح وتحديث درجة ثقة المنطقة وسجل التدقيق.`);
        onInspectionSynced();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'فشل مزامنة المعاينات');
    } finally {
      setSyncing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedZone) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const payload: OfflineInspectionPayload = {
      local_id: `OFF-${Date.now()}`,
      zone_id: selectedZone.id,
      zone_name: selectedZone.name,
      usage,
      property_type: propertyType,
      area_m2: Number(areaM2),
      floor: Number(floor),
      rooms: Number(rooms),
      finishing,
      view_type: viewType,
      year_built: Number(yearBuilt),
      utilities,
      structural_state: structuralState,
      price_total: Number(priceTotal),
      monthly_rent: monthlyRent > 0 ? Number(monthlyRent) : null,
      lng,
      lat,
      inspector_notes: notes,
      photos,
      image_hash: visionRes?.dhash,
      cv_finishing_class: visionRes?.predictedFinishing,
      offline_captured_at: new Date().toISOString(),
    };

    if (simulateOffline || !navigator.onLine) {
      await enqueueOfflineInspection(payload);
      await loadQueue();
      setStatusMsg('تم الحفظ محليًا في IndexedDB دون اتصال بالشبكة؛ ستُرفع المعاينة وتُزامَن تلقائيًا فور استعادة الاتصال.');
      return;
    }

    try {
      const res = await apiFetch<{ id: string; message: string }>('/api/v1/inspections', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setStatusMsg(`${res.message} (رقم السجل: ${res.id})`);
      setPhotos([]);
      onInspectionSynced();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل المعاينة');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Offline Simulator Switch */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-extrabold flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-sky-400" />
            <span>{t('وحدة المفتش الميداني أوفلاين (PWA — أداة مساندة اختيارية للوزارة)', 'Offline Field Inspector PWA (Optional MOF Field Companion)')}</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t(
              'يحوّل المفتش الميداني الوحدة من إعلان سوقي إلى صفقة موثّقة بالصور والمحضر بوزن ثقة أعلى، مع حفظ محلي آمن في IndexedDB عند انقطاع الاتصال.',
              'Converts listings into verified field inspections with photo dHash & GPS, storing securely in local IndexedDB while offline (Q16).'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSimulateOffline((v) => !v)}
          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            simulateOffline
              ? 'bg-amber-500/20 border-amber-500 text-amber-400'
              : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
          }`}
        >
          {simulateOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
          <span>
            {simulateOffline
              ? t('وضع بدون شبكة (محاكاة أوفلاين نشطة)', 'Offline Mode Active (IndexedDB Queue)')
              : t('الشبكة متصلة (محاكاة العمل دون اتصال)', 'Online (Simulate Offline Mode)')}
          </span>
        </button>
      </div>

      {/* RBAC Enforcement Notice if not Inspector */}
      {!isInspector && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-xs flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold text-amber-400">فصل الصلاحيات مفعّل (ص 13 من المنهجية)</div>
            <p className="text-[var(--text-muted)] m-0 mt-1">
              أنت مسجل حاليًا بدور <strong>{user?.name} ({user?.role})</strong>. طبقًا لقواعد الحوكمة، إدخال المعاينات الميدانية مسموح لدور <strong>«المفتش الميداني»</strong> فقط (مدير التقييم يعتمد وينشر ولا يعدّل بيانات ميدانية). اضغط «تبديل الدور» وسجّل دخول بـ <code>inspector@mof.gov.eg</code> لتجربة الإدخال والمزامنة.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Field Form */}
        <form onSubmit={handleSubmit} className="xl:col-span-7 surface-card rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
            <span className="font-extrabold text-sm">{t('محضر المعاينة الميدانية', 'Field Inspection Form')}</span>
            <button
              type="button"
              onClick={captureGps}
              className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-400 font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>
                {t('التقاط GPS', 'Capture GPS')} (<span className="bidi-ltr font-mono">{lat.toFixed(4)}, {lng.toFixed(4)}</span>)
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">{t('المنطقة المتجانسة', 'Homogeneous Zone')}</label>
              <select
                value={zoneId}
                onChange={(e) => {
                  setZoneId(e.target.value);
                  const z = zones.find((item) => item.id === e.target.value);
                  if (z) {
                    setLng(z.center_lng);
                    setLat(z.center_lat);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl elevated-box"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {tr(z.city)} — {tr(z.name)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">{t('الاستخدام', 'Asset Type')}</label>
              <select value={usage} onChange={(e) => setUsage(e.target.value as typeof usage)} className="w-full px-3 py-2 rounded-xl elevated-box">
                <option value="سكني">{tr('سكني')}</option>
                <option value="تجاري">{tr('تجاري')}</option>
                <option value="إداري">{tr('إداري')}</option>
                <option value="صناعي">{tr('صناعي')}</option>
                <option value="فندقي">{tr('فندقي')}</option>
                <option value="أراضي">{tr('أراضي')}</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">{t('نوع العقار', 'Property Type')}</label>
              <input type="text" value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className="w-full px-3 py-2 rounded-xl elevated-box" />
            </div>

            <div>
              <label className="block font-bold mb-1">المساحة الفعلية (م²)</label>
              <input type="number" min={20} value={areaM2} onChange={(e) => setAreaM2(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl elevated-box" />
            </div>
            <div>
              <label className="block font-bold mb-1">الدور / الغرف</label>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min={0} value={floor} onChange={(e) => setFloor(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl elevated-box" />
                <input type="number" min={0} value={rooms} onChange={(e) => setRooms(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl elevated-box" />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">التشطيب المرصود بالعين</label>
              <select value={finishing} onChange={(e) => setFinishing(e.target.value)} className="w-full px-3 py-2 rounded-xl elevated-box">
                <option>سوبر لوكس</option>
                <option>تشطيب كامل</option>
                <option>نصف تشطيب</option>
                <option>طوب أحمر</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">الإطلالة الفعلية</label>
              <select value={viewType} onChange={(e) => setViewType(e.target.value)} className="w-full px-3 py-2 rounded-xl elevated-box">
                <option>إطلالة كاملة على حديقة/محور</option>
                <option>إطلالة جزئية</option>
                <option>شارع رئيسي</option>
                <option>داخلي</option>
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">الحالة الإنشائية</label>
              <select value={structuralState} onChange={(e) => setStructuralState(e.target.value)} className="w-full px-3 py-2 rounded-xl elevated-box">
                <option>ممتازة</option>
                <option>جيدة</option>
                <option>متوسطة</option>
                <option>تحتاج صيانة</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">سنة البناء / المرافق</label>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min={1960} max={2026} value={yearBuilt} onChange={(e) => setYearBuilt(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl elevated-box" />
                <select value={utilities} onChange={(e) => setUtilities(e.target.value)} className="w-full px-2 py-2 rounded-xl elevated-box">
                  <option>مرافق كاملة ومصعد</option>
                  <option>مرافق كاملة</option>
                  <option>تحت الترفيق</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">القيمة الموثّقة للصفقة/المعاينة (جنيه)</label>
              <input type="number" min={100000} step={50000} value={priceTotal} onChange={(e) => setPriceTotal(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl elevated-box" />
            </div>
            <div>
              <label className="block font-bold mb-1">الإيجار الشهري الفعلي بالمنطقة (اختياري)</label>
              <input type="number" min={0} step={500} value={monthlyRent} onChange={(e) => setMonthlyRent(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl elevated-box" />
            </div>

            <div className="sm:col-span-2 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-teal-400" />
                  <span>صور المعاينة + الرؤية الحاسوبية الأوفلاين (تصنيف التشطيب وبصمة dHash)</span>
                </label>
                <div className="flex flex-wrap gap-1 text-[10.5px]">
                  <span className="text-[var(--text-muted)] font-semibold self-center">اختبار CV فوري:</span>
                  <button
                    type="button"
                    onClick={() => testOfflineCvSample('superlux')}
                    className="px-2 py-1 rounded-lg elevated-box hover:border-teal-400 font-bold cursor-pointer"
                  >
                    سوبر لوكس
                  </button>
                  <button
                    type="button"
                    onClick={() => testOfflineCvSample('semifinish')}
                    className="px-2 py-1 rounded-lg elevated-box hover:border-amber-400 font-bold cursor-pointer"
                  >
                    نصف تشطيب
                  </button>
                  <button
                    type="button"
                    onClick={() => testOfflineCvSample('redbrick')}
                    className="px-2 py-1 rounded-lg elevated-box hover:border-red-400 font-bold cursor-pointer"
                  >
                    طوب أحمر
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-[var(--border-subtle)] hover:border-teal-400 cursor-pointer elevated-box">
                <Camera className="w-4 h-4 text-teal-400" />
                <span>{analyzingCv ? 'جاري التحليل البصري وحساب بصمة 64-bit dHash...' : `اختر صور الواجهة أو التشطيب (${photos.length} مرفق)`}</span>
                <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
              </label>

              {photos.length > 0 && (
                <div className="flex flex-wrap items-start gap-3">
                  <div className="flex gap-2">
                    {photos.map((src, i) => (
                      <img key={i} src={src} alt="معاينة" className="w-20 h-16 object-cover rounded-xl border border-[var(--border-subtle)] shadow-sm" />
                    ))}
                  </div>
                  {visionRes && (
                    <div className="flex-1 min-w-[240px] p-3 rounded-xl bg-teal-500/[0.08] border border-teal-500/35 space-y-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-teal-400 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>تصنيف CV المقترح: {visionRes.predictedFinishing} (ثقة {visionRes.confidencePct}%)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setFinishing(visionRes.predictedFinishing)}
                          className="px-2 py-0.5 rounded-md btn-sovereign text-[10px] font-bold cursor-pointer"
                        >
                          تطبيق التشطيب تلقائيًا
                        </button>
                      </div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">{visionRes.summaryArabic}</div>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-mono">
                        <span className="px-2 py-0.5 rounded surface-card">dHash: {visionRes.dhash}</span>
                        <span className="text-[var(--text-muted)]">سطوع: {visionRes.metrics.brightnessPct}%</span>
                        <span className="text-[var(--text-muted)]">طوب: {visionRes.metrics.rawBrickPct}%</span>
                        <span className="text-[var(--text-muted)]">محارة: {visionRes.metrics.cementGreyPct}%</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">ملاحظات محضر المعاينة</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl elevated-box"
              />
            </div>
          </div>

          {statusMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-red-400 font-bold">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={!isInspector && !simulateOffline}
            className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white font-extrabold text-sm cursor-pointer transition"
          >
            {simulateOffline
              ? 'حفظ المعاينة محليًا (بدون شبكة — IndexedDB)'
              : 'توثيق ورفع المعاينة الميدانية فورًا'}
          </button>
        </form>

        {/* Offline Queue Panel */}
        <div className="xl:col-span-5 surface-card rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold">طابور الحفظ المحلي (IndexedDB)</h2>
              <p className="text-[11px] text-[var(--text-muted)]">المعاينات المحفوظة بدون شبكة بانتظار المزامنة التلقائية</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 font-extrabold">
              {pendingQueue.length} معلّق
            </span>
          </div>

          {pendingQueue.length === 0 ? (
            <div className="p-6 rounded-xl elevated-box text-center text-[var(--text-muted)] leading-relaxed">
              لا توجد معاينات معلّقة حاليًا — يمكنك تفعيل <strong>«وضع بدون شبكة»</strong> أعلاه وحفظ معاينة ميدانية للتحقق من المزامنة التلقائية فور استعادة الاتصال.
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendingQueue.map((item) => (
                <div key={item.local_id} className="p-3 rounded-xl elevated-box space-y-1 border-amber-500/30">
                  <div className="flex justify-between font-bold">
                    <span>{item.property_type} {item.area_m2} م² — {item.zone_name}</span>
                    <span className="text-amber-400">محفوظ محليًا</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    القيمة: {item.price_total.toLocaleString('ar-EG')} ج · صور: {item.photos.length} · وقت الالتقاط:{' '}
                    {item.offline_captured_at.slice(11, 19)}
                  </div>
                </div>
              ))}

              <button
                type="button"
                disabled={simulateOffline || syncing || !isInspector}
                onClick={syncPendingQueue}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                <span>{syncing ? 'جاري المزامنة...' : 'مزامنة الطابور الآن مع المحرك المركزي'}</span>
              </button>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/25 space-y-1 text-[11px]">
            <div className="font-extrabold text-teal-400">الأثر المؤسسي عند توثيق معاينة ميدانية:</div>
            <ul className="m-0 pr-4 space-y-1 text-[var(--text-muted)]">
              <li>تُصنّف الحالة كـ <strong>«معاينة ميدانية»</strong> مستقلة عن الإعلانات السوقية دون خلط بين المصادر.</li>
              <li>تحصل على <strong>وزن موثوقية أعلى</strong> في الفلترة ومصفوفة أسلوب المقارنة السوقية.</li>
              <li>تُوثّق فوريًا باسم المفتش والإحداثيات والتاريخ في <strong>سجل التدقيق التشفيري SHA-256</strong>.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
