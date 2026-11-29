/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * KantorKu - Peta Keterampilan (Skills Map View) & Jalur Peran
 * Compliant with PATCH v9 & v9.1 Wave S0.
 */

import React, { lazy, Suspense, useState } from 'react';
import { useGameStore, missingSkillPrerequisites } from '../../store/useGameStore';
import { DOMAIN_CATALOG, DomainId, Skill } from '../../types/skills';
import { PlayerProfile } from '../../types';
import { ALL_MANIFESTS, getSkillById, getSkillsByDomain, getAvailableSkillIds } from '../../content/skills';
import { getLessonById } from '../../content/lessons';
import { CASE_FILES } from '../../content/caseFiles';
import { ROLES, calculateRoleReadiness, MANDATORY_ROLE_DISCLAIMER } from '../../content/roles';
import { D12_LEVELS, D12Level } from '../../content/skills/d12-komunikasi/levels';
import { D12_QUIZZES } from '../../content/skills/d12-komunikasi/quizzes';
import { D12_CHEATSHEET } from '../../content/skills/d12-komunikasi/cheatsheet';

import { D14_LEVELS, D14Level } from '../../content/skills/d14-literasi-digital/levels';
import { D14_QUIZZES } from '../../content/skills/d14-literasi-digital/quizzes';
import { D14_CHEATSHEET } from '../../content/skills/d14-literasi-digital/cheatsheet';

import { D15_LEVELS, D15Level } from '../../content/skills/d15-karier-akademik/levels';
import { D15_QUIZZES } from '../../content/skills/d15-karier-akademik/quizzes';
import { D15_CHEATSHEET } from '../../content/skills/d15-karier-akademik/cheatsheet';

import { D7_LEVELS, D7Level } from '../../content/skills/d7-keuangan-pribadi/levels';
import { D7_QUIZZES } from '../../content/skills/d7-keuangan-pribadi/quizzes';
import { D7_CHEATSHEET } from '../../content/skills/d7-keuangan-pribadi/cheatsheet';

import { D11_LEVELS, D11Level } from '../../content/skills/d11-manajemen-proyek/levels';
import { D11_QUIZZES } from '../../content/skills/d11-manajemen-proyek/quizzes';
import { D11_CHEATSHEET } from '../../content/skills/d11-manajemen-proyek/cheatsheet';

import { D3_LEVELS, D3Level } from '../../content/skills/d3-presentasi/levels';
import { D3_QUIZZES } from '../../content/skills/d3-presentasi/quizzes';
import { D3_CHEATSHEET } from '../../content/skills/d3-presentasi/cheatsheet';

import { D6_LEVELS, D6Level } from '../../content/skills/d6-akuntansi/levels';
import { D6_QUIZZES } from '../../content/skills/d6-akuntansi/quizzes';
import { D6_CHEATSHEET } from '../../content/skills/d6-akuntansi/cheatsheet';

import { D8_LEVELS, D8Level } from '../../content/skills/d8-operasional/levels';
import { D8_QUIZZES } from '../../content/skills/d8-operasional/quizzes';
import { D8_CHEATSHEET } from '../../content/skills/d8-operasional/cheatsheet';

import { D9_LEVELS, D9Level } from '../../content/skills/d9-pemasaran/levels';
import { D9_QUIZZES } from '../../content/skills/d9-pemasaran/quizzes';
import { D9_CHEATSHEET } from '../../content/skills/d9-pemasaran/cheatsheet';

import { D10_LEVELS, D10Level } from '../../content/skills/d10-sdm/levels';
import { D10_QUIZZES } from '../../content/skills/d10-sdm/quizzes';
import { D10_CHEATSHEET } from '../../content/skills/d10-sdm/cheatsheet';
import { D4_LEVELS, D4Level } from '../../content/skills/d4-data-sql/levels';
import { D4_CHEATSHEET } from '../../content/skills/d4-data-sql/cheatsheet';
import { D17_LEVELS, D17Level } from '../../content/skills/d17-hukum-kepatuhan/levels';
import { D17_QUIZZES } from '../../content/skills/d17-hukum-kepatuhan/quizzes';
import { D17_CHEATSHEET } from '../../content/skills/d17-hukum-kepatuhan/cheatsheet';
import { D17_LEGAL_DISCLAIMER } from '../../content/skills/d17-hukum-kepatuhan/constants';
import { D13_LEVELS, D13Level } from '../../content/skills/d13-bahasa-inggris/levels';
import { D13_QUIZZES } from '../../content/skills/d13-bahasa-inggris/quizzes';
import { D13_CHEATSHEET } from '../../content/skills/d13-bahasa-inggris/cheatsheet';
import { D16_LEVELS, D16Level } from '../../content/skills/d16-desain-uiux/levels';
import { D16_QUIZZES } from '../../content/skills/d16-desain-uiux/quizzes';
import { D16_CHEATSHEET } from '../../content/skills/d16-desain-uiux/cheatsheet';

type PracticeLevel =
  | D12Level
  | D14Level
  | D15Level
  | D7Level
  | D11Level
  | D3Level
  | D6Level
  | D8Level
  | D9Level
  | D10Level
  | D4Level
  | D17Level
  | D13Level
  | D16Level;

const DOMAIN_QUIZZES: Partial<Record<DomainId, AdvancedQuestion[]>> = {
  D12: D12_QUIZZES,
  D14: D14_QUIZZES,
  D15: D15_QUIZZES,
  D7: D7_QUIZZES,
  D11: D11_QUIZZES,
  D3: D3_QUIZZES,
  D6: D6_QUIZZES,
  D8: D8_QUIZZES,
  D9: D9_QUIZZES,
  D10: D10_QUIZZES,
  D17: D17_QUIZZES,
  D13: D13_QUIZZES,
  D16: D16_QUIZZES,
};

export interface DomainPracticeGate {
  allowed: boolean;
  reason: 'missing-skill' | 'tier' | 'prerequisites' | null;
  missingPrerequisites: string[];
}

export function getDomainPracticeGate(
  profile: Pick<PlayerProfile, 'currentTier' | 'skillMastery' | 'reviewBySkillId'>,
  level: Pick<PracticeLevel, 'domainId' | 'skillId' | 'tier'>,
  skill: Skill | undefined,
  now = new Date()
): DomainPracticeGate {
  if (!skill || skill.id !== level.skillId || skill.domain !== level.domainId) {
    return { allowed: false, reason: 'missing-skill', missingPrerequisites: [] };
  }
  if (level.tier > profile.currentTier) {
    return { allowed: false, reason: 'tier', missingPrerequisites: [] };
  }
  const missingPrerequisites = missingSkillPrerequisites(profile, skill.prerequisites, now);
  if (missingPrerequisites.length > 0) {
    return { allowed: false, reason: 'prerequisites', missingPrerequisites };
  }
  return { allowed: true, reason: null, missingPrerequisites: [] };
}

export function isPracticeScorePassing(
  level: { tier: number; passThreshold?: number },
  score: number
): boolean {
  const configuredThreshold = level.passThreshold;
  const threshold = typeof configuredThreshold === 'number' && Number.isFinite(configuredThreshold)
    ? Math.max(0, Math.min(100, configuredThreshold))
    : level.tier <= 2 ? 70 : 80;
  const safeScore = Math.max(0, Math.min(100, Math.round(Number.isFinite(score) ? score : 0)));
  return safeScore >= threshold;
}

import { EmailEditor } from '../engines/EmailEditor';
import { SimulationEngine } from '../engines/SimulationEngine';
import { AdvancedQuizEngine, type AdvancedQuestion } from '../engines/AdvancedQuizEngine';
const SqlPracticeEngine = lazy(() => import('../engines/SqlPracticeEngine').then((module) => ({ default: module.SqlPracticeEngine })));
import { sound } from '../../services/sound';
import { ModalDialog } from '../common/ModalDialog';
import {
  Compass,
  Search,
  Target,
  Sparkles,
  BookOpen,
  CheckCircle2,
  Clock,
  ArrowRight,
  Layers,
  Award,
  AlertCircle,
  FileText,
  X,
  Play,
  Lightbulb,
} from 'lucide-react';

export const SkillsMapView: React.FC = () => {
  const { profile, setTargetRoleId, updateSkillMastery, recordSkillReview, openLessonView, startCaseFile, setView } =
    useGameStore();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedFilter, setSelectedFilter] = useState<'semua' | 'aktif' | 'segera-hadir'>('semua');
  const [activeModalDomain, setActiveModalDomain] = useState<DomainId | null>(null);
  const [activePracticeLevel, setActivePracticeLevel] = useState<PracticeLevel | null>(null);
  const [practiceSuccessMessage, setPracticeSuccessMessage] = useState<string | null>(null);
  const [practiceAttempt, setPracticeAttempt] = useState(0);

  const availableSkillIds = getAvailableSkillIds();
  const currentRoleId = profile.targetRoleId || 'admin-perkantoran';
  const currentRole = ROLES.find((r) => r.id === currentRoleId) || ROLES[0];

  const readinessData = calculateRoleReadiness(
    currentRole,
    profile.skillMastery || {},
    availableSkillIds
  );

  // Filtered Domains
  const domainKeys = Object.keys(DOMAIN_CATALOG) as DomainId[];
  const activeDomainsCount = domainKeys.filter((id) => DOMAIN_CATALOG[id].status === 'aktif').length;
  const upcomingDomainsCount = domainKeys.filter((id) => DOMAIN_CATALOG[id].status === 'segera-hadir').length;

  const filteredDomains = domainKeys.filter((id) => {
    const meta = DOMAIN_CATALOG[id];
    const matchesSearch =
      meta.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      meta.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      meta.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter =
      selectedFilter === 'semua'
        ? true
        : selectedFilter === 'aktif'
        ? meta.status === 'aktif'
        : meta.status === 'segera-hadir';
    return matchesSearch && matchesFilter;
  });

  const activeDomainSkills = activeModalDomain ? getSkillsByDomain(activeModalDomain) : [];
  const linkedLessons = [...new Set(activeDomainSkills.flatMap((skill) => skill.linkedLessons))]
    .flatMap((lessonId) => {
      const lesson = getLessonById(lessonId);
      return lesson ? [lesson] : [];
    });
  const linkedCases = [...new Set(activeDomainSkills.flatMap((skill) => skill.linkedCases))]
    .flatMap((caseId) => {
      const caseItem = CASE_FILES.find((item) => item.id === caseId);
      return caseItem ? [caseItem] : [];
    });

  const handleSelectRole = (roleId: string) => {
    sound.playClick();
    setTargetRoleId(roleId);
  };

  const handleOpenDomain = (id: DomainId) => {
    sound.playClick();
    setActiveModalDomain(id);
    setActivePracticeLevel(null);
    setPracticeSuccessMessage(null);
  };

  const handleCloseDomainModal = () => {
    setActiveModalDomain(null);
    setActivePracticeLevel(null);
  };

  const handleOpenLinkedLesson = (lessonId: string) => {
    if (!getLessonById(lessonId)) return;
    handleCloseDomainModal();
    openLessonView(lessonId);
  };

  const handleOpenLinkedCase = (caseId: string) => {
    if (startCaseFile(caseId)) handleCloseDomainModal();
  };

  const handleStartPractice = (level: PracticeLevel) => {
    const gate = getDomainPracticeGate(profile, level, getSkillById(level.skillId));
    if (!gate.allowed) {
      sound.playError();
      return;
    }
    sound.playClick();
    setActivePracticeLevel(level);
    setPracticeAttempt((attempt) => attempt + 1);
    setPracticeSuccessMessage(null);
  };

  const handlePracticeLevelComplete = (lvl: PracticeLevel, score: number) => {
    const safeScore = Math.max(0, Math.min(100, Math.round(Number.isFinite(score) ? score : 0)));
    const passed = isPracticeScorePassing(lvl, safeScore);
    const targetSkillId = lvl.skillId;
    if (targetSkillId) {
      if (passed) updateSkillMastery(targetSkillId, safeScore);
      recordSkillReview(targetSkillId, lvl.id, safeScore);
    }

    if (passed) {
      sound.playSuccess();
      setPracticeSuccessMessage(`Selamat! Latihan "${lvl.title}" berhasil diselesaikan dengan skor ${safeScore}%.`);
    } else {
      sound.playError();
      setPracticeSuccessMessage(`Belum lulus, coba lagi (skor ${safeScore}%)`);
    }
  };

  const [showAllRoles, setShowAllRoles] = useState(false);

  const goalPresets = [
    { label: 'Admin Perkantoran', roleId: 'admin-perkantoran', icon: '📋' },
    { label: 'Staf Keuangan', roleId: 'staf-akuntansi', icon: '📊' },
    { label: 'Buka Usaha / UMKM', roleId: 'pemilik-umkm', icon: '🏪' },
    { label: 'Fresh Graduate', roleId: 'pencari-kerja-freshgrad', icon: '🌱' },
    { label: 'Mahasiswa Skripsi', roleId: 'mahasiswa-tingkat-akhir', icon: '🎓' },
    { label: 'Customer Service', roleId: 'customer-service', icon: '🎧' },
  ];

  return (
    <div className="flex flex-col gap-5 w-full max-w-6xl mx-auto">
      {/* Hero Banner: Semesta Keterampilan & Wizard Tujuan */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white rounded-3xl p-5 md:p-7 shadow-sm border border-slate-800 flex flex-col gap-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 border border-emerald-500/30">
                <Compass className="w-3.5 h-3.5" />
                Semesta Keterampilan v9.1
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-medium">
                17 Domain & 16 Jalur Peran
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">Peta Keterampilan Profesional</h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Jalur karier berbasis kompetensi nyata: dari penguasaan teknis spreadsheet hingga etiket komunikasi
              bisnis, diplomasi, dan integritas kerja.
            </p>
          </div>

          {/* Quick Stats */}
          <div className="flex items-center gap-3 bg-white/5 border border-white/10 p-3 rounded-2xl shrink-0 backdrop-blur-xs">
            <div className="text-center px-3 border-r border-white/10">
              <div data-testid="active-domain-count" className="text-xl font-black text-emerald-400 font-mono">{activeDomainsCount}</div>
              <div className="text-[11px] text-slate-500 uppercase font-semibold">Domain Aktif</div>
            </div>
            <div className="text-center px-3 border-r border-white/10">
              <div data-testid="upcoming-domain-count" className="text-xl font-black text-slate-300 font-mono">{upcomingDomainsCount}</div>
              <div className="text-[11px] text-slate-500 uppercase font-semibold">Segera Hadir</div>
            </div>
            <div className="text-center px-3">
              <div className="text-xl font-black text-indigo-400 font-mono">16</div>
              <div className="text-[11px] text-slate-500 uppercase font-semibold">Jalur Peran</div>
            </div>
          </div>
        </div>

        {/* Wizard: Mulai dari Tujuanmu (Selector 16 Peran Lengkap - F4) */}
        <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
              <Target className="w-4 h-4 text-emerald-400" />
              <span>Mulai dari Tujuanmu: Pilih Target Karier</span>
            </div>
            <button
              type="button"
              onClick={() => setShowAllRoles(!showAllRoles)}
              className="text-xs text-emerald-300 hover:text-emerald-200 underline font-semibold transition-colors"
            >
              {showAllRoles ? 'Tutup Daftar Lengkap' : 'Lihat Semua 16 Peran'}
            </button>
          </div>

          {/* Quick presets (6 populer) */}
          <div className="flex flex-wrap gap-2">
            {goalPresets.map((preset) => {
              const isSelected = currentRoleId === preset.roleId;
              return (
                <button
                  key={preset.roleId}
                  type="button"
                  onClick={() => handleSelectRole(preset.roleId)}
                  className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 min-h-[44px] ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20 scale-[1.02]'
                      : 'bg-white/10 hover:bg-white/20 text-slate-200'
                  }`}
                >
                  <span>{preset.icon}</span>
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Expanded 16-role selector grid (F4) */}
          {showAllRoles && (
            <div className="mt-3 p-3.5 bg-slate-950/90 rounded-2xl border border-white/10 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 max-h-[300px] overflow-y-auto">
              {ROLES.map((role) => {
                const isSelected = currentRoleId === role.id;
                const roleReadiness = calculateRoleReadiness(role, profile.domainMastery, availableSkillIds);
                const minTier = Math.min(...role.domainRequirements.map((d) => d.targetTier));
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => {
                      handleSelectRole(role.id);
                      setShowAllRoles(false);
                    }}
                    className={`p-2 rounded-xl text-left transition-all border flex flex-col gap-1 min-h-[72px] ${
                      isSelected
                        ? 'bg-emerald-500/20 border-emerald-500 text-white shadow-sm'
                        : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <span>{role.icon}</span>
                      <span className="truncate">{role.name}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Min Tier {minTier}</span>
                      <span className="text-amber-300/90 font-mono">{roleReadiness.bobotBelumTersedia}% belum ada</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Role Readiness Overview Card (F1.1 & F1.2) */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="text-3xl p-3 bg-indigo-50 rounded-2xl border border-indigo-100 shrink-0">
              {currentRole.icon}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{currentRole.name}</h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 uppercase tracking-wide">
                  {currentRole.reviewStatus}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{currentRole.tagline}</p>
            </div>
          </div>

          {/* Dual Readiness Gauges (F1) */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Gauge 1: Kesiapan Kerja Total */}
            <div className="flex items-center gap-3 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200/80">
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Kesiapan Kerja Total</div>
                <div className="text-xl font-black text-emerald-700 font-mono">
                  {readinessData.kesiapanTotal}%
                </div>
                <div className="text-[11px] text-slate-500">Maksimal S0: {readinessData.bobotTersedia}%</div>
              </div>
              <div className="w-12 h-12 rounded-full border-4 border-slate-200 border-t-emerald-500 flex items-center justify-center font-black text-[11px] text-slate-700">
                {readinessData.kesiapanTotal}%
              </div>
            </div>

            {/* Gauge 2: Kesiapan Domain Tersedia */}
            <div className="flex items-center gap-3 bg-indigo-50/60 px-4 py-2.5 rounded-2xl border border-indigo-100">
              <div>
                <div className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider">Domain Tersedia</div>
                <div className="text-xl font-black text-indigo-700 font-mono">
                  {readinessData.kesiapanBagianTersedia}%
                </div>
                <div className="text-[11px] text-indigo-600">Dari domain aktif</div>
              </div>
              <div className="w-12 h-12 rounded-full border-4 border-indigo-200 border-t-indigo-600 flex items-center justify-center font-black text-[11px] text-indigo-700">
                {readinessData.kesiapanBagianTersedia}%
              </div>
            </div>
          </div>
        </div>

        {/* Transparent Note on Unavailable Skills (F1.2) - Selalu Ditampilkan */}
        <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-2xl text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Keterbukaan Informasi:</strong> {readinessData.bobotBelumTersedia}% bobot peran ini ada di domain yang belum tersedia (rilis Gelombang S1–S3). Skor kesiapan total ({readinessData.kesiapanTotal}%) dihitung dari seluruh kompetensi peran, di mana domain belum rilis dinilai 0. Skor domain aktif adalah {readinessData.kesiapanBagianTersedia}%.
          </div>
        </div>

        {/* Priority Gaps Analysis */}
        {readinessData.gaps.length > 0 && (
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              Prioritas Belajar Berikutnya (Celah Keterampilan Terbesar):
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {readinessData.gaps.map((gap) => (
                <div
                  key={gap.skillId}
                  className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-800">{gap.skillName}</div>
                    <div className="text-[11px] text-slate-500">
                      Domain {gap.domainId} • Target Tier {gap.targetTier} • Bobot {gap.weight}/5
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenDomain(gap.domainId as DomainId)}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-bold text-emerald-700 transition-colors shrink-0"
                  >
                    Buka Modul
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Mandatory Disclaimer */}
        <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 italic">
          ⚠️ {MANDATORY_ROLE_DISCLAIMER}
        </div>
      </div>

      {/* Domain Cards & Filter Navigation */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl w-fit">
              <button
                type="button"
                onClick={() => setSelectedFilter('semua')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all min-h-[44px] ${
                  selectedFilter === 'semua' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                Semua ({domainKeys.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedFilter('aktif')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all min-h-[44px] ${
                  selectedFilter === 'aktif' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                }`}
              >
                Aktif ({activeDomainsCount})
              </button>
              <button
                type="button"
                onClick={() => setSelectedFilter('segera-hadir')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all min-h-[44px] ${
                  selectedFilter === 'segera-hadir' ? 'bg-white text-slate-700 shadow-xs' : 'text-slate-500'
                }`}
              >
                Segera Hadir ({upcomingDomainsCount})
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari domain atau keahlian..."
                className="pl-9 pr-4 py-2.5 text-xs rounded-2xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-emerald-500 w-full sm:w-64 min-h-[44px]"
              />
            </div>
          </div>

        {/* Domains Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredDomains.map((domainId) => {
            const meta = DOMAIN_CATALOG[domainId];
            const isActive = meta.status === 'aktif';
            const manifest = ALL_MANIFESTS[domainId];
            const skills = getSkillsByDomain(domainId);
            const domainMastery = profile.domainMastery?.[domainId] || 0;

            return (
              <button
                type="button"
                key={domainId}
                data-domain-id={domainId}
                onClick={() => handleOpenDomain(domainId)}
                className={`p-4 rounded-3xl border transition-all cursor-pointer flex flex-col justify-between gap-3 text-left ${
                  isActive
                    ? 'bg-white hover:border-emerald-500 hover:shadow-md border-slate-200/90 group'
                    : 'bg-slate-50/70 border-slate-200/60 opacity-80 hover:opacity-100'
                } min-h-[170px] flex-shrink-0`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-2xl">{meta.icon}</span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {isActive ? `Aktif (${meta.wave})` : `Segera Hadir (${meta.wave})`}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 font-mono">{meta.code}</div>
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                    {meta.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">{meta.description}</p>
                  <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                      style={{ width: `${domainMastery}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] mt-1">
                    <span className="text-slate-500">Penguasaan</span>
                    <span className="font-bold text-emerald-700">{domainMastery}%</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  {isActive ? (
                    <>
                      <span className="font-semibold text-slate-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                        {domainId === 'D12' ? 'Pilot: 3 dari 12 sub-topik' : `${skills.length} Keterampilan`}
                      </span>
                      <span className="font-bold text-emerald-700 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform min-h-[36px]">
                        Buka Detail <ArrowRight className="w-3 h-3" />
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-500 text-[11px]">Rilis: Gelombang {meta.wave}</span>
                      <span className="text-slate-500 text-[11px] font-medium">Dalam Pengembangan</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Domain Drilldown Modal */}
      {activeModalDomain && (
        <ModalDialog
          labelledBy="domain-dialog-title"
          describedBy="domain-dialog-description"
          onDismiss={handleCloseDomainModal}
          panelClassName="fixed inset-x-0 bottom-0 sm:static sm:inset-auto max-w-4xl max-h-[92vh]! sm:max-h-[90vh]! rounded-t-3xl! rounded-b-none! sm:rounded-3xl! p-4! sm:p-6! gap-6! overflow-y-auto!"
        >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="text-3xl p-2.5 bg-slate-100 rounded-2xl">
                  {DOMAIN_CATALOG[activeModalDomain].icon}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-500">{activeModalDomain}</span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        DOMAIN_CATALOG[activeModalDomain].status === 'aktif'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {DOMAIN_CATALOG[activeModalDomain].status === 'aktif' ? 'Aktif' : 'Segera Hadir'}
                    </span>
                  </div>
                  <h2 id="domain-dialog-title" className="text-xl font-bold text-slate-900">
                    {DOMAIN_CATALOG[activeModalDomain].name}
                  </h2>
                  <p id="domain-dialog-description" className="text-xs text-slate-500 mt-0.5">{DOMAIN_CATALOG[activeModalDomain].description}</p>
                </div>
              </div>
              <button
                type="button"
                id="close-domain-modal"
                aria-label="Tutup Modal"
                onClick={handleCloseDomainModal}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {activeModalDomain === 'D17' && (
              <div data-testid="d17-disclaimer-panel" className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950">
                {D17_LEGAL_DISCLAIMER}
              </div>
            )}

            {/* Active Practice Level Runner if selected */}
            {activePracticeLevel && (
              <div className="flex flex-col gap-4 animate-in fade-in">
                {activePracticeLevel.domainId === 'D17' && (
                  <div data-testid="d17-disclaimer-practice" className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950">
                    {D17_LEGAL_DISCLAIMER}
                  </div>
                )}
                <div className="flex items-center justify-between bg-slate-100 px-4 py-2 rounded-2xl">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-2">
                    <Play className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Latihan Berjalan: {activePracticeLevel.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePracticeLevel(null)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    Tutup Latihan ✕
                  </button>
                </div>

                {practiceSuccessMessage && (
                  <div
                    className={`p-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 ${
                      practiceSuccessMessage.startsWith('Selamat')
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border border-rose-200 text-rose-800'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {practiceSuccessMessage.startsWith('Selamat') ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      <span>{practiceSuccessMessage}</span>
                    </div>
                    {!practiceSuccessMessage.startsWith('Selamat') && (
                      <button
                        type="button"
                        onClick={() => handleStartPractice(activePracticeLevel)}
                        className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0"
                      >
                        Ulangi
                      </button>
                    )}
                  </div>
                )}

                {/* Render Engine dynamically */}
                {activePracticeLevel.engine === 'email-editor' && 'emailConfig' in activePracticeLevel && (
                  <EmailEditor
                    key={`${activePracticeLevel.id}-${practiceAttempt}`}
                    scenarioTitle={activePracticeLevel.title}
                    scenarioBrief={activePracticeLevel.scenarioBrief}
                    initialTo={activePracticeLevel.emailConfig?.initialTo}
                    initialSubject={activePracticeLevel.emailConfig?.initialSubject}
                    initialBody={activePracticeLevel.emailConfig?.initialBody}
                    initialAttachment={activePracticeLevel.emailConfig?.initialAttachment}
                    onComplete={(res) => handlePracticeLevelComplete(activePracticeLevel, res.score)}
                  />
                )}

                {activePracticeLevel.engine === 'simulation-engine' &&
                  activePracticeLevel.simulationScenario && (
                    <SimulationEngine
                      key={`${activePracticeLevel.id}-${practiceAttempt}`}
                      scenario={{
                        ...activePracticeLevel.simulationScenario,
                        title: activePracticeLevel.title,
                        scenarioContext: 'scenarioContext' in activePracticeLevel.simulationScenario
                          ? activePracticeLevel.simulationScenario.scenarioContext
                          : 'scenarioBrief' in activePracticeLevel
                            ? activePracticeLevel.scenarioBrief
                            : activePracticeLevel.subtitle,
                      } as any}
                      onComplete={(res) => handlePracticeLevelComplete(activePracticeLevel, res.scores.total)}
                    />
                  )}

                {activePracticeLevel.engine === 'sql-practice-engine' && 'exerciseIds' in activePracticeLevel && (
                  <Suspense fallback={<div className="p-4 text-xs font-bold text-slate-600">Memuat mesin SQLite lokal...</div>}>
                    <SqlPracticeEngine
                      key={`${activePracticeLevel.id}-${practiceAttempt}`}
                      exerciseIds={activePracticeLevel.exerciseIds}
                      onComplete={(res) => handlePracticeLevelComplete(activePracticeLevel, res.score)}
                    />
                  </Suspense>
                )}

                {activePracticeLevel.engine === 'advanced-quiz-engine' &&
                  (DOMAIN_QUIZZES[activePracticeLevel.domainId]?.length ?? 0) > 0 && (
                    <AdvancedQuizEngine
                      key={`${activePracticeLevel.id}-${practiceAttempt}`}
                      questions={DOMAIN_QUIZZES[activePracticeLevel.domainId]!}
                      onComplete={(res) => handlePracticeLevelComplete(activePracticeLevel, res.score)}
                    />
                  )}
              </div>
            )}

            {/* Normal Drilldown View when not practicing */}
            {!activePracticeLevel && (
              <>
                {/* Registered Domain Pack Content */}
                {(() => {
                  const getDomainPack = (domainId: DomainId) => {
                    switch (domainId) {
                      case 'D12':
                        return { levels: D12_LEVELS, cheatsheet: D12_CHEATSHEET };
                      case 'D14':
                        return { levels: D14_LEVELS, cheatsheet: D14_CHEATSHEET };
                      case 'D15':
                        return { levels: D15_LEVELS, cheatsheet: D15_CHEATSHEET };
                      case 'D7':
                        return { levels: D7_LEVELS, cheatsheet: D7_CHEATSHEET };
                      case 'D11':
                        return { levels: D11_LEVELS, cheatsheet: D11_CHEATSHEET };
                      case 'D3':
                        return { levels: D3_LEVELS, cheatsheet: D3_CHEATSHEET };
                      case 'D6':
                        return { levels: D6_LEVELS, cheatsheet: D6_CHEATSHEET };
                      case 'D8':
                        return { levels: D8_LEVELS, cheatsheet: D8_CHEATSHEET };
                      case 'D9':
                        return { levels: D9_LEVELS, cheatsheet: D9_CHEATSHEET };
                      case 'D10':
                        return { levels: D10_LEVELS, cheatsheet: D10_CHEATSHEET };
                      case 'D4':
                        return { levels: D4_LEVELS, cheatsheet: D4_CHEATSHEET };
                      case 'D17':
                        return { levels: D17_LEVELS, cheatsheet: D17_CHEATSHEET };
                      case 'D13':
                        return { levels: D13_LEVELS, cheatsheet: D13_CHEATSHEET };
                      case 'D16':
                        return { levels: D16_LEVELS, cheatsheet: D16_CHEATSHEET };
                      default:
                        return null;
                    }
                  };

                  const pack = activeModalDomain ? getDomainPack(activeModalDomain) : null;
                  if (!pack) return null;

                  return (
                    <div className="space-y-6">
                      {/* Practice Exercises */}
                      <div>
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                          <Play className="w-4 h-4 text-emerald-700" />
                          Ruang Latihan Interaktif ({pack.levels.length} Level Terdaftar)
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {pack.levels.map((lvl) => {
                            const gate = getDomainPracticeGate(profile, lvl, getSkillById(lvl.skillId));
                            const lockReason = gate.reason === 'tier'
                              ? `Butuh Tier ${lvl.tier}; Tier saat ini ${profile.currentTier}.`
                              : gate.reason === 'prerequisites'
                                ? `Selesaikan prasyarat: ${gate.missingPrerequisites.join(', ')}.`
                                : gate.reason === 'missing-skill'
                                  ? 'Keterampilan untuk level ini belum terdaftar.'
                                  : null;

                            return (
                              <div
                                key={lvl.id}
                                data-level-id={lvl.id}
                                data-gate-reason={gate.reason ?? 'allowed'}
                                className="p-4 rounded-2xl border border-slate-200/90 bg-white hover:border-emerald-500 transition-all flex flex-col justify-between gap-3 shadow-2xs"
                              >
                                <div>
                                  <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                                    Tier {lvl.tier} • {lvl.engine}
                                  </div>
                                  <h4 className="text-xs font-bold text-slate-900 mt-1">{lvl.title}</h4>
                                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{lvl.subtitle}</p>
                                  {lockReason && (
                                    <p className="text-[11px] text-amber-800 mt-2 leading-relaxed">{lockReason}</p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={!gate.allowed}
                                  title={lockReason ?? undefined}
                                  onClick={() => handleStartPractice(lvl)}
                                  className="w-full py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  Mulai Latihan
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Cheatsheet Preview */}
                      <div>
                        {activeModalDomain === 'D17' && (
                          <div data-testid="d17-disclaimer-cheatsheet" className="mb-3 p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950">
                            {D17_LEGAL_DISCLAIMER}
                          </div>
                        )}
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-indigo-600" />
                          Lembar Contekan & Template Cepat
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {pack.cheatsheet.map((sheet: any, idx: number) => {
                            const title = sheet.title || sheet.name || `Lembar ${idx + 1}`;
                            const items: string[] = Array.isArray(sheet.items)
                              ? sheet.items.map((it: any) => (typeof it === 'string' ? it : it.label || it.title || String(it)))
                              : Array.isArray(sheet.points)
                              ? sheet.points
                              : [];
                            return (
                              <div
                                key={idx}
                                className="p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-100 text-xs"
                              >
                                <div className="font-bold text-indigo-950 mb-1">{title}</div>
                                <div className="text-[11px] text-indigo-800 space-y-1">
                                  {items.map((it: string, i: number) => (
                                    <div key={i}>• {it}</div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {(linkedLessons.length > 0 || activeModalDomain === 'D17') && (
                  <div data-testid={activeModalDomain === 'D17' ? 'd17-disclaimer-lessons' : undefined}>
                    {activeModalDomain === 'D17' && (
                      <div className="mb-3 p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950">
                        {D17_LEGAL_DISCLAIMER}
                      </div>
                    )}
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-blue-600" />
                      Pelajaran Terkait ({linkedLessons.length})
                    </h3>
                    <div className="space-y-2.5">
                      {linkedLessons.map((lesson) => (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => handleOpenLinkedLesson(lesson.id)}
                          className="w-full p-4 rounded-2xl bg-slate-50 border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition text-left flex items-start justify-between gap-4"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900">{lesson.title}</div>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{lesson.objectives[0]}</p>
                            <div className="text-[11px] text-slate-500 mt-2">
                              {lesson.estimatedMinutes} menit • {lesson.track} • Tier {lesson.tier}
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 text-[11px] font-bold shrink-0">
                            Buka Pelajaran
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {linkedCases.length > 0 && (
                  <div data-testid={activeModalDomain === 'D17' ? 'd17-disclaimer-case' : undefined}>
                    {activeModalDomain === 'D17' && (
                      <div className="mb-3 p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950">
                        {D17_LEGAL_DISCLAIMER}
                      </div>
                    )}
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-emerald-700" />
                      Studi Kasus Terkait ({linkedCases.length})
                    </h3>
                    <div className="space-y-2.5">
                      {linkedCases.map((caseItem) => (
                        <button
                          key={caseItem.id}
                          type="button"
                          onClick={() => handleOpenLinkedCase(caseItem.id)}
                          className="w-full p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50 transition text-left flex items-start justify-between gap-4"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900">{caseItem.title}</div>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{caseItem.summary}</p>
                            <div className="text-[11px] text-slate-500 mt-2">
                              {caseItem.industry} • Tier {caseItem.tier}
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-emerald-700 text-white text-[11px] font-bold shrink-0">
                            Buka Kasus
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* For Domains D1, D2, D5 */}
                {(activeModalDomain === 'D1' || activeModalDomain === 'D2' || activeModalDomain === 'D5') && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 leading-relaxed">
                      Domain ini terintegrasi penuh dengan simulator modul utama. Gunakan tautan pelajaran dan
                      kasus yang terdaftar di atas, atau lanjutkan level praktik melalui <strong>Peta Karier</strong>.
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setView('career-map');
                          handleCloseDomainModal();
                        }}
                        className="px-4 py-2.5 rounded-2xl bg-emerald-700 text-white font-bold text-xs"
                      >
                        Buka Peta Karier
                      </button>
                    </div>
                  </div>
                )}

                {/* For Coming Soon Domains */}
                {DOMAIN_CATALOG[activeModalDomain].status === 'segera-hadir' && (
                  <div className="p-8 rounded-3xl bg-slate-50 border border-dashed border-slate-200 text-center flex flex-col items-center gap-3">
                    <span className="text-4xl">{DOMAIN_CATALOG[activeModalDomain].icon}</span>
                    <h4 className="text-base font-bold text-slate-800">
                      Domain Ini Akan Hadir di Gelombang {DOMAIN_CATALOG[activeModalDomain].wave}
                    </h4>
                    <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                      Sesuai peta jalan rilis KantorKu, domain ini membutuhkan mesin atau materi yang dijadwalkan pada
                      gelombang berikutnya. Konten tidak ditampilkan sebelum terverifikasi secara penuh.
                    </p>
                  </div>
                )}
              </>
            )}
        </ModalDialog>
      )}
    </div>
  );
};
