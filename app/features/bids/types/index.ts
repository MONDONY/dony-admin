export type BidStatus = 'AWAITING_PAYMENT' | 'PENDING' | 'PAYMENT_ESCROWED' | 'ACCEPTED' | 'HANDED_OVER' | 'IN_TRANSIT' | 'ARRIVED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW' | 'PARCEL_REFUSED' | 'EXPIRED'
export type BidStatusFilter = 'TOUS' | BidStatus
export type AnnouncementStatus = 'ACTIVE' | 'FULL' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'REMOVED_BY_ADMIN'
/** Onglets de vue de la page Colis. */
export type BidView = 'ALL' | 'TODO' | 'ACTIVE' | 'RECENT' | 'COMPLETED' | 'CLOSED'
export type BidSearchScope = 'ALL' | 'TRACKING' | 'SENDER' | 'TRAVELER' | 'RECIPIENT' | 'TRIP'
export type BidAlertCode = 'DISPUTE_OPEN' | 'NO_SHOW' | 'PAYMENT_PENDING' | 'LATE'
export type PhotoStage = 'CREATION' | 'DEPART' | 'TRANSIT' | 'ARRIVEE' | 'REFUSAL' | 'DISPUTE'
/** Colis ordinaire, ou achat en ligne livré chez le voyageur (`ParcelKind` côté back). */
export type ParcelKind = 'STANDARD' | 'SHOPPING'
export type TimelineKind = 'SCAN' | 'PHOTO' | 'PAYMENT' | 'EVENT'

export interface AdminBidListItem {
  id: string; status: BidStatus; announcementId: string
  senderName: string | null; travelerName: string | null; corridor: string
  /** netEur est dans `currency` (devise de l'annonce), null pour une demande sans prix négocié. */
  weightKg: number; netEur: number | null; currency: string | null; paymentMethod: string; createdAt: string
  /** Back « réorganisation Colis » : absents (`undefined`) face à un ancien back, null si non renseignés. */
  senderId?: string | null; travelerId?: string | null; recipientName?: string | null
  departureDate?: string | null; updatedAt?: string | null
  alert?: BidAlertCode | null
  /** N° de suivi et contenu du colis, si le back les expose dans la liste (sinon la table affiche « — »). */
  trackingNumber?: string | null; contentCategory?: string | null
  /** Absent (`undefined`) : le back ne sait pas filtrer sur le type, le filtre n'est pas proposé. */
  parcelKind?: ParcelKind | null
}
/** Trajet du colis : l'annonce du voyageur (back yadony-back « fiche colis »). */
export interface AdminBidTrip {
  announcementId: string; status: string | null
  departureCity: string | null; arrivalCity: string | null
  departureCountryCode: string | null; arrivalCountryCode: string | null
  departureDate: string | null; departureTime: string | null; departureAt: string | null
  arrivalDate: string | null; arrivalTime: string | null; timezone: string | null
  pickupAddressLabel: string | null; deliveryAddressLabel: string | null
  transportMode: string | null
  totalKg: number | null; availableKg: number | null; reservedKg: number | null; capacityUnit: string | null
  pricePerKg: number | null
  tripGroupId: string | null; tripLegIndex: number | null
  handoverDeadline: string | null
  otherBidsCount: number
}
/**
 * Expéditeur ou voyageur. Sans USER_VIEW, le back ne renvoie que l'identité (statuts et
 * téléphone à null). Les champs de versement ne concernent que le voyageur.
 */
export interface AdminBidParty {
  id: string; name: string | null; username: string | null; phoneMasked: string | null
  status: string | null; kycStatus: string | null
  stripeAccountStatus: string | null; stripeConnectUsable: boolean | null
  mobileMoneyStatus: string | null; mobileMoneyUsable: boolean | null
}
export interface AdminBidMoney {
  paymentId: string; status: string | null; rail: string | null
  amountCents: number; commissionCents: number; refundedCents: number; currency: string | null
  capturedAt: string | null; escrowReleasedAt: string | null; payoutHeldAt: string | null; disputed: boolean
}
export interface AdminBidLinks {
  negotiationThreadId: string | null; disputeId: string | null; disputeStatus: string | null
  /** Identifiant Firestore : celui de la page Modération. */
  conversationId: string | null; cancellationId: string | null
}
export interface AdminBidMilestones {
  handoverLocation: string | null; handoverDeadline: string | null
  arrivedAt: string | null; deliveredAt: string | null; noShowAt: string | null; returnedAt: string | null
}
/**
 * Fiche colis. Les champs après `refusalReason` viennent du back « fiche colis » : absents
 * (`undefined`) face à un ancien back, la section concernée affiche « non disponible ».
 */
export interface AdminBidDetail extends AdminBidListItem {
  contentCategory: string | null; recipientName: string | null
  trackingNumber: string | null; commissionRate: number | null; refusalReason: string | null
  description?: string | null
  trip?: AdminBidTrip | null
  sender?: AdminBidParty | null
  traveler?: AdminBidParty | null
  recipient?: { name: string | null; phoneMasked: string | null } | null
  /** null : aucun paiement en ligne, ou pas le droit PAYMENT_VIEW. */
  money?: AdminBidMoney | null
  links?: AdminBidLinks | null
  confirmationCodePresent?: boolean | null
  photoUrls?: string[] | null
  milestones?: AdminBidMilestones | null
  /** null : pas le droit DISPUTE_VIEW ; undefined : ancien back. */
  incidents?: AdminBidIncidents | null
  alert?: BidAlertCode | null
  /** Achat en ligne ; absent pour un colis ordinaire ou face à un ancien back. */
  shopping?: AdminBidShopping | null
}
/** Capture d'écran d'une boutique : NONE, MASKED (droit manquant), AVAILABLE (`url` signée) ou PURGED. */
export interface AdminBidShoppingCapture { status: string; url?: string | null }
export interface AdminBidShoppingItem {
  id: string; name: string; quantity: number; options?: string | null
  priceAmount?: number | null; priceCurrency?: string | null; productUrl?: string | null; imageUrl?: string | null
}
export interface AdminBidShoppingOrder {
  id: string; orderNumber?: string | null; amount?: number | null; currency?: string | null; orderedAt?: string | null
  expectedDeliveryDate?: string | null; trackingUrl?: string | null; capture?: AdminBidShoppingCapture | null
  /** Un lien de suivi existe, réservé à USER_VIEW : la page du transporteur montre souvent où habite le voyageur. */
  trackingMasked?: boolean | null
}
export interface AdminBidShoppingAddress {
  label?: string | null; street?: string | null; extra?: string | null; postalCode?: string | null; city?: string | null
  country?: string | null; recipientName?: string | null
  /** Numéro que le voyageur a choisi pour le livreur, pas celui de son compte. */
  phone?: string | null
}
/** Achat en ligne d'un colis. Le back omet les champs vides (`undefined`). */
export interface AdminBidShopping {
  state: string; merchantName?: string | null; merchantCode?: string | null; expectedDeliveryDate?: string | null
  consentAt?: string | null
  /** NOT_GIVEN, MASKED (droit manquant), VISIBLE ou ERASED ; `address` seulement si VISIBLE. */
  addressStatus: string; address?: AdminBidShoppingAddress | null; addressRevealedAt?: string | null
  cartUrl?: string | null; cartCapture?: AdminBidShoppingCapture | null
  items?: AdminBidShoppingItem[] | null; orders?: AdminBidShoppingOrder[] | null
  /** Absent tant que le voyageur n'a rien déclaré. */
  reception?: {
    receivedAt?: string | null; weightKg?: number | null; conform?: boolean | null
    problemReason?: string | null; problemComment?: string | null; photoUrls?: string[] | null; photosPurged?: boolean | null
  } | null
  /** Absent si le colis n'a jamais été reporté ; sans `deferredAt`, il a été ajouté à un autre voyage. */
  deferral?: { deferredAt?: string | null; count: number; waitChosenAt?: string | null } | null
  /** Carton arrivé alors que le colis est terminé. */
  stray?: { arrivedAt?: string | null; comment?: string | null; photoUrls?: string[] | null; photosPurged?: boolean | null } | null
}
export interface AdminBidDisputeIncident {
  id: string; type: string | null; status: string | null; createdAt: string | null
  resolvedAt: string | null; resolutionType: string | null
}
export interface AdminBidCancellationIncident {
  id: string; scope: string | null; noShowStatus: string | null; reason: string | null; createdAt: string | null
}
export interface AdminBidIncidents { disputes: AdminBidDisputeIncident[]; cancellations: AdminBidCancellationIncident[] }
export interface BidTimelineEntry {
  at: string; kind: TimelineKind; label: string
  detail?: string | null; photoUrl?: string | null; gpsLat?: number | null; gpsLon?: number | null
  /** Back « fiche colis » : origine de l'entrée et auteur. */
  source?: 'TRACKING' | 'AUDIT' | 'PAYMENT' | 'BID' | null
  actorKind?: 'ADMIN' | 'USER' | null
  actorLabel?: string | null
}
export interface AdminBidTimeline { bidId: string; entries: BidTimelineEntry[] }
export interface AdminAnnouncementListItem {
  id: string; status: AnnouncementStatus; travelerName: string | null
  corridor: string; departureDate: string; availableKg: number; pricePerKg: number
  /** Devise du prix au kilo (code ISO). */
  currency: string | null
  /** Voyage à plusieurs étapes (FLUTTER-4D) : identifiant commun aux étapes. Absent (ancien back) ou null hors voyage. */
  tripGroupId?: string | null
  /** Rang de l'étape dans son voyage, à partir de 1. */
  tripLegIndex?: number | null
  /** Nombre d'étapes encore présentes dans le voyage. */
  tripLegCount?: number | null
}
export interface AdminBidPage { content: AdminBidListItem[]; totalElements: number; totalPages: number; number: number; size: number }
export interface AdminAnnouncementPage { content: AdminAnnouncementListItem[]; totalElements: number; totalPages: number; number: number; size: number }
export interface BidsFilterState {
  status: BidStatusFilter; announcementId: string | null; query: string; scope: BidSearchScope
  view: BidView; paymentMethod: string | null; content: string; alert: BidAlertCode | null
  dateFrom: string | null; dateTo: string | null; parcelKind: ParcelKind | null
}
export interface AdminBidCounts {
  todo: number; active: number; recent: number; completed: number; closed: number; all: number
  alerts: { disputeOpen: number; noShow: number; paymentPending: number; late: number }
}
export interface SuggestPerson { id: string; name: string; count: number }
export interface AdminBidSuggest {
  senders: SuggestPerson[]; travelers: SuggestPerson[]
  recipients: { name: string; count: number }[]
  trips: { label: string; departureCity: string | null; arrivalCity: string | null; count: number }[]
  parcels: { bidId: string; trackingNumber: string | null; status: string; content: string | null }[]
}
export interface AdminBidPhoto { id: string; stage: PhotoStage; label: string; at: string; url: string; gpsLabel?: string | null }
export interface AdminBidPhotos { bidId: string; photos: AdminBidPhoto[] }
