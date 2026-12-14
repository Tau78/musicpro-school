"use client";

import { useState, type ReactNode } from "react";

import {
  SettingsPageHeader,
  SettingsPanel,
  SettingsSectionTabs,
} from "@/components/admin/settings-page-chrome";

type TeacherSettingsTab = "profilo" | "orari" | "calendario";

const TABS: { id: TeacherSettingsTab; label: string }[] = [
  { id: "profilo", label: "Profilo" },
  { id: "orari", label: "Disponibilità" },
  { id: "calendario", label: "Calendario" },
];

export function TeacherSettingsPanel({
  profilo,
  orari,
  calendario,
}: {
  profilo: ReactNode;
  orari: ReactNode;
  calendario: ReactNode;
}) {
  const [tab, setTab] = useState<TeacherSettingsTab>("profilo");

  return (
    <div className="min-w-0 max-w-full space-y-3">
      <SettingsPageHeader
        title="Scuola"
        description="Dati docente, orari settimanali e collegamento calendario."
      />
      <SettingsSectionTabs tabs={TABS} value={tab} onChange={setTab} />
      <SettingsPanel className="p-4 sm:p-6">
        {tab === "profilo" ? profilo : null}
        {tab === "orari" ? orari : null}
        {tab === "calendario" ? calendario : null}
      </SettingsPanel>
    </div>
  );
}
