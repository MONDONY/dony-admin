export type ExportType = 'transactions' | 'users' | 'disputes' | 'payouts' | 'announcements' | 'package-requests'

export interface ExportFilterState {
  type: ExportType
  from: string | null
  to: string | null
  /** Statuts de l'enum séparés par des virgules (annonces et demandes) ; null = tous. */
  status: string | null
}

export const EXPORT_TYPES: { value: ExportType; label: string }[] = [
  { value: 'transactions', label: 'Transactions' },
  { value: 'users', label: 'Utilisateurs' },
  { value: 'disputes', label: 'Litiges' },
  { value: 'payouts', label: 'Versements fonds de garantie' },
  { value: 'announcements', label: 'Annonces (trajets)' },
  { value: 'package-requests', label: 'Demandes d\'envoi' },
]

export interface ExportStatusOption { value: string | null; label: string }

/** Filtres de statut proposés, par type (valeurs de AnnouncementStatus / PackageRequestStatus du back). */
export const EXPORT_STATUS_OPTIONS: Partial<Record<ExportType, ExportStatusOption[]>> = {
  announcements: [
    { value: null, label: 'Tous les statuts' },
    { value: 'ACTIVE,FULL,IN_PROGRESS', label: 'En cours (publiés, complets, en route)' },
    { value: 'COMPLETED', label: 'Terminés' },
    { value: 'CANCELLED,REMOVED_BY_ADMIN', label: 'Annulés ou retirés' },
    { value: 'DRAFT', label: 'Brouillons' },
  ],
  'package-requests': [
    { value: null, label: 'Tous les statuts' },
    { value: 'OPEN,NEGOTIATING,ACCEPTED', label: 'En cours (ouvertes, en négociation, acceptées)' },
    { value: 'COMPLETED', label: 'Terminées' },
    { value: 'EXPIRED,CANCELLED,REMOVED_BY_ADMIN', label: 'Expirées, annulées ou retirées' },
    { value: 'DRAFT', label: 'Brouillons' },
  ],
}

/** Sur quelle date portent « Du » et « Au » : le départ pour les annonces, la création sinon. */
export const EXPORT_DATE_KIND: Partial<Record<ExportType, string>> = {
  announcements: 'Départ',
  'package-requests': 'Créées',
}
