import React, { useState, useEffect, useMemo } from 'react';
import {
  Lock,
  Plus,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  Users,
  UserPlus,
  Settings,
  Database,
  Calendar,
  Sparkles,
  Share2,
  Edit3,
  LogOut,
  Phone,
  Table,
  ClipboardList,
  Search,
  MessageCircle,
  AlertTriangle,
  X,
  UserCheck,
  CheckCircle2,
  XCircle,
  Clock,
  FileSpreadsheet,
  Bell,
  Smartphone,
  Send,
  Volume2,
  ShieldCheck,
  CheckCheck,
  Download,
  Upload,
  FileText,
  Church,
  Utensils,
  PartyPopper,
  Gift,
  Camera,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
} from 'lucide-react';
import {
  AdminDevice,
  AttendanceStatus,
  EventScope,
  EventTable,
  FamilyGroup,
  FirestoreInitStatus,
  GlobalInvitationSettings,
  InvitationAudience,
  InvitationMember,
  InvitationRecord,
  MemberRole,
  RsvpAlertRecord,
  assignInvitationToTable,
  buildInvitationGreetingMessage,
  bulkImportInvitationsFromCsv,
  calculateTableOccupancy,
  clearGuestDatabase,
  deleteAlertRecord,
  deleteFamilyGroup,
  deleteInvitationRecord,
  deleteTable,
  formatDeadlineLabel,
  generateInvitationToken,
  getLocalDeviceId,
  initializeFirestoreSettings,
  isKidsInvitation,
  markAlertAsRead,
  markAllAlertsAsRead,
  registerAdminDevice,
  repairDatabaseUtf8Encoding,
  resolveEventDetails,
  runOneTimeGuestDbResetIfNeeded,
  subscribeToAlerts,
  subscribeToDashboardData,
  unregisterAdminDevice,
  updateGlobalSettings,
  updatePersonPhone,
  upsertFamilyGroup,
  upsertInvitationRecord,
  upsertTable,
  verifyDashboardPin,
} from '../services/invitationService';
import {
  CsvParseSummary,
  buildGuestCsvTemplate,
  decodeCsvArrayBuffer,
  parseGuestCsvFile,
} from '../utils/guestCsvImporter';
import {
  GalleryMediaItem,
  deleteGalleryMedia,
  formatMediaFileSize,
  subscribeToGalleryMedia,
} from '../services/galleryService';
import {
  getFirebaseCredentials,
  isFirebaseConnected,
  saveRuntimeFirebaseCredentials,
} from '../config/firebaseConfig';
import { invitationConfig } from '../config/invitationConfig';
import { ambientAudio } from '../audio/AmbientAudio';

const SESSION_AUTH_KEY = 'cg_dashboard_unlocked_v1';

interface FlattenedGuest {
  uniqueId: string;
  name: string;
  isPlusOne: boolean;
  memberId?: string;
  plusOneIndex?: number;
  status: AttendanceStatus;
  invitationId: string;
  invitationTitle: string;
  token: string;
  phone?: string;
  tableId?: string | null;
  familyGroupId?: string | null;
  familyName?: string;
  eventScope?: EventScope;
  audienceType: InvitationAudience;
  memberRole: MemberRole;
}

export const DashboardPage: React.FC = () => {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    return sessionStorage.getItem(SESSION_AUTH_KEY) === 'true';
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);

  // Real-time Dashboard State
  const [settings, setSettings] = useState<GlobalInvitationSettings>({
    dashboardPin: '2026',
    rsvpDeadline: '2026-11-25T23:59',
    eventPlace: invitationConfig.eventDetails.receptionPlace,
    eventAddress: invitationConfig.eventDetails.receptionAddress,
    eventMapsUrl: invitationConfig.eventDetails.receptionMapsUrl,
    sameLocationForBaptism: false,
    baptismPlace: invitationConfig.eventDetails.baptismPlace,
    baptismAddress: invitationConfig.eventDetails.baptismAddress,
    baptismMapsUrl: invitationConfig.eventDetails.baptismMapsUrl,
    adminPhoneDad: '',
    adminPhoneMom: '',
    adminDevices: [],
    updatedAt: '',
  });
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [tables, setTables] = useState<EventTable[]>([]);
  const [activeTab, setActiveTab] = useState<
    | 'guests'
    | 'alerts'
    | 'tables'
    | 'invitations'
    | 'families'
    | 'gallery'
    | 'settings'
  >('guests');
  const [dbResetBanner, setDbResetBanner] = useState('');

  // Public Photo/Video Gallery Controls & Moderation
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [galleryError, setGalleryError] = useState('');
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'image' | 'video'>(
    'all'
  );
  const [galleryNotice, setGalleryNotice] = useState('');
  const [galleryLightboxItem, setGalleryLightboxItem] =
    useState<GalleryMediaItem | null>(null);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [copiedGalleryUrl, setCopiedGalleryUrl] = useState(false);

  // Real-time Alerts and Notifications
  const [alerts, setAlerts] = useState<RsvpAlertRecord[]>([]);
  const [activeToast, setActiveToast] = useState<RsvpAlertRecord | null>(null);
  const [adminPhoneDad, setAdminPhoneDad] = useState('');
  const [adminPhoneMom, setAdminPhoneMom] = useState('');
  const [deviceNickname, setDeviceNickname] = useState('Celular de Papá');
  const [notificationPerm, setNotificationPerm] =
    useState<NotificationPermission>(() => {
      return typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'default';
    });

  const [copiedId, setCopiedId] = useState<string | null>(null);

  // ==================== LISTA GENERAL DE INVITADOS FILTROS ====================
  const [guestSearch, setGuestSearch] = useState('');
  const [guestStatusFilter, setGuestStatusFilter] = useState<
    'ALL' | 'attending' | 'declined' | 'pending'
  >('ALL');
  const [guestTableFilter, setGuestTableFilter] = useState<string>('ALL');
  const [guestFamilyFilter, setGuestFamilyFilter] = useState<string>('ALL');
  const [guestScopeFilter, setGuestScopeFilter] = useState<
    'ALL' | 'full' | 'party_only'
  >('ALL');
  const [guestAudienceFilter, setGuestAudienceFilter] = useState<
    'ALL' | 'kids_with_adult' | 'adults_only'
  >('ALL');
  const [guestViewMode, setGuestViewMode] = useState<
    'by-person' | 'by-invitation' | 'by-family'
  >('by-person');

  // Quick Inline Phone Editing for a specific person
  const [quickPhoneGuestId, setQuickPhoneGuestId] = useState<string | null>(null);
  const [quickPhoneValue, setQuickPhoneValue] = useState('');

  // ==================== FORMULARIO DE INVITACIONES ====================
  const [editingId, setEditingId] = useState<string | null>(null);
  const [displayTitle, setDisplayTitle] = useState('');
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>('');
  const [invEventScope, setInvEventScope] = useState<EventScope>('full');
  const [invAudienceType, setInvAudienceType] =
    useState<InvitationAudience>('adults_only');
  const [maxPlusOnes, setMaxPlusOnes] = useState<0 | 1 | 2 | 3>(0);
  const [customToken, setCustomToken] = useState('');
  const [memberNames, setMemberNames] = useState<string[]>(['']);
  const [memberRoles, setMemberRoles] = useState<MemberRole[]>(['adult']);
  const [memberPhones, setMemberPhones] = useState<string[]>(['']);
  const [invPhone, setInvPhone] = useState('');
  const [invTableId, setInvTableId] = useState<string>('');
  const [formFeedback, setFormFeedback] = useState('');

  // ==================== FORMULARIO DE MESAS ====================
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [tableName, setTableName] = useState('');
  const [tableCapacity, setTableCapacity] = useState<number>(8);
  const [tableNotes, setTableNotes] = useState('');
  const [tableFormFeedback, setTableFormFeedback] = useState('');

  // ==================== FORMULARIO DE FAMILIAS ====================
  const [newFamilyName, setNewFamilyName] = useState('');

  // ==================== SETTINGS & FIREBASE ====================
  const [deadlineInput, setDeadlineInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [eventDateInput, setEventDateInput] = useState(
    invitationConfig.eventDetails.date
  );
  const [massTimeInput, setMassTimeInput] = useState(
    invitationConfig.eventDetails.massTime
  );
  const [massPlaceInput, setMassPlaceInput] = useState(
    invitationConfig.eventDetails.baptismPlace
  );
  const [massAddressInput, setMassAddressInput] = useState(
    invitationConfig.eventDetails.baptismAddress
  );
  const [massMapsUrlInput, setMassMapsUrlInput] = useState(
    invitationConfig.eventDetails.baptismMapsUrl
  );
  const [lunchTimeInput, setLunchTimeInput] = useState(
    invitationConfig.eventDetails.lunchTime
  );
  const [sameLocationForLunchInput, setSameLocationForLunchInput] =
    useState(true);
  const [lunchPlaceInput, setLunchPlaceInput] = useState(
    invitationConfig.eventDetails.lunchPlace
  );
  const [lunchAddressInput, setLunchAddressInput] = useState(
    invitationConfig.eventDetails.lunchAddress
  );
  const [lunchMapsUrlInput, setLunchMapsUrlInput] = useState(
    invitationConfig.eventDetails.lunchMapsUrl
  );
  const [partyTimeInput, setPartyTimeInput] = useState(
    invitationConfig.eventDetails.receptionTime
  );
  const [eventPlaceInput, setEventPlaceInput] = useState(
    invitationConfig.eventDetails.receptionPlace
  );
  const [eventAddressInput, setEventAddressInput] = useState(
    invitationConfig.eventDetails.receptionAddress
  );
  const [eventMapsUrlInput, setEventMapsUrlInput] = useState(
    invitationConfig.eventDetails.receptionMapsUrl
  );
  const [giftNoteEnabledInput, setGiftNoteEnabledInput] = useState(true);
  const [giftNoteTitleInput, setGiftNoteTitleInput] = useState(
    invitationConfig.eventDetails.giftNoteTitle
  );
  const [giftNoteTextInput, setGiftNoteTextInput] = useState(
    invitationConfig.eventDetails.giftNote
  );
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');
  const [clearTablesToo, setClearTablesToo] = useState(false);
  const [clearingDb, setClearingDb] = useState(false);
  const [repairingUtf8, setRepairingUtf8] = useState(false);
  const [utf8RepairMsg, setUtf8RepairMsg] = useState('');

  // ==================== IMPORTAR LISTA DESDE CSV ====================
  const [showCsvImportModal, setShowCsvImportModal] = useState(false);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvSummary, setCsvSummary] = useState<CsvParseSummary | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);

  const existingCreds = getFirebaseCredentials();
  const [fbApiKey, setFbApiKey] = useState(existingCreds?.apiKey ?? '');
  const [fbProjectId, setFbProjectId] = useState(
    existingCreds?.projectId ?? ''
  );
  const [fbAuthDomain, setFbAuthDomain] = useState(
    existingCreds?.authDomain ?? ''
  );
  const [fbAppId, setFbAppId] = useState(existingCreds?.appId ?? '');
  const [firestoreInit, setFirestoreInit] =
    useState<FirestoreInitStatus | null>(null);

  // Immediately initialize settings/general (PIN & deadline) in Firestore on page load
  useEffect(() => {
    void initializeFirestoreSettings().then((res) => {
      setFirestoreInit(res);
    });
  }, []);

  // Run safe one-time guest DB reset when dashboard unlocks (migrates old demo/test guests)
  useEffect(() => {
    if (!unlocked) return;
    let active = true;
    void runOneTimeGuestDbResetIfNeeded().then((didReset) => {
      if (didReset && active) {
        setDbResetBanner(
          '✓ La base de datos de invitados fue vaciada correctamente. Ya puedes registrar tus nuevos invitados.'
        );
      }
    });
    return () => {
      active = false;
    };
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked) return;
    const unsub = subscribeToDashboardData((data) => {
      setSettings(data.settings);
      setDeadlineInput(data.settings.rsvpDeadline);
      setNewPinInput(data.settings.dashboardPin);
      const resolved = resolveEventDetails(data.settings);
      setEventDateInput(resolved.eventDate);
      setMassTimeInput(resolved.massTime);
      setMassPlaceInput(resolved.massPlace);
      setMassAddressInput(resolved.massAddress);
      setMassMapsUrlInput(resolved.massMapsUrl);
      setLunchTimeInput(resolved.lunchTime);
      setSameLocationForLunchInput(
        Boolean(
          data.settings.sameLocationForLunch ??
            data.settings.sameLocationForBaptism ??
            true
        )
      );
      setLunchPlaceInput(resolved.lunchPlace);
      setLunchAddressInput(resolved.lunchAddress);
      setLunchMapsUrlInput(resolved.lunchMapsUrl);
      setPartyTimeInput(resolved.partyTime);
      setEventPlaceInput(resolved.partyPlace);
      setEventAddressInput(resolved.partyAddress);
      setEventMapsUrlInput(resolved.partyMapsUrl);
      setGiftNoteEnabledInput(resolved.giftNoteEnabled);
      setGiftNoteTitleInput(resolved.giftNoteTitle);
      setGiftNoteTextInput(resolved.giftNoteText);
      if (data.settings.adminPhoneDad !== undefined) {
        setAdminPhoneDad(data.settings.adminPhoneDad);
      }
      if (data.settings.adminPhoneMom !== undefined) {
        setAdminPhoneMom(data.settings.adminPhoneMom);
      }
      setFamilies(data.families);
      setInvitations(data.invitations);
      setTables(data.tables);
    });
    return () => unsub();
  }, [unlocked]);

  const eventInfo = useMemo(() => resolveEventDetails(settings), [settings]);

  // Real-time listener for RSVP alerts from Firestore / local storage
  useEffect(() => {
    if (!unlocked) return;
    const unsub = subscribeToAlerts((incomingAlerts) => {
      setAlerts(incomingAlerts);
    });
    return () => unsub();
  }, [unlocked]);

  // Real-time listener for guest gallery photos & videos
  useEffect(() => {
    if (!unlocked) return;
    const unsub = subscribeToGalleryMedia((items, loading, err) => {
      setGalleryItems(items);
      setGalleryLoading(loading);
      setGalleryError(err || '');
    });
    return () => unsub();
  }, [unlocked]);

  const galleryPhotoCount = useMemo(
    () => galleryItems.filter((item) => item.type === 'image').length,
    [galleryItems]
  );
  const galleryVideoCount = useMemo(
    () => galleryItems.filter((item) => item.type === 'video').length,
    [galleryItems]
  );
  const filteredGalleryItems = useMemo(() => {
    if (galleryFilter === 'all') return galleryItems;
    return galleryItems.filter((item) => item.type === galleryFilter);
  }, [galleryItems, galleryFilter]);

  const handleToggleGallerySetting = async (
    key:
      | 'galleryEnabled'
      | 'galleryPublicViewEnabled'
      | 'galleryUploadsEnabled',
    nextValue: boolean,
    label: string
  ) => {
    setGalleryNotice('');
    try {
      await updateGlobalSettings({ [key]: nextValue });
      setGalleryNotice(
        `${label}: ${nextValue ? 'ACTIVADO ✓' : 'DESACTIVADO'}.`
      );
      setTimeout(() => setGalleryNotice(''), 3200);
    } catch (err) {
      setGalleryError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la configuración del álbum.'
      );
    }
  };

  const handleDeleteGalleryItem = async (item: GalleryMediaItem) => {
    const confirmed = window.confirm(
      `¿Eliminar ${
        item.type === 'video' ? 'el video' : 'la foto'
      } compartido por ${item.uploaderName}? Esta acción no se puede deshacer.`
    );
    if (!confirmed) return;

    setDeletingMediaId(item.id);
    setGalleryError('');
    try {
      await deleteGalleryMedia(item);
      if (galleryLightboxItem?.id === item.id) {
        setGalleryLightboxItem(null);
      }
      setGalleryNotice('Recuerdo eliminado del álbum.');
      setTimeout(() => setGalleryNotice(''), 3000);
    } catch (err) {
      setGalleryError(
        err instanceof Error ? err.message : 'No se pudo eliminar el archivo.'
      );
    } finally {
      setDeletingMediaId(null);
    }
  };

  // Combined alerts: combines /alerts collection + lastAlert backup on invitations
  const displayAlerts = useMemo(() => {
    const map = new Map<string, RsvpAlertRecord>();
    alerts.forEach((a) => map.set(a.id, a));
    invitations.forEach((inv) => {
      if (inv.lastAlert) {
        const existing = map.get(inv.lastAlert.id);
        if (!existing) {
          map.set(inv.lastAlert.id, inv.lastAlert);
        }
      }
    });
    const list = Array.from(map.values());
    list.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    return list;
  }, [alerts, invitations]);

  // Real-time listener for RSVP alerts with sound & native device notifications
  const previousAlertIdsRef = React.useRef<Set<string>>(new Set());
  const initialAlertsLoadedRef = React.useRef<boolean>(false);

  useEffect(() => {
    if (!unlocked) return;
    if (displayAlerts.length === 0) return;

    if (!initialAlertsLoadedRef.current) {
      initialAlertsLoadedRef.current = true;
      previousAlertIdsRef.current = new Set(displayAlerts.map((a) => a.id));
      return;
    }

    const newAlerts = displayAlerts.filter(
      (a) => !previousAlertIdsRef.current.has(a.id)
    );

    if (newAlerts.length > 0) {
      const latest = newAlerts[0];
      ambientAudio.playNotificationChime();
      setActiveToast(latest);
      setTimeout(() => setActiveToast(null), 7000);

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`🌟 Confirmación: ${latest.displayTitle}`, {
            body: latest.summary,
            icon: '/favicon.ico',
          });
        } catch (e) {
          console.warn('Native notification error:', e);
        }
      }
    }

    previousAlertIdsRef.current = new Set(displayAlerts.map((a) => a.id));
  }, [unlocked, displayAlerts]);

  const thisDeviceId = useMemo(() => getLocalDeviceId(), []);
  const registeredDevices = useMemo(
    () => settings.adminDevices || [],
    [settings.adminDevices]
  );
  const isThisDeviceRegistered = useMemo(() => {
    return registeredDevices.some((d) => d.id === thisDeviceId);
  }, [registeredDevices, thisDeviceId]);

  const handleRegisterThisDevice = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      alert(
        'Este navegador no soporta notificaciones de sistema. En iPhone, asegúrate de guardar la página en Pantalla de Inicio (PWA) o usar iOS 16.4+'
      );
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPerm(permission);

      if (permission === 'granted') {
        const nick = deviceNickname.trim() || 'Celular Autorizado';
        await registerAdminDevice({
          id: thisDeviceId,
          name: nick,
          platform: navigator.userAgent.includes('iPhone')
            ? 'iPhone (iOS)'
            : navigator.userAgent.includes('Android')
            ? 'Android'
            : navigator.platform || 'Móvil',
          registeredAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        });

        ambientAudio.playNotificationChime();
        try {
          new Notification('🔔 ¡Notificaciones Activadas!', {
            body: `Este celular (${nick}) recibirá alertas cuando un invitado confirme su asistencia.`,
            icon: '/favicon.ico',
          });
        } catch {
          // ignore
        }
        alert(`✅ ¡Notificaciones activadas con éxito para "${nick}"!`);
      } else {
        alert(
          '⚠️ Permiso no concedido. Para activarlas en tu celular, ve a la configuración del navegador (Chrome o Safari) y permite las notificaciones para este sitio.'
        );
      }
    } catch (e) {
      alert('Error al solicitar permiso de notificaciones: ' + String(e));
    }
  };

  const handleUnregisterDevice = async (devId: string) => {
    if (
      !window.confirm(
        '¿Deseas desvincular este dispositivo de la lista de teléfonos autorizados?'
      )
    )
      return;
    await unregisterAdminDevice(devId);
  };

  const handleTestChime = () => {
    ambientAudio.playNotificationChime();
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification('🔔 Prueba de Sonido y Alerta', {
          body: '¡Todo listo! Tu celular reproducirá esta alerta cuando un invitado confirme.',
          icon: '/favicon.ico',
        });
      } catch {
        // ignore
      }
    }
  };

  const handleSaveAdminPhones = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateGlobalSettings({
      adminPhoneDad: adminPhoneDad.trim(),
      adminPhoneMom: adminPhoneMom.trim(),
    });
    alert('✅ Teléfonos de WhatsApp de Papá y Mamá guardados con éxito.');
  };

  const handleForwardAlertWhatsApp = (
    target: 'dad' | 'mom',
    al: RsvpAlertRecord
  ) => {
    const targetPhone =
      target === 'dad' ? settings.adminPhoneDad : settings.adminPhoneMom;
    const cleanPhone = cleanPhoneNumber(targetPhone);
    const text = `🔔 *Alerta de Confirmación de Christopher Gabriel:*\n\n${al.summary}\n\n📅 Fecha: ${new Date(
      al.timestamp
    ).toLocaleString()}${
      al.details.notes ? `\n💬 Mensaje del invitado: "${al.details.notes}"` : ''
    }`;
    let waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    if (cleanPhone.length >= 8) {
      waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
    }
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleMarkAlertRead = async (alertId: string) => {
    await markAlertAsRead(alertId);
  };

  const handleMarkAllRead = async () => {
    await markAllAlertsAsRead();
  };

  const handleDeleteAlert = async (alertId: string) => {
    if (!window.confirm('¿Deseas eliminar este registro de alerta?')) return;
    await deleteAlertRecord(alertId);
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setVerifyingPin(true);
    try {
      const ok = await verifyDashboardPin(pinInput);
      if (ok) {
        sessionStorage.setItem(SESSION_AUTH_KEY, 'true');
        setUnlocked(true);
      } else {
        setPinError('PIN incorrecto. Verifica el PIN en Firebase.');
      }
    } catch {
      setPinError('Error al verificar el PIN.');
    } finally {
      setVerifyingPin(false);
    }
  };

  // ==================== RESUMEN Y MÉTRICAS CALCULADAS ====================
  const stats = useMemo(() => {
    let totalMembers = 0;
    let attendingMembers = 0;
    let declinedMembers = 0;
    let pendingMembers = 0;
    let totalPlusOnesConfirmed = 0;

    let fullScopeAttending = 0;
    let partyOnlyScopeAttending = 0;
    let fullScopeInvs = 0;
    let partyOnlyScopeInvs = 0;

    let kidsInvitations = 0;
    let adultsInvitations = 0;
    let attendingKids = 0;
    let attendingAdults = 0;

    invitations.forEach((inv) => {
      const isPartyOnly = inv.eventScope === 'party_only';
      if (isPartyOnly) partyOnlyScopeInvs++;
      else fullScopeInvs++;

      const kidsInv = isKidsInvitation(inv);
      if (kidsInv) kidsInvitations++;
      else adultsInvitations++;

      let anyAttending = false;
      let attendingInThisInv = 0;

      inv.members.forEach((m) => {
        totalMembers++;
        const role: MemberRole = m.role || (kidsInv ? 'child' : 'adult');
        if (m.status === 'attending') {
          attendingMembers++;
          attendingInThisInv++;
          anyAttending = true;
          if (role === 'child') attendingKids++;
          else attendingAdults++;
        } else if (m.status === 'declined') {
          declinedMembers++;
        } else {
          pendingMembers++;
        }
      });

      const plusCount =
        anyAttending && inv.selectedPlusOnesCount > 0
          ? inv.selectedPlusOnesCount
          : 0;
      totalPlusOnesConfirmed += plusCount;
      attendingAdults += plusCount;

      const totalAttForThisInv = attendingInThisInv + plusCount;
      if (isPartyOnly) {
        partyOnlyScopeAttending += totalAttForThisInv;
      } else {
        fullScopeAttending += totalAttForThisInv;
      }
    });

    const attendingTotal = attendingMembers + totalPlusOnesConfirmed;
    const totalPeople = totalMembers + totalPlusOnesConfirmed;

    // Calcular cuántas personas que asisten ya tienen mesa asignada
    let attendingWithTable = 0;
    invitations.forEach((inv) => {
      if (inv.tableId) {
        const attMembers = inv.members.filter(
          (m) => m.status === 'attending'
        ).length;
        const plus = attMembers > 0 ? inv.selectedPlusOnesCount : 0;
        attendingWithTable += attMembers + plus;
      }
    });

    return {
      totalInvitations: invitations.length,
      totalMembers,
      totalPeople,
      attendingTotal,
      attendingMembers,
      totalPlusOnesConfirmed,
      declinedMembers,
      pendingMembers,
      attendingWithTable,
      attendingWithoutTable: Math.max(0, attendingTotal - attendingWithTable),
      fullScopeInvs,
      partyOnlyScopeInvs,
      fullScopeAttending,
      partyOnlyScopeAttending,
      kidsInvitations,
      adultsInvitations,
      attendingKids,
      attendingAdults,
    };
  }, [invitations]);

  // Métricas generales de mesas
  const tableMetrics = useMemo(() => {
    let totalSalonCapacity = 0;
    let totalSeatsOccupied = 0;
    let overcapacityTablesCount = 0;
    let fullTablesCount = 0;

    tables.forEach((tbl) => {
      totalSalonCapacity += tbl.capacity;
      const occ = calculateTableOccupancy(tbl.id, tbl.capacity, invitations);
      totalSeatsOccupied += occ.confirmedCount;
      if (occ.isOverCapacity) overcapacityTablesCount++;
      else if (occ.confirmedCount >= tbl.capacity) fullTablesCount++;
    });

    const totalSeatsAvailable = Math.max(
      0,
      totalSalonCapacity - totalSeatsOccupied
    );

    return {
      totalTables: tables.length,
      totalSalonCapacity,
      totalSeatsOccupied,
      totalSeatsAvailable,
      overcapacityTablesCount,
      fullTablesCount,
    };
  }, [tables, invitations]);

  // Lista plana de personas individuales para la tabla nominal
  const flattenedGuests = useMemo<FlattenedGuest[]>(() => {
    const list: FlattenedGuest[] = [];

    invitations.forEach((inv) => {
      const famName = families.find((f) => f.id === inv.familyGroupId)?.name;
      const scope = inv.eventScope || 'full';
      const audience: InvitationAudience = isKidsInvitation(inv)
        ? 'kids_with_adult'
        : 'adults_only';

      // Titulares de la invitación
      inv.members.forEach((m, idx) => {
        const role: MemberRole =
          m.role || (audience === 'kids_with_adult' ? 'child' : 'adult');
        list.push({
          uniqueId: `mem-${inv.id}-${m.id || idx}`,
          name: m.name,
          isPlusOne: false,
          memberId: m.id,
          status: m.status,
          invitationId: inv.id,
          invitationTitle: inv.displayTitle,
          token: inv.token,
          phone: m.phone || (inv.members.length === 1 ? inv.phone : ''),
          tableId: inv.tableId,
          familyGroupId: inv.familyGroupId,
          familyName: famName,
          eventScope: scope,
          audienceType: audience,
          memberRole: role,
        });
      });

      // Acompañantes confirmados (+1, +2, +3) si algún titular asiste
      const anyAttending = inv.members.some((m) => m.status === 'attending');
      if (
        anyAttending &&
        inv.selectedPlusOnesCount > 0 &&
        inv.plusOneNames.length > 0
      ) {
        inv.plusOneNames.forEach((plusName, pIdx) => {
          list.push({
            uniqueId: `plus-${inv.id}-${pIdx}`,
            name: plusName,
            isPlusOne: true,
            plusOneIndex: pIdx,
            status: 'attending',
            invitationId: inv.id,
            invitationTitle: inv.displayTitle,
            token: inv.token,
            phone: inv.companionPhones?.[pIdx] || '',
            tableId: inv.tableId,
            familyGroupId: inv.familyGroupId,
            familyName: famName,
            eventScope: scope,
            audienceType: audience,
            memberRole: 'adult',
          });
        });
      }
    });

    return list;
  }, [invitations, families]);

  // Filtro de invitados para la tabla
  const filteredGuests = useMemo(() => {
    return flattenedGuests.filter((g) => {
      // Búsqueda por texto (nombre, invitación, teléfono, familia)
      if (guestSearch.trim()) {
        const query = guestSearch.toLowerCase().trim();
        const matchName = g.name.toLowerCase().includes(query);
        const matchTitle = g.invitationTitle.toLowerCase().includes(query);
        const matchPhone = (g.phone || '').toLowerCase().includes(query);
        const matchFam = (g.familyName || '').toLowerCase().includes(query);
        if (!matchName && !matchTitle && !matchPhone && !matchFam) {
          return false;
        }
      }

      // Filtro de estado
      if (guestStatusFilter !== 'ALL' && g.status !== guestStatusFilter) {
        return false;
      }

      // Filtro de tipo de evento / horario
      if (
        guestScopeFilter !== 'ALL' &&
        (g.eventScope || 'full') !== guestScopeFilter
      ) {
        return false;
      }

      // Filtro de categoría de público (Niño(s)+Adulto / Solo Adultos)
      if (
        guestAudienceFilter !== 'ALL' &&
        g.audienceType !== guestAudienceFilter
      ) {
        return false;
      }

      // Filtro de mesa
      if (guestTableFilter === 'WITH_TABLE' && !g.tableId) return false;
      if (guestTableFilter === 'WITHOUT_TABLE' && g.tableId) return false;
      if (
        guestTableFilter !== 'ALL' &&
        guestTableFilter !== 'WITH_TABLE' &&
        guestTableFilter !== 'WITHOUT_TABLE' &&
        g.tableId !== guestTableFilter
      ) {
        return false;
      }

      // Filtro de familia
      if (guestFamilyFilter !== 'ALL') {
        if (guestFamilyFilter === 'NONE' && g.familyGroupId) return false;
        if (
          guestFamilyFilter !== 'NONE' &&
          g.familyGroupId !== guestFamilyFilter
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    flattenedGuests,
    guestSearch,
    guestStatusFilter,
    guestScopeFilter,
    guestAudienceFilter,
    guestTableFilter,
    guestFamilyFilter,
  ]);

  // Filtro consistente para la vista "Por Invitación"
  const filteredInvitations = useMemo(() => {
    return invitations.filter((inv) => {
      const famName = families.find((f) => f.id === inv.familyGroupId)?.name || '';
      const audience: InvitationAudience = isKidsInvitation(inv)
        ? 'kids_with_adult'
        : 'adults_only';

      if (guestSearch.trim()) {
        const query = guestSearch.toLowerCase().trim();
        const matchTitle = inv.displayTitle.toLowerCase().includes(query);
        const matchFam = famName.toLowerCase().includes(query);
        const matchPhone = (inv.phone || '').toLowerCase().includes(query);
        const matchMembers = inv.members.some(
          (m) =>
            m.name.toLowerCase().includes(query) ||
            (m.phone || '').toLowerCase().includes(query)
        );
        const matchPlus = inv.plusOneNames.some((p) =>
          p.toLowerCase().includes(query)
        );
        if (
          !matchTitle &&
          !matchFam &&
          !matchPhone &&
          !matchMembers &&
          !matchPlus
        ) {
          return false;
        }
      }

      if (guestStatusFilter !== 'ALL') {
        const hasStatus = inv.members.some((m) => m.status === guestStatusFilter);
        if (!hasStatus) return false;
      }

      if (
        guestScopeFilter !== 'ALL' &&
        (inv.eventScope || 'full') !== guestScopeFilter
      ) {
        return false;
      }

      if (guestAudienceFilter !== 'ALL' && audience !== guestAudienceFilter) {
        return false;
      }

      if (guestTableFilter === 'WITH_TABLE' && !inv.tableId) return false;
      if (guestTableFilter === 'WITHOUT_TABLE' && inv.tableId) return false;
      if (
        guestTableFilter !== 'ALL' &&
        guestTableFilter !== 'WITH_TABLE' &&
        guestTableFilter !== 'WITHOUT_TABLE' &&
        inv.tableId !== guestTableFilter
      ) {
        return false;
      }

      if (guestFamilyFilter !== 'ALL') {
        if (guestFamilyFilter === 'NONE' && inv.familyGroupId) return false;
        if (
          guestFamilyFilter !== 'NONE' &&
          inv.familyGroupId !== guestFamilyFilter
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    invitations,
    families,
    guestSearch,
    guestStatusFilter,
    guestScopeFilter,
    guestAudienceFilter,
    guestTableFilter,
    guestFamilyFilter,
  ]);

  // ==================== HELPERS PARA WHATSAPP Y ENLACES ====================
  const buildInvitationUrl = (token: string) => {
    return `${window.location.origin}/?t=${encodeURIComponent(token)}`;
  };

  const cleanPhoneNumber = (raw?: string): string => {
    if (!raw) return '';
    return raw.replace(/[^0-9]/g, '');
  };

  const handleShareWhatsApp = (inv: InvitationRecord, personPhone?: string) => {
    const url = buildInvitationUrl(inv.token);
    const greeting = buildInvitationGreetingMessage(inv);
    const isPartyOnly = inv.eventScope === 'party_only';
    const scheduleText = isPartyOnly
      ? `🎂 *Cumpleaños:* ${eventInfo.partyTime}\n📍 *Lugar:* ${eventInfo.partyPlace}\n🗺️ ${eventInfo.partyAddress}`
      : `⛪ *Sacramento del Bautismo:* ${eventInfo.massTime} (${eventInfo.massPlace} — ${eventInfo.massAddress})\n🍽️ *Almuerzo de Bautizo:* ${eventInfo.lunchTime} (${eventInfo.lunchPlace} — ${eventInfo.lunchAddress})\n🎂 *Fiesta de Cumpleaños:* ${eventInfo.partyTime} (${eventInfo.partyPlace} — ${eventInfo.partyAddress})`;
    const giftBlock =
      eventInfo.giftNoteEnabled && eventInfo.giftNoteText
        ? `\n\n🎁 *${eventInfo.giftNoteTitle}:* ${eventInfo.giftNoteText}`
        : '';
    const text = `${greeting}\n\n📅 *Fecha:* ${eventInfo.eventDate}\n${scheduleText}${giftBlock}\n\nConfirma tu asistencia aquí 👉 ${url}`;
    const phoneToUse = personPhone || inv.phone;
    const cleanPhone = cleanPhoneNumber(phoneToUse);

    let waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    if (cleanPhone.length >= 8) {
      waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
    }
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCopyLink = (inv: InvitationRecord) => {
    const url = buildInvitationUrl(inv.token);
    navigator.clipboard.writeText(url);
    setCopiedId(inv.id);
    setTimeout(() => setCopiedId(null), 2200);
  };

  // ==================== EXPORTAR LISTA A CSV ====================
  const handleExportCsv = () => {
    const headers = [
      'Invitado / Nombre',
      'Categoría Invitación',
      'Rol Persona',
      'Tipo de Asistente',
      'Tipo de Invitación',
      'Horario de Inicio',
      'Estado Asistencia',
      'Teléfono / WhatsApp',
      'Mesa Asignada',
      'Invitación',
      'Grupo Familiar',
      'Enlace con Token',
    ];

    const rows = filteredGuests.map((g) => {
      const isPartyOnly = g.eventScope === 'party_only';
      const scopeLabel = isPartyOnly
        ? 'Solo Cumpleaños'
        : 'Bautizo + Cumpleaños';
      const timeLabel = isPartyOnly
        ? eventInfo.partyTime
        : `Sacramento del Bautismo ${eventInfo.massTime} / Almuerzo ${eventInfo.lunchTime} / Cumpleaños ${eventInfo.partyTime}`;
      const audienceLabel =
        g.audienceType === 'kids_with_adult'
          ? 'Niño(s) + Adulto'
          : 'Solo Adultos';
      const roleLabel = g.isPlusOne
        ? 'Acompañante'
        : g.memberRole === 'child'
        ? 'Niño/a'
        : 'Adulto';
      const typeLabel = g.isPlusOne
        ? `Acompañante (+${(g.plusOneIndex ?? 0) + 1})`
        : 'Titular';
      const statusLabel =
        g.status === 'attending'
          ? 'Asiste'
          : g.status === 'declined'
          ? 'No asiste'
          : 'Pendiente';
      const tableName =
        tables.find((t) => t.id === g.tableId)?.name || 'Sin mesa asignada';
      const invUrl = buildInvitationUrl(g.token);

      return [
        `"${g.name.replace(/"/g, '""')}"`,
        `"${audienceLabel}"`,
        `"${roleLabel}"`,
        `"${typeLabel}"`,
        `"${scopeLabel}"`,
        `"${timeLabel}"`,
        `"${statusLabel}"`,
        `"${(g.phone || '').replace(/"/g, '""')}"`,
        `"${tableName.replace(/"/g, '""')}"`,
        `"${g.invitationTitle.replace(/"/g, '""')}"`,
        `"${(g.familyName || 'Sin Familia').replace(/"/g, '""')}"`,
        `"${invUrl}"`,
      ];
    });

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    const dateStr = new Date().toISOString().slice(0, 10);
    link.setAttribute('download', `lista_invitados_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // ==================== PLANTILLA E IMPORTACIÓN MASIVA CSV ====================
  const handleDownloadCsvTemplate = () => {
    const csvContent = buildGuestCsvTemplate();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'plantilla_invitados_christopher.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleOpenCsvImportModal = () => {
    setCsvFileName('');
    setCsvSummary(null);
    setShowCsvImportModal(true);
  };

  const handleCsvFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCsvFileName(file.name);
    const buffer = await file.arrayBuffer();
    const decoded = decodeCsvArrayBuffer(buffer);
    const parsed = parseGuestCsvFile(decoded.text, {
      existingFamilies: families,
      existingTables: tables,
      existingInvitations: invitations,
      detectedEncoding: decoded.detectedEncoding,
    });
    setCsvSummary(parsed);
  };

  const handleConfirmCsvImport = async () => {
    if (!csvSummary || csvSummary.validRows.length === 0) return;
    setImportingCsv(true);
    try {
      const result = await bulkImportInvitationsFromCsv(
        csvSummary.validRows.map((r) => ({
          displayTitle: r.displayTitle,
          audienceType: r.audienceType,
          eventScope: r.eventScope,
          members: r.members,
          maxPlusOnes: r.maxPlusOnes,
          phone: r.phone,
          familyName: r.familyName,
          tableName: r.tableName,
          token: r.token,
        }))
      );

      const extras: string[] = [];
      if (result.createdFamilies > 0) {
        extras.push(`${result.createdFamilies} familia(s)`);
      }
      if (result.createdTables > 0) {
        extras.push(`${result.createdTables} mesa(s)`);
      }
      const extraText =
        extras.length > 0 ? ` y se crearon ${extras.join(' y ')}` : '';

      setDbResetBanner(
        `✓ Se importaron ${result.importedInvitations} invitaciones desde "${csvFileName}"${extraText}.`
      );
      setShowCsvImportModal(false);
      setCsvSummary(null);
      setCsvFileName('');
    } catch (err) {
      alert(
        'Error al importar la lista CSV: ' +
          (err instanceof Error ? err.message : String(err))
      );
    } finally {
      setImportingCsv(false);
    }
  };

  // ==================== ASIGNACIÓN RÁPIDA DE MESA CON VALIDACIÓN DE CUPO ====================
  const handleQuickAssignTable = async (
    invitationId: string,
    targetTableId: string | null
  ) => {
    const inv = invitations.find((i) => i.id === invitationId);
    if (!inv) return;

    if (!targetTableId) {
      await assignInvitationToTable(invitationId, null);
      return;
    }

    const targetTable = tables.find((t) => t.id === targetTableId);
    if (!targetTable) return;

    // Calcular cuántos asientos requiere esta invitación
    const attendingCount = inv.members.filter((m) => m.status === 'attending').length;
    const requiredSeats =
      attendingCount > 0 ? attendingCount + inv.selectedPlusOnesCount : inv.members.length;

    // Calcular ocupación actual excluyendo esta misma invitación
    const currentOccupancy = calculateTableOccupancy(
      targetTable.id,
      targetTable.capacity,
      invitations.filter((i) => i.id !== invitationId)
    );

    const availableSeats = Math.max(0, targetTable.capacity - currentOccupancy.confirmedCount);

    if (requiredSeats > availableSeats) {
      const confirmMsg = `⚠️ Advertencia de Capacidad:\n\nLa mesa "${targetTable.name}" tiene capacidad para ${targetTable.capacity} personas y solo le quedan ${availableSeats} asientos libres.\nEsta invitación requiere ${requiredSeats} asientos.\n\nSi la asignas, la mesa quedará con sobrecupo (${currentOccupancy.confirmedCount + requiredSeats}/${targetTable.capacity}).\n\n¿Deseas asignarla de todas formas?`;
      if (!window.confirm(confirmMsg)) {
        return;
      }
    }

    await assignInvitationToTable(invitationId, targetTableId);
  };

  // ==================== GUARDAR TELÉFONO RÁPIDO INDIVIDUAL POR PERSONA ====================
  const handleSaveQuickPersonPhone = async (guest: FlattenedGuest) => {
    await updatePersonPhone(
      guest.invitationId,
      { memberId: guest.memberId, plusOneIndex: guest.plusOneIndex },
      quickPhoneValue
    );
    setQuickPhoneGuestId(null);
    setQuickPhoneValue('');
  };

  // ==================== GESTIÓN DE MESAS (CRUD) ====================
  const resetTableForm = () => {
    setEditingTableId(null);
    setTableName('');
    setTableCapacity(8);
    setTableNotes('');
    setTableFormFeedback('');
  };

  const handleEditTable = (table: EventTable) => {
    setEditingTableId(table.id);
    setTableName(table.name);
    setTableCapacity(table.capacity);
    setTableNotes(table.notes || '');
    setActiveTab('tables');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = tableName.trim();
    if (!cleanName) {
      setTableFormFeedback('Por favor ingresa un nombre para la mesa.');
      return;
    }
    const cap = Math.max(1, Number(tableCapacity) || 8);

    const record: EventTable = {
      id: editingTableId || `tbl-${Date.now()}`,
      name: cleanName,
      capacity: cap,
      notes: tableNotes.trim(),
      createdAt: new Date().toISOString(),
    };

    await upsertTable(record);
    setTableFormFeedback(
      editingTableId ? '¡Mesa actualizada correctamente!' : '¡Mesa creada correctamente!'
    );
    resetTableForm();
    setTimeout(() => setTableFormFeedback(''), 3000);
  };

  const handleDeleteTable = async (table: EventTable) => {
    const assignedCount = invitations.filter((i) => i.tableId === table.id).length;
    const confirmMsg =
      assignedCount > 0
        ? `¿Eliminar "${table.name}"? Hay ${assignedCount} invitaciones asignadas a esta mesa que quedarán sin mesa.`
        : `¿Eliminar la mesa "${table.name}"?`;
    if (window.confirm(confirmMsg)) {
      await deleteTable(table.id);
    }
  };

  // ==================== GESTIÓN DE INVITACIONES (CRUD) ====================
  const resetInvitationForm = () => {
    setEditingId(null);
    setDisplayTitle('');
    setSelectedFamilyId('');
    setInvEventScope('full');
    setInvAudienceType('adults_only');
    setMaxPlusOnes(0);
    setCustomToken('');
    setMemberNames(['']);
    setMemberRoles(['adult']);
    setMemberPhones(['']);
    setInvPhone('');
    setInvTableId('');
    setFormFeedback('');
  };

  const handleAudienceTypeChange = (nextAudience: InvitationAudience) => {
    setInvAudienceType(nextAudience);
    if (nextAudience === 'kids_with_adult') {
      if (!editingId) {
        setMemberRoles(memberNames.map(() => 'child'));
        if (maxPlusOnes === 0) {
          setMaxPlusOnes(1);
        }
      }
    } else {
      setMemberRoles(memberNames.map(() => 'adult'));
    }
  };

  const handleLoadInvitationForEdit = (inv: InvitationRecord) => {
    const audience: InvitationAudience = isKidsInvitation(inv)
      ? 'kids_with_adult'
      : 'adults_only';
    setEditingId(inv.id);
    setDisplayTitle(inv.displayTitle);
    setSelectedFamilyId(inv.familyGroupId ?? '');
    setInvEventScope(inv.eventScope || 'full');
    setInvAudienceType(audience);
    setMaxPlusOnes(inv.maxPlusOnes);
    setCustomToken(inv.token);
    setMemberNames(inv.members.map((m) => m.name));
    setMemberRoles(
      inv.members.map(
        (m) => m.role || (audience === 'kids_with_adult' ? 'child' : 'adult')
      )
    );
    setMemberPhones(inv.members.map((m) => m.phone || ''));
    setInvPhone(inv.phone || '');
    setInvTableId(inv.tableId || '');
    setActiveTab('invitations');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = displayTitle.trim();
    const memberEntries = memberNames
      .map((rawName, origIdx) => ({
        name: rawName.trim(),
        origIdx,
      }))
      .filter((item) => item.name.length > 0);

    if (!cleanTitle) {
      setFormFeedback('Ingresa el título visible de la invitación (ej. Familia García o Sofía).');
      return;
    }
    if (memberEntries.length === 0) {
      setFormFeedback('Agrega al menos 1 persona titular en la invitación.');
      return;
    }

    // Validar capacidad de mesa si se asignó una
    if (invTableId) {
      const targetTable = tables.find((t) => t.id === invTableId);
      if (targetTable) {
        const occ = calculateTableOccupancy(
          targetTable.id,
          targetTable.capacity,
          invitations.filter((i) => i.id !== editingId)
        );
        const reqSeats = memberEntries.length;
        if (reqSeats > targetTable.capacity - occ.confirmedCount) {
          const proceed = window.confirm(
            `⚠️ La mesa "${targetTable.name}" solo tiene ${Math.max(
              0,
              targetTable.capacity - occ.confirmedCount
            )} asientos libres y esta invitación tiene ${reqSeats} titulares. ¿Deseas asignarla de todas formas?`
          );
          if (!proceed) return;
        }
      }
    }

    const existing = editingId
      ? invitations.find((i) => i.id === editingId)
      : null;

    const finalToken =
      customToken.trim() ||
      existing?.token ||
      generateInvitationToken(cleanTitle);

    const members: InvitationMember[] = memberEntries.map((entry, idx) => {
      const prevMember = existing?.members[entry.origIdx];
      const assignedPhone =
        memberPhones[entry.origIdx]?.trim() || prevMember?.phone || '';
      const role: MemberRole =
        invAudienceType === 'kids_with_adult'
          ? memberRoles[entry.origIdx] || 'child'
          : 'adult';
      return {
        id: prevMember?.id || `m-${Date.now()}-${idx}`,
        name: entry.name,
        status: prevMember?.status || 'pending',
        role,
        ...(assignedPhone ? { phone: assignedPhone } : {}),
      };
    });

    const record: InvitationRecord = {
      id: existing?.id || `inv-${Date.now()}`,
      token: finalToken,
      displayTitle: cleanTitle,
      familyGroupId: selectedFamilyId || null,
      members,
      maxPlusOnes,
      selectedPlusOnesCount: existing?.selectedPlusOnesCount ?? 0,
      plusOneNames: existing?.plusOneNames ?? [],
      companionPhones: existing?.companionPhones ?? [],
      notes: existing?.notes ?? '',
      phone: invPhone.trim() || members[0]?.phone || '',
      tableId: invTableId || null,
      eventScope: invEventScope,
      audienceType: invAudienceType,
      respondedAt: existing?.respondedAt ?? null,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };

    await upsertInvitationRecord(record);
    setFormFeedback(
      editingId ? '¡Invitación actualizada correctamente!' : '¡Invitación creada correctamente!'
    );
    resetInvitationForm();
    setTimeout(() => setFormFeedback(''), 3000);
  };

  // ==================== GESTIÓN DE FAMILIAS ====================
  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFamilyName.trim()) return;
    const fam: FamilyGroup = {
      id: `fam-${Date.now()}`,
      name: newFamilyName.trim(),
      createdAt: new Date().toISOString(),
    };
    await upsertFamilyGroup(fam);
    setNewFamilyName('');
  };

  // ==================== SETTINGS & CREDENCIALES ====================
  const handleSaveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedPartyPlace =
      eventPlaceInput.trim() || invitationConfig.eventDetails.receptionPlace;
    const resolvedPartyAddress =
      eventAddressInput.trim() ||
      invitationConfig.eventDetails.receptionAddress;
    const resolvedMassPlace =
      massPlaceInput.trim() || invitationConfig.eventDetails.baptismPlace;
    const resolvedMassAddress =
      massAddressInput.trim() || invitationConfig.eventDetails.baptismAddress;

    await updateGlobalSettings({
      eventDate: eventDateInput.trim() || invitationConfig.eventDetails.date,
      rsvpDeadline: deadlineInput,
      dashboardPin: newPinInput.trim() || '2026',
      massTime:
        massTimeInput.trim() || invitationConfig.eventDetails.massTime,
      massPlace: resolvedMassPlace,
      massAddress: resolvedMassAddress,
      massMapsUrl: massMapsUrlInput.trim(),
      lunchTime:
        lunchTimeInput.trim() || invitationConfig.eventDetails.lunchTime,
      sameLocationForLunch: sameLocationForLunchInput,
      lunchPlace: sameLocationForLunchInput
        ? resolvedPartyPlace
        : lunchPlaceInput.trim() || resolvedPartyPlace,
      lunchAddress: sameLocationForLunchInput
        ? resolvedPartyAddress
        : lunchAddressInput.trim() || resolvedPartyAddress,
      lunchMapsUrl: sameLocationForLunchInput
        ? eventMapsUrlInput.trim()
        : lunchMapsUrlInput.trim(),
      partyTime:
        partyTimeInput.trim() || invitationConfig.eventDetails.receptionTime,
      eventPlace: resolvedPartyPlace,
      eventAddress: resolvedPartyAddress,
      eventMapsUrl: eventMapsUrlInput.trim(),
      sameLocationForBaptism: sameLocationForLunchInput,
      baptismPlace: resolvedMassPlace,
      baptismAddress: resolvedMassAddress,
      baptismMapsUrl: massMapsUrlInput.trim(),
      giftNoteEnabled: giftNoteEnabledInput,
      giftNoteTitle:
        giftNoteTitleInput.trim() ||
        invitationConfig.eventDetails.giftNoteTitle,
      giftNoteText:
        giftNoteTextInput.trim() || invitationConfig.eventDetails.giftNote,
    });
    setSettingsSavedMsg(
      'Fecha, horarios, lugares, fecha límite y PIN guardados en la base de datos.'
    );
    setTimeout(() => setSettingsSavedMsg(''), 3500);
  };

  const handleClearGuestDatabase = async () => {
    const firstConfirm = window.confirm(
      `¿Estás seguro de que deseas VACIAR toda la base de datos de invitados?\n\nSe eliminarán:\n• Todas las invitaciones (${invitations.length})\n• Todos los grupos familiares (${families.length})\n• Todas las alertas de confirmación${
        clearTablesToo ? `\n• Todas las mesas (${tables.length})` : ''
      }\n\nSe conservarán tu PIN, fecha límite, dirección del evento y teléfonos registrados.`
    );
    if (!firstConfirm) return;

    const secondConfirm = window.confirm(
      '⚠️ Confirmación final: Esta acción NO se puede deshacer. ¿Proceder a vaciar los invitados ahora?'
    );
    if (!secondConfirm) return;

    setClearingDb(true);
    try {
      const deleted = await clearGuestDatabase({
        includeTables: clearTablesToo,
      });
      setDbResetBanner(
        `✓ Base de datos de invitados vaciada (${deleted.invitations} invitaciones, ${deleted.families} familias, ${deleted.alerts} alertas eliminadas).`
      );
      setActiveToast(null);
    } finally {
      setClearingDb(false);
    }
  };

  const handleRepairDatabaseUtf8 = async () => {
    setRepairingUtf8(true);
    setUtf8RepairMsg('');
    try {
      const res = await repairDatabaseUtf8Encoding();
      const totalRepaired =
        res.repairedInvitations + res.repairedFamilies + res.repairedTables;
      if (res.corruptedWithReplacementChar > 0) {
        setUtf8RepairMsg(
          `⚠️ Se repararon ${totalRepaired} registro(s), pero ${res.corruptedWithReplacementChar} registro(s) contienen el símbolo "\uFFFD" irreversible (es necesario editarlos o volver a subir el CSV).`
        );
      } else if (totalRepaired > 0) {
        setUtf8RepairMsg(
          `✅ Se corrigieron las tildes (UTF-8 NFC) en ${res.repairedInvitations} invitaciones, ${res.repairedFamilies} familias y ${res.repairedTables} mesas.`
        );
      } else {
        setUtf8RepairMsg(
          '✅ Toda la base de datos ya está guardada correctamente en UTF-8 válido.'
        );
      }
    } catch (err) {
      setUtf8RepairMsg(
        'Error al verificar UTF-8: ' +
          (err instanceof Error ? err.message : String(err))
      );
    } finally {
      setRepairingUtf8(false);
    }
  };

  const handleSaveFirebaseCreds = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbApiKey.trim() || !fbProjectId.trim()) {
      saveRuntimeFirebaseCredentials(null);
      window.location.reload();
      return;
    }
    saveRuntimeFirebaseCredentials({
      apiKey: fbApiKey.trim(),
      projectId: fbProjectId.trim(),
      authDomain: fbAuthDomain.trim() || `${fbProjectId.trim()}.firebaseapp.com`,
      storageBucket: `${fbProjectId.trim()}.firebasestorage.app`,
      appId: fbAppId.trim(),
    });
    window.location.reload();
  };

  // ==================== PANTALLA DE BLOQUEO POR PIN ====================
  if (!unlocked) {
    return (
      <div className="dashboard-pin-screen">
        <div className="dashboard-pin-card">
          <div className="pin-icon-badge">
            <Lock size={26} />
          </div>
          <h1>Panel de Invitaciones</h1>
          <p className="pin-subtitle">
            {invitationConfig.protagonistName} • /mi_dashboard
          </p>

          <form onSubmit={handlePinSubmit} className="pin-form">
            <label htmlFor="dashboard-pin-input">Ingresa el PIN de seguridad</label>
            <input
              id="dashboard-pin-input"
              type="password"
              inputMode="numeric"
              placeholder="••••"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              autoFocus
            />
            {pinError && <p className="pin-error-msg">{pinError}</p>}

            <button type="submit" className="btn-start-journey" disabled={verifyingPin}>
              <Sparkles size={16} />
              <span>{verifyingPin ? 'Verificando...' : 'Ingresar al Panel'}</span>
            </button>
          </form>
          <small className="pin-hint">
            PIN inicial por defecto en base de datos: <strong>2026</strong>
          </small>

          {firestoreInit?.status === 'connected' && (
            <small
              className="pin-hint"
              style={{
                display: 'block',
                marginTop: '0.6rem',
                color: '#7ed9a6',
              }}
            >
              ✓ Conectado a Firestore ({firestoreInit.projectId}) •{' '}
              <code>settings/general</code> activo
            </small>
          )}

          {firestoreInit?.status === 'permission-denied' && (
            <div
              style={{
                marginTop: '0.85rem',
                padding: '0.75rem',
                borderRadius: '10px',
                background: 'rgba(232, 111, 124, 0.14)',
                border: '1px solid rgba(232, 111, 124, 0.4)',
                fontSize: '0.78rem',
                color: '#ffd6db',
                textAlign: 'left',
              }}
            >
              <strong>⚠️ Reglas de Firestore bloqueadas:</strong> Ve a Firebase
              Console → <em>Firestore Database → Reglas</em> y actualiza las reglas
              para permitir leer y escribir en <code>settings</code>, <code>families</code>,{' '}
              <code>invitations</code> y <code>tables</code>.
            </div>
          )}

          {firestoreInit?.status === 'local-only' && (
            <small
              className="pin-hint"
              style={{
                display: 'block',
                marginTop: '0.6rem',
                color: '#f3c677',
              }}
            >
              ℹ️ Ingresa con <strong>2026</strong> y ve a la pestaña{' '}
              <strong>Parámetros y Firebase</strong> para vincular tu Firestore.
            </small>
          )}
        </div>
      </div>
    );
  }

  // ==================== PANEL DESBLOQUEADO ====================
  return (
    <div className="dashboard-page">
      <header className="dashboard-topbar">
        <div>
          <span className="dashboard-kicker">
            Administración • {invitationConfig.protagonistName}
          </span>
          <h1>Panel de Invitados, Mesas y Asistencias</h1>
        </div>

        <div className="dashboard-topbar-actions">
          <span
            className={`db-status-pill ${
              isFirebaseConnected() ? 'is-connected' : 'is-local'
            }`}
          >
            <Database size={14} />
            <span>
              {isFirebaseConnected()
                ? 'Firebase Firestore Conectado'
                : 'Modo Local / Demo'}
            </span>
          </span>

          <button
            type="button"
            className={`btn-topbar-bell ${
              displayAlerts.some((a) => !a.read) ? 'has-unread-pulse' : ''
            }`}
            onClick={() => setActiveTab('alerts')}
            title="Centro de Alertas de Confirmación"
          >
            <Bell size={15} />
            <span>Alertas</span>
            {displayAlerts.filter((a) => !a.read).length > 0 && (
              <span className="topbar-unread-pill">
                {displayAlerts.filter((a) => !a.read).length}
              </span>
            )}
          </button>

          <button
            type="button"
            className="btn-secondary-journey"
            onClick={() => {
              sessionStorage.removeItem(SESSION_AUTH_KEY);
              setUnlocked(false);
            }}
          >
            <LogOut size={15} />
            <span>Salir</span>
          </button>
        </div>
      </header>

      {dbResetBanner && (
        <div className="db-reset-banner" role="status">
          <span>{dbResetBanner}</span>
          <button
            type="button"
            className="btn-card-small"
            onClick={() => setDbResetBanner('')}
            title="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Real-time KPI Metrics Grid */}
      <section className="dashboard-stats-grid">
        <div className="stat-card">
          <span>Total Registrados</span>
          <strong>{stats.totalPeople}</strong>
          <small>
            {stats.totalInvitations} inv. • {stats.kidsInvitations} niño(s)+adulto •{' '}
            {stats.adultsInvitations} solo adultos
          </small>
        </div>
        <div className="stat-card is-scope-full">
          <span>🕊️ Bautizo y Almuerzo ({eventInfo.massTime} / {eventInfo.lunchTime})</span>
          <strong>{stats.fullScopeAttending}</strong>
          <small>Confirmados para Sacramento del Bautismo y almuerzo</small>
        </div>
        <div className="stat-card is-attending">
          <span>🎂 Fiesta Cumpleaños ({eventInfo.partyTime})</span>
          <strong>{stats.attendingTotal}</strong>
          <small>
            {stats.fullScopeAttending} del almuerzo + {stats.partyOnlyScopeAttending} solo cumpleaños
          </small>
        </div>
        <div className="stat-card is-declined">
          <span>No Asisten</span>
          <strong>{stats.declinedMembers}</strong>
          <small>Confirmaron inasistencia</small>
        </div>
        <div className="stat-card is-pending">
          <span>Pendientes</span>
          <strong>{stats.pendingMembers}</strong>
          <small>Última act.: {formatDeadlineLabel(settings.rsvpDeadline)}</small>
        </div>
      </section>

      {/* Navigation Tabs */}
      <nav className="dashboard-tabs">
        <button
          type="button"
          className={activeTab === 'guests' ? 'is-active' : ''}
          onClick={() => setActiveTab('guests')}
        >
          <ClipboardList size={16} />
          <span>Lista de Invitados ({flattenedGuests.length})</span>
        </button>

        <button
          type="button"
          className={`tab-alerts-btn ${activeTab === 'alerts' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('alerts')}
        >
          <Bell size={16} />
          <span>Alertas y Dispositivos</span>
          {displayAlerts.filter((a) => !a.read).length > 0 && (
            <span className="tab-unread-counter">
              {displayAlerts.filter((a) => !a.read).length}
            </span>
          )}
        </button>

        <button
          type="button"
          className={activeTab === 'tables' ? 'is-active' : ''}
          onClick={() => setActiveTab('tables')}
        >
          <Table size={16} />
          <span>Mesas y Asientos ({tables.length})</span>
        </button>

        <button
          type="button"
          className={activeTab === 'invitations' ? 'is-active' : ''}
          onClick={() => setActiveTab('invitations')}
        >
          <UserPlus size={16} />
          <span>Invitaciones / Tokens ({invitations.length})</span>
        </button>

        <button
          type="button"
          className={activeTab === 'families' ? 'is-active' : ''}
          onClick={() => setActiveTab('families')}
        >
          <Users size={16} />
          <span>Grupos Familiares ({families.length})</span>
        </button>

        <button
          type="button"
          className={activeTab === 'gallery' ? 'is-active' : ''}
          onClick={() => setActiveTab('gallery')}
        >
          <Camera size={16} />
          <span>Álbum / Fotos ({galleryItems.length})</span>
        </button>

        <button
          type="button"
          className={activeTab === 'settings' ? 'is-active' : ''}
          onClick={() => setActiveTab('settings')}
        >
          <Settings size={16} />
          <span>Parámetros y Firebase</span>
        </button>
      </nav>

      {/* ============================================================ */}
      {/* ==================== TAB 1: LISTA GENERAL =================== */}
      {/* ============================================================ */}
      {activeTab === 'guests' && (
        <section className="dashboard-panel">
          <div className="guests-overview-header">
            <div>
              <h2>Lista General de Invitados</h2>
              <p className="panel-helper" style={{ marginBottom: 0 }}>
                Control detallado de cada persona, teléfono individual, estado de confirmación y asignación de mesa.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Botón Descargar Plantilla CSV */}
              <button
                type="button"
                className="btn-template-csv"
                onClick={handleDownloadCsvTemplate}
                title="Descargar archivo CSV de plantilla con ejemplos listos"
              >
                <Download size={15} />
                <span>Plantilla CSV</span>
              </button>

              {/* Botón Cargar Lista CSV */}
              <button
                type="button"
                className="btn-import-csv"
                onClick={handleOpenCsvImportModal}
                title="Importar invitados masivamente desde un archivo CSV"
              >
                <Upload size={15} />
                <span>Cargar Lista CSV</span>
              </button>

              {/* Botón Exportar CSV */}
              <button
                type="button"
                className="btn-export-csv"
                onClick={handleExportCsv}
                title="Descargar lista completa en formato Excel / CSV"
              >
                <FileSpreadsheet size={15} />
                <span>Exportar CSV ({filteredGuests.length})</span>
              </button>

              {/* Selector de modo de vista: Por Persona / Por Invitación / Por Familia */}
              <div className="view-mode-toggle">
                <button
                  type="button"
                  className={guestViewMode === 'by-person' ? 'is-active' : ''}
                  onClick={() => setGuestViewMode('by-person')}
                >
                  Por Persona ({flattenedGuests.length})
                </button>
                <button
                  type="button"
                  className={guestViewMode === 'by-invitation' ? 'is-active' : ''}
                  onClick={() => setGuestViewMode('by-invitation')}
                >
                  Por Invitación ({invitations.length})
                </button>
                <button
                  type="button"
                  className={guestViewMode === 'by-family' ? 'is-active' : ''}
                  onClick={() => setGuestViewMode('by-family')}
                >
                  Por Familia ({families.length})
                </button>
              </div>
            </div>
          </div>

          {/* KPI Pills de estado de mesas y confirmaciones */}
          <div className="guests-kpi-bar">
            <span className="guest-kpi-pill is-attending">
              <CheckCircle2 size={14} />
              <span>Asisten:</span> <strong>{stats.attendingTotal}</strong>
            </span>
            <span className="guest-kpi-pill is-tabled">
              <span>🧒 Niños asisten:</span> <strong>{stats.attendingKids}</strong>
            </span>
            <span className="guest-kpi-pill is-tabled">
              <span>👤 Adultos asisten:</span> <strong>{stats.attendingAdults}</strong>
            </span>
            <span className="guest-kpi-pill is-declined">
              <XCircle size={14} />
              <span>No Asisten:</span> <strong>{stats.declinedMembers}</strong>
            </span>
            <span className="guest-kpi-pill is-pending">
              <Clock size={14} />
              <span>Pendientes:</span> <strong>{stats.pendingMembers}</strong>
            </span>
            <span className="guest-kpi-pill is-tabled">
              <Table size={14} />
              <span>Con Mesa Asignada:</span> <strong>{stats.attendingWithTable}</strong>
            </span>
            {stats.attendingWithoutTable > 0 && (
              <span
                className="guest-kpi-pill"
                style={{ background: '#fff0d6', borderColor: '#e4b66f', color: '#885305' }}
              >
                <AlertTriangle size={14} />
                <span>Asisten sin mesa:</span> <strong>{stats.attendingWithoutTable}</strong>
              </span>
            )}
          </div>

          {/* Barra de Filtros y Búsqueda */}
          <div className="guests-toolbar">
            <div className="guests-search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Buscar por nombre, familia, teléfono..."
                value={guestSearch}
                onChange={(e) => setGuestSearch(e.target.value)}
              />
            </div>

            <div className="guests-filter-group">
              <select
                value={guestStatusFilter}
                onChange={(e) =>
                  setGuestStatusFilter(
                    e.target.value as 'ALL' | 'attending' | 'declined' | 'pending'
                  )
                }
              >
                <option value="ALL">Todos los estados</option>
                <option value="attending">✓ Solo confirmados (Asisten)</option>
                <option value="declined">✕ Solo confirmados (No asisten)</option>
                <option value="pending">⏳ Solo pendientes</option>
              </select>

              <select
                value={guestTableFilter}
                onChange={(e) => setGuestTableFilter(e.target.value)}
              >
                <option value="ALL">Todas las mesas</option>
                <option value="WITH_TABLE">Con mesa asignada</option>
                <option value="WITHOUT_TABLE">Sin mesa asignada</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <select
                value={guestFamilyFilter}
                onChange={(e) => setGuestFamilyFilter(e.target.value)}
              >
                <option value="ALL">Todas las familias</option>
                <option value="NONE">Solo individuales sin familia</option>
                {families.map((fam) => (
                  <option key={fam.id} value={fam.id}>
                    {fam.name}
                  </option>
                ))}
              </select>

              <select
                value={guestScopeFilter}
                onChange={(e) =>
                  setGuestScopeFilter(
                    e.target.value as 'ALL' | 'full' | 'party_only'
                  )
                }
              >
                <option value="ALL">Todos los eventos</option>
                <option value="full">
                  🕊️ Sacramento del Bautismo ({eventInfo.massTime}) + Almuerzo ({eventInfo.lunchTime}) + Cumple ({eventInfo.partyTime})
                </option>
                <option value="party_only">
                  🎂 Solo Cumpleaños ({eventInfo.partyTime})
                </option>
              </select>

              <select
                value={guestAudienceFilter}
                onChange={(e) =>
                  setGuestAudienceFilter(
                    e.target.value as 'ALL' | 'kids_with_adult' | 'adults_only'
                  )
                }
              >
                <option value="ALL">Todos los públicos</option>
                <option value="kids_with_adult">🧒 Niño(s) + Adulto</option>
                <option value="adults_only">👤 Solo Adultos</option>
              </select>
            </div>
          </div>

          {/* ==================== VISTA 1: POR PERSONA (LISTA NOMINAL) ==================== */}
          {guestViewMode === 'by-person' && (
            <div className="guests-table-wrapper">
              <table className="guests-table">
                <thead>
                  <tr>
                    <th>Persona / Invitado</th>
                    <th>Evento / Público</th>
                    <th>Familia / Grupo</th>
                    <th>Estado</th>
                    <th>Teléfono / WhatsApp</th>
                    <th>Mesa Asignada</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredGuests.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '30px' }}>
                        No se encontraron invitados con los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    filteredGuests.map((guest) => {
                      const inv = invitations.find((i) => i.id === guest.invitationId);
                      const isEditingPhone = quickPhoneGuestId === guest.uniqueId;

                      return (
                        <tr key={guest.uniqueId}>
                          {/* Nombre del invitado */}
                          <td>
                            <div className="guest-name-cell">
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span className="guest-primary-name">{guest.name}</span>
                                <span
                                  className={`member-role-pill ${
                                    guest.memberRole === 'child' ? 'is-child' : 'is-adult'
                                  }`}
                                >
                                  {guest.memberRole === 'child' ? '🧒 Niño/a' : '👤 Adulto'}
                                </span>
                              </div>
                              <span className="guest-inv-source">
                                Invitación: <em>{guest.invitationTitle}</em>
                              </span>
                              {guest.isPlusOne && (
                                <span className="badge-tag-companion">Acompañante (+1)</span>
                              )}
                            </div>
                          </td>

                          {/* Evento / Horario y Categoría de Público */}
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                              {guest.eventScope === 'party_only' ? (
                                <span
                                  className="scope-tag is-party"
                                  title={`Invitado a la Celebración de Cumpleaños a las ${eventInfo.partyTime}`}
                                >
                                  🎂 Cumpleaños ({eventInfo.partyTime})
                                </span>
                              ) : (
                                <span
                                  className="scope-tag is-full"
                                  title={`Sacramento del Bautismo (${eventInfo.massTime}), Almuerzo (${eventInfo.lunchTime}) y Cumpleaños (${eventInfo.partyTime})`}
                                >
                                  🕊️ Sacramento {eventInfo.massTime} • Almuerzo {eventInfo.lunchTime} + Cumple
                                </span>
                              )}
                              <span
                                className={`audience-badge ${
                                  guest.audienceType === 'kids_with_adult'
                                    ? 'is-kids'
                                    : 'is-adults'
                                }`}
                              >
                                {guest.audienceType === 'kids_with_adult'
                                  ? '🧒 Niño(s) + Adulto'
                                  : '👤 Solo Adultos'}
                              </span>
                            </div>
                          </td>

                          {/* Familia */}
                          <td>
                            {guest.familyName ? (
                              <span className="badge-family">{guest.familyName}</span>
                            ) : (
                              <span className="badge-individual">Individual</span>
                            )}
                          </td>

                          {/* Estado de confirmación */}
                          <td>
                            <span className={`status-tag is-${guest.status}`}>
                              {guest.status === 'attending'
                                ? '✓ Asiste'
                                : guest.status === 'declined'
                                ? '✕ No asiste'
                                : '⏳ Pendiente'}
                            </span>
                          </td>

                          {/* Teléfono individual / WhatsApp */}
                          <td>
                            {isEditingPhone ? (
                              <div className="phone-quick-edit-row">
                                <input
                                  type="tel"
                                  className="phone-quick-input"
                                  placeholder="+502 1234 5678"
                                  value={quickPhoneValue}
                                  onChange={(e) => setQuickPhoneValue(e.target.value)}
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  className="btn-icon-save"
                                  onClick={() => handleSaveQuickPersonPhone(guest)}
                                  title="Guardar teléfono de esta persona"
                                >
                                  <Check size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon-cancel"
                                  onClick={() => setQuickPhoneGuestId(null)}
                                  title="Cancelar"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ) : guest.phone ? (
                              <div className="guest-phone-cell">
                                <span style={{ fontWeight: 600 }}>{guest.phone}</span>
                                {inv && (
                                  <button
                                    type="button"
                                    className="btn-wa-direct"
                                    onClick={() => handleShareWhatsApp(inv, guest.phone)}
                                    title="Enviar invitación por WhatsApp a este número"
                                  >
                                    <MessageCircle size={13} />
                                    <span>WhatsApp</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: '#826e4f',
                                  }}
                                  onClick={() => {
                                    setQuickPhoneGuestId(guest.uniqueId);
                                    setQuickPhoneValue(guest.phone || '');
                                  }}
                                  title="Editar teléfono de esta persona"
                                >
                                  <Edit3 size={13} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="btn-add-phone-quick"
                                onClick={() => {
                                  setQuickPhoneGuestId(guest.uniqueId);
                                  setQuickPhoneValue('');
                                }}
                              >
                                <Plus size={11} /> Agregar teléfono
                              </button>
                            )}
                          </td>

                          {/* Mesa asignada con selector rápido */}
                          <td>
                            <select
                              className={`table-quick-select ${
                                !guest.tableId ? 'is-empty' : ''
                              }`}
                              value={guest.tableId || ''}
                              onChange={(e) =>
                                handleQuickAssignTable(
                                  guest.invitationId,
                                  e.target.value || null
                                )
                              }
                            >
                              <option value="">(Sin mesa asignada)</option>
                              {tables.map((tbl) => {
                                const occ = calculateTableOccupancy(
                                  tbl.id,
                                  tbl.capacity,
                                  invitations
                                );
                                const isCurrent = tbl.id === guest.tableId;
                                const isFull =
                                  !isCurrent && occ.confirmedCount >= tbl.capacity;
                                return (
                                  <option key={tbl.id} value={tbl.id}>
                                    {tbl.name} ({occ.confirmedCount}/{tbl.capacity}
                                    {isFull ? ' - LLENA' : ''})
                                  </option>
                                );
                              })}
                            </select>
                          </td>

                          {/* Acciones */}
                          <td>
                            {inv && (
                              <div style={{ display: 'flex', gap: '5px' }}>
                                <button
                                  type="button"
                                  className="btn-card-small"
                                  onClick={() => handleCopyLink(inv)}
                                  title="Copiar enlace con token"
                                >
                                  {copiedId === inv.id ? <Check size={13} /> : <Copy size={13} />}
                                </button>
                                <a
                                  href={buildInvitationUrl(inv.token)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn-card-small"
                                  title="Abrir invitación"
                                >
                                  <ExternalLink size={13} />
                                </a>
                                <button
                                  type="button"
                                  className="btn-card-small"
                                  onClick={() => handleLoadInvitationForEdit(inv)}
                                  title="Editar invitación"
                                >
                                  <Edit3 size={13} />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ==================== VISTA 2: POR INVITACIÓN (GRUPOS) ==================== */}
          {guestViewMode === 'by-invitation' && (
            <div className="guests-table-wrapper">
              <table className="guests-table">
                <thead>
                  <tr>
                    <th>Invitación</th>
                    <th>Titulares y Acompañantes</th>
                    <th>Teléfono / WhatsApp</th>
                    <th>Mesa Asignada</th>
                    <th>Token</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvitations.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '30px' }}>
                        No se encontraron invitaciones con los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    filteredInvitations.map((inv) => {
                      const famName = families.find((f) => f.id === inv.familyGroupId)?.name;
                      const kidsInv = isKidsInvitation(inv);
                      return (
                        <tr key={inv.id}>
                          <td>
                            <div className="guest-name-cell">
                              <span className="guest-primary-name">{inv.displayTitle}</span>
                              <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '3px' }}>
                                <span
                                  className={`scope-badge is-${inv.eventScope || 'full'}`}
                                >
                                  {inv.eventScope === 'party_only'
                                    ? '🎂 Solo Cumpleaños'
                                    : '🕊️ Bautizo + Cumple'}
                                </span>
                                <span
                                  className={`audience-badge ${
                                    kidsInv ? 'is-kids' : 'is-adults'
                                  }`}
                                >
                                  {kidsInv ? '🧒 Niño(s) + Adulto' : '👤 Solo Adultos'}
                                </span>
                                {famName && <span className="badge-family">{famName}</span>}
                              </div>
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {inv.members.map((m) => (
                                <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span>{m.name}</span>
                                  {(kidsInv || m.role) && (
                                    <span
                                      className={`member-role-pill ${
                                        (m.role || (kidsInv ? 'child' : 'adult')) === 'child'
                                          ? 'is-child'
                                          : 'is-adult'
                                      }`}
                                    >
                                      {(m.role || (kidsInv ? 'child' : 'adult')) === 'child'
                                        ? 'Niño/a'
                                        : 'Adulto'}
                                    </span>
                                  )}
                                  {m.phone && <small style={{ color: '#685434' }}>({m.phone})</small>}
                                  <span className={`status-tag is-${m.status}`} style={{ fontSize: '0.7rem' }}>
                                    {m.status === 'attending'
                                      ? '✓ Asiste'
                                      : m.status === 'declined'
                                      ? '✕ No'
                                      : '⏳'}
                                  </span>
                                </div>
                              ))}
                              {inv.selectedPlusOnesCount > 0 && inv.plusOneNames.length > 0 && (
                                <small style={{ color: '#7a5513' }}>
                                  <strong>+ {inv.selectedPlusOnesCount} acompañantes:</strong>{' '}
                                  {inv.plusOneNames.join(', ')}
                                </small>
                              )}
                            </div>
                          </td>
                        <td>
                          <div className="guest-phone-cell">
                            {inv.phone ? (
                              <>
                                <span>{inv.phone}</span>
                                <button
                                  type="button"
                                  className="btn-wa-direct"
                                  onClick={() => handleShareWhatsApp(inv)}
                                >
                                  <MessageCircle size={13} />
                                  <span>WhatsApp</span>
                                </button>
                              </>
                            ) : (
                              <span style={{ color: '#9d8866', fontStyle: 'italic', fontSize: '0.78rem' }}>
                                Sin teléfono
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <select
                            className={`table-quick-select ${!inv.tableId ? 'is-empty' : ''}`}
                            value={inv.tableId || ''}
                            onChange={(e) =>
                              handleQuickAssignTable(inv.id, e.target.value || null)
                            }
                          >
                            <option value="">(Sin mesa asignada)</option>
                            {tables.map((tbl) => {
                              const occ = calculateTableOccupancy(tbl.id, tbl.capacity, invitations);
                              return (
                                <option key={tbl.id} value={tbl.id}>
                                  {tbl.name} ({occ.confirmedCount}/{tbl.capacity})
                                </option>
                              );
                            })}
                          </select>
                        </td>
                        <td>
                          <code className="badge-token">?t={inv.token}</code>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '5px' }}>
                            <button
                              type="button"
                              className="btn-card-small"
                              onClick={() => handleCopyLink(inv)}
                              title="Copiar link"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn-card-small"
                              onClick={() => handleLoadInvitationForEdit(inv)}
                              title="Editar"
                            >
                              <Edit3 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ==================== VISTA 3: POR FAMILIA ==================== */}
          {guestViewMode === 'by-family' && (
            <div className="families-overview-container">
              {/* Recorrer cada grupo familiar */}
              {families.map((fam) => {
                const famGuests = filteredGuests.filter((g) => g.familyGroupId === fam.id);
                if (guestFamilyFilter !== 'ALL' && guestFamilyFilter !== fam.id) return null;
                if (famGuests.length === 0 && guestSearch.trim()) return null;

                const totalFam = famGuests.length;
                const attendingFam = famGuests.filter((g) => g.status === 'attending').length;
                const declinedFam = famGuests.filter((g) => g.status === 'declined').length;
                const pendingFam = famGuests.filter((g) => g.status === 'pending').length;

                // Nombres de mesas asignadas a miembros de esta familia
                const famTableIds = Array.from(
                  new Set(famGuests.map((g) => g.tableId).filter(Boolean))
                );
                const famTableNames = famTableIds
                  .map((tId) => tables.find((t) => t.id === tId)?.name)
                  .filter(Boolean);

                return (
                  <article key={fam.id} className="family-section-card">
                    <div className="family-section-header">
                      <div>
                        <h3>
                          <Users size={18} />
                          <span>{fam.name}</span>
                        </h3>
                        {famTableNames.length > 0 ? (
                          <small style={{ color: '#1a4b81', fontWeight: 600 }}>
                            🪑 Mesas de la familia: {famTableNames.join(', ')}
                          </small>
                        ) : (
                          <small style={{ color: '#8d754e', fontStyle: 'italic' }}>
                            Sin mesas asignadas aún
                          </small>
                        )}
                      </div>

                      <div className="family-stats-badge-row">
                        <span className="badge-family-stat">Total: {totalFam}</span>
                        <span className="badge-family-stat is-green">✓ Asisten: {attendingFam}</span>
                        <span className="badge-family-stat is-red">✕ No: {declinedFam}</span>
                        <span className="badge-family-stat is-yellow">⏳ Pendientes: {pendingFam}</span>
                      </div>
                    </div>

                    <div className="guests-table-wrapper">
                      <table className="guests-table">
                        <thead>
                          <tr>
                            <th>Invitado / Integrante</th>
                            <th>Invitación</th>
                            <th>Estado</th>
                            <th>Teléfono / WhatsApp</th>
                            <th>Mesa Asignada</th>
                            <th>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {famGuests.length === 0 ? (
                            <tr>
                              <td colSpan={6} style={{ textAlign: 'center', padding: '20px' }}>
                                No hay invitados registrados en esta familia.
                              </td>
                            </tr>
                          ) : (
                            famGuests.map((guest) => {
                              const inv = invitations.find((i) => i.id === guest.invitationId);
                              const isEditingPhone = quickPhoneGuestId === guest.uniqueId;

                              return (
                                <tr key={guest.uniqueId}>
                                  <td>
                                    <div className="guest-name-cell">
                                      <span className="guest-primary-name">{guest.name}</span>
                                      {guest.isPlusOne && (
                                        <span className="badge-tag-companion">Acompañante (+1)</span>
                                      )}
                                    </div>
                                  </td>

                                  <td>
                                    <em>{guest.invitationTitle}</em>
                                  </td>

                                  <td>
                                    <span className={`status-tag is-${guest.status}`}>
                                      {guest.status === 'attending'
                                        ? '✓ Asiste'
                                        : guest.status === 'declined'
                                        ? '✕ No asiste'
                                        : '⏳ Pendiente'}
                                    </span>
                                  </td>

                                  <td>
                                    {isEditingPhone ? (
                                      <div className="phone-quick-edit-row">
                                        <input
                                          type="tel"
                                          className="phone-quick-input"
                                          placeholder="+502 1234 5678"
                                          value={quickPhoneValue}
                                          onChange={(e) => setQuickPhoneValue(e.target.value)}
                                          autoFocus
                                        />
                                        <button
                                          type="button"
                                          className="btn-icon-save"
                                          onClick={() => handleSaveQuickPersonPhone(guest)}
                                          title="Guardar teléfono"
                                        >
                                          <Check size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-icon-cancel"
                                          onClick={() => setQuickPhoneGuestId(null)}
                                          title="Cancelar"
                                        >
                                          <X size={14} />
                                        </button>
                                      </div>
                                    ) : guest.phone ? (
                                      <div className="guest-phone-cell">
                                        <span style={{ fontWeight: 600 }}>{guest.phone}</span>
                                        {inv && (
                                          <button
                                            type="button"
                                            className="btn-wa-direct"
                                            onClick={() => handleShareWhatsApp(inv, guest.phone)}
                                            title="Enviar WhatsApp"
                                          >
                                            <MessageCircle size={13} />
                                            <span>WhatsApp</span>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          style={{
                                            background: 'none',
                                            border: 'none',
                                            cursor: 'pointer',
                                            color: '#826e4f',
                                          }}
                                          onClick={() => {
                                            setQuickPhoneGuestId(guest.uniqueId);
                                            setQuickPhoneValue(guest.phone || '');
                                          }}
                                          title="Editar teléfono"
                                        >
                                          <Edit3 size={13} />
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        className="btn-add-phone-quick"
                                        onClick={() => {
                                          setQuickPhoneGuestId(guest.uniqueId);
                                          setQuickPhoneValue('');
                                        }}
                                      >
                                        <Plus size={11} /> Agregar teléfono
                                      </button>
                                    )}
                                  </td>

                                  <td>
                                    <select
                                      className={`table-quick-select ${
                                        !guest.tableId ? 'is-empty' : ''
                                      }`}
                                      value={guest.tableId || ''}
                                      onChange={(e) =>
                                        handleQuickAssignTable(
                                          guest.invitationId,
                                          e.target.value || null
                                        )
                                      }
                                    >
                                      <option value="">(Sin mesa asignada)</option>
                                      {tables.map((tbl) => {
                                        const occ = calculateTableOccupancy(
                                          tbl.id,
                                          tbl.capacity,
                                          invitations
                                        );
                                        const isCurrent = tbl.id === guest.tableId;
                                        const isFull =
                                          !isCurrent && occ.confirmedCount >= tbl.capacity;
                                        return (
                                          <option key={tbl.id} value={tbl.id}>
                                            {tbl.name} ({occ.confirmedCount}/{tbl.capacity}
                                            {isFull ? ' - LLENA' : ''})
                                          </option>
                                        );
                                      })}
                                    </select>
                                  </td>

                                  <td>
                                    {inv && (
                                      <div style={{ display: 'flex', gap: '5px' }}>
                                        <button
                                          type="button"
                                          className="btn-card-small"
                                          onClick={() => handleCopyLink(inv)}
                                          title="Copiar enlace con token"
                                        >
                                          {copiedId === inv.id ? <Check size={13} /> : <Copy size={13} />}
                                        </button>
                                        <a
                                          href={buildInvitationUrl(inv.token)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="btn-card-small"
                                          title="Abrir invitación"
                                        >
                                          <ExternalLink size={13} />
                                        </a>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </article>
                );
              })}

              {/* Sección Especial: Invitados Individuales (Sin Grupo Familiar) */}
              {(() => {
                const nonFamGuests = filteredGuests.filter((g) => !g.familyGroupId);
                if (nonFamGuests.length === 0) return null;
                if (guestFamilyFilter !== 'ALL' && guestFamilyFilter !== 'NONE') return null;

                const attendingNonFam = nonFamGuests.filter((g) => g.status === 'attending').length;
                const declinedNonFam = nonFamGuests.filter((g) => g.status === 'declined').length;
                const pendingNonFam = nonFamGuests.filter((g) => g.status === 'pending').length;

                return (
                  <article className="family-section-card">
                    <div className="family-section-header">
                      <div>
                        <h3>
                          <UserCheck size={18} />
                          <span>Invitados Individuales (Sin Grupo Familiar)</span>
                        </h3>
                        <small style={{ color: '#8d754e' }}>
                          Invitados que no comparten token familiar con otros miembros.
                        </small>
                      </div>

                      <div className="family-stats-badge-row">
                        <span className="badge-family-stat">Total: {nonFamGuests.length}</span>
                        <span className="badge-family-stat is-green">✓ Asisten: {attendingNonFam}</span>
                        <span className="badge-family-stat is-red">✕ No: {declinedNonFam}</span>
                        <span className="badge-family-stat is-yellow">⏳ Pendientes: {pendingNonFam}</span>
                      </div>
                    </div>

                    <div className="guests-table-wrapper">
                      <table className="guests-table">
                        <thead>
                          <tr>
                            <th>Invitado / Integrante</th>
                            <th>Invitación</th>
                            <th>Estado</th>
                            <th>Teléfono / WhatsApp</th>
                            <th>Mesa Asignada</th>
                            <th>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {nonFamGuests.map((guest) => {
                            const inv = invitations.find((i) => i.id === guest.invitationId);
                            const isEditingPhone = quickPhoneGuestId === guest.uniqueId;

                            return (
                              <tr key={guest.uniqueId}>
                                <td>
                                  <div className="guest-name-cell">
                                    <span className="guest-primary-name">{guest.name}</span>
                                    {guest.isPlusOne && (
                                      <span className="badge-tag-companion">Acompañante (+1)</span>
                                    )}
                                  </div>
                                </td>

                                <td>
                                  <em>{guest.invitationTitle}</em>
                                </td>

                                <td>
                                  <span className={`status-tag is-${guest.status}`}>
                                    {guest.status === 'attending'
                                      ? '✓ Asiste'
                                      : guest.status === 'declined'
                                      ? '✕ No asiste'
                                      : '⏳ Pendiente'}
                                  </span>
                                </td>

                                <td>
                                  {isEditingPhone ? (
                                    <div className="phone-quick-edit-row">
                                      <input
                                        type="tel"
                                        className="phone-quick-input"
                                        placeholder="+502 1234 5678"
                                        value={quickPhoneValue}
                                        onChange={(e) => setQuickPhoneValue(e.target.value)}
                                        autoFocus
                                      />
                                      <button
                                        type="button"
                                        className="btn-icon-save"
                                        onClick={() => handleSaveQuickPersonPhone(guest)}
                                        title="Guardar teléfono"
                                      >
                                        <Check size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-icon-cancel"
                                        onClick={() => setQuickPhoneGuestId(null)}
                                        title="Cancelar"
                                      >
                                        <X size={14} />
                                      </button>
                                    </div>
                                  ) : guest.phone ? (
                                    <div className="guest-phone-cell">
                                      <span style={{ fontWeight: 600 }}>{guest.phone}</span>
                                      {inv && (
                                        <button
                                          type="button"
                                          className="btn-wa-direct"
                                          onClick={() => handleShareWhatsApp(inv, guest.phone)}
                                          title="Enviar WhatsApp"
                                        >
                                          <MessageCircle size={13} />
                                          <span>WhatsApp</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        style={{
                                          background: 'none',
                                          border: 'none',
                                          cursor: 'pointer',
                                          color: '#826e4f',
                                        }}
                                        onClick={() => {
                                          setQuickPhoneGuestId(guest.uniqueId);
                                          setQuickPhoneValue(guest.phone || '');
                                        }}
                                        title="Editar teléfono"
                                      >
                                        <Edit3 size={13} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn-add-phone-quick"
                                      onClick={() => {
                                        setQuickPhoneGuestId(guest.uniqueId);
                                        setQuickPhoneValue('');
                                      }}
                                    >
                                      <Plus size={11} /> Agregar teléfono
                                    </button>
                                  )}
                                </td>

                                <td>
                                  <select
                                    className={`table-quick-select ${
                                      !guest.tableId ? 'is-empty' : ''
                                    }`}
                                    value={guest.tableId || ''}
                                    onChange={(e) =>
                                      handleQuickAssignTable(
                                        guest.invitationId,
                                        e.target.value || null
                                      )
                                    }
                                  >
                                    <option value="">(Sin mesa asignada)</option>
                                    {tables.map((tbl) => {
                                      const occ = calculateTableOccupancy(
                                        tbl.id,
                                        tbl.capacity,
                                        invitations
                                      );
                                      const isCurrent = tbl.id === guest.tableId;
                                      const isFull =
                                        !isCurrent && occ.confirmedCount >= tbl.capacity;
                                      return (
                                        <option key={tbl.id} value={tbl.id}>
                                          {tbl.name} ({occ.confirmedCount}/{tbl.capacity}
                                          {isFull ? ' - LLENA' : ''})
                                        </option>
                                      );
                                    })}
                                  </select>
                                </td>

                                <td>
                                  {inv && (
                                    <div style={{ display: 'flex', gap: '5px' }}>
                                      <button
                                        type="button"
                                        className="btn-card-small"
                                        onClick={() => handleCopyLink(inv)}
                                        title="Copiar enlace con token"
                                      >
                                        {copiedId === inv.id ? <Check size={13} /> : <Copy size={13} />}
                                      </button>
                                      <a
                                        href={buildInvitationUrl(inv.token)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn-card-small"
                                        title="Abrir invitación"
                                      >
                                        <ExternalLink size={13} />
                                      </a>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </article>
                );
              })()}
            </div>
          )}
        </section>
      )}

      {/* ============================================================ */}
      {/* ============== TAB: ALERTAS Y DISPOSITIVOS ================= */}
      {/* ============================================================ */}
      {activeTab === 'alerts' && (
        <section className="dashboard-panel">
          <div className="panel-header-with-actions">
            <div>
              <h2>🔔 Centro de Notificaciones y Alertas</h2>
              <p className="panel-helper" style={{ marginBottom: 0 }}>
                Recibe notificaciones en tu celular cada vez que un invitado confirme o modifique su asistencia.
              </p>
            </div>
            {displayAlerts.length > 0 && (
              <button
                type="button"
                className="btn-mark-all-read"
                onClick={handleMarkAllRead}
              >
                <CheckCheck size={16} />
                <span>Marcar todas como leídas</span>
              </button>
            )}
          </div>

          {/* Banner explicativo de cómo funcionan las notificaciones para ciertos dispositivos */}
          <div className="alerts-explanation-box">
            <div className="explanation-icon">
              <ShieldCheck size={28} />
            </div>
            <div>
              <h4>¿Cómo funciona la activación de notificaciones solo para ustedes?</h4>
              <p>
                Las notificaciones web se vinculan <strong>exclusivamente al navegador del teléfono</strong> donde tú o tu esposa inicien sesión con el PIN y pulsen el botón <em>"Activar Notificaciones en este Celular"</em>. Los invitados que entran a su enlace personal nunca tienen acceso a este panel y sus dispositivos jamás recibirán estas alertas.
              </p>
            </div>
          </div>

          <div className="alerts-dashboard-grid">
            {/* Tarjeta de Registro del Dispositivo Actual */}
            <div className="admin-device-card">
              <div className="device-card-header">
                <Smartphone size={20} />
                <h3>Notificaciones en este Dispositivo</h3>
              </div>

              <div className="device-status-indicator">
                <span
                  className={`status-dot ${
                    notificationPerm === 'granted' && isThisDeviceRegistered
                      ? 'is-active'
                      : 'is-inactive'
                  }`}
                />
                <span>
                  {notificationPerm === 'granted' && isThisDeviceRegistered
                    ? '✅ Notificaciones activas en este celular'
                    : notificationPerm === 'denied'
                    ? '❌ Permiso bloqueado en el navegador de este teléfono'
                    : '⚠️ Notificaciones no activas aún en este teléfono'}
                </span>
              </div>

              <div className="form-group" style={{ marginTop: '12px' }}>
                <label>Nombre o etiqueta de este teléfono</label>
                <input
                  type="text"
                  placeholder="Ej. Celular de Papá o Celular de Mamá"
                  value={deviceNickname}
                  onChange={(e) => setDeviceNickname(e.target.value)}
                />
              </div>

              <div className="device-action-buttons">
                <button
                  type="button"
                  className="btn-enable-push"
                  onClick={handleRegisterThisDevice}
                >
                  <Bell size={16} />
                  <span>Activar Notificaciones en este Celular</span>
                </button>

                <button
                  type="button"
                  className="btn-test-chime"
                  onClick={handleTestChime}
                  title="Reproducir campana estelar de prueba"
                >
                  <Volume2 size={16} />
                  <span>Probar Sonido</span>
                </button>
              </div>

              {/* Lista de Dispositivos Registrados de los Papás */}
              <div className="registered-devices-sublist">
                <h4>Teléfonos Autorizados Registrados ({registeredDevices.length}):</h4>
                {registeredDevices.length === 0 ? (
                  <p className="no-devices-text">
                    No hay teléfonos registrados todavía. Abre /mi_dashboard en el celular de papá y en el de mamá, y pulsa el botón dorado arriba.
                  </p>
                ) : (
                  <ul>
                    {registeredDevices.map((dev) => (
                      <li key={dev.id}>
                        <div>
                          <strong>{dev.name}</strong>
                          <small>
                            {dev.platform} • Registrado el{' '}
                            {new Date(dev.registeredAt).toLocaleDateString()}
                          </small>
                          {dev.id === thisDeviceId && (
                            <span className="current-device-tag">Este teléfono</span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn-delete-device"
                          onClick={() => handleUnregisterDevice(dev.id)}
                          title="Desvincular este dispositivo"
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Tarjeta de Configuración de WhatsApp de los Papás */}
            <div className="admin-device-card">
              <div className="device-card-header">
                <MessageCircle size={20} />
                <h3>Teléfonos de WhatsApp (Papá y Mamá)</h3>
              </div>
              <p className="device-card-help">
                Configura los números de WhatsApp para reenviarse alertas de confirmación con 1 clic:
              </p>

              <form onSubmit={handleSaveAdminPhones} className="dashboard-form">
                <div className="form-group">
                  <label>
                    <Phone size={14} /> WhatsApp Papá
                  </label>
                  <input
                    type="tel"
                    placeholder="Ej. +502 5555 1234"
                    value={adminPhoneDad}
                    onChange={(e) => setAdminPhoneDad(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>
                    <Phone size={14} /> WhatsApp Mamá
                  </label>
                  <input
                    type="tel"
                    placeholder="Ej. +502 5555 5678"
                    value={adminPhoneMom}
                    onChange={(e) => setAdminPhoneMom(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn-save-settings">
                  <Check size={16} />
                  <span>Guardar Números de WhatsApp</span>
                </button>
              </form>
            </div>
          </div>

          {/* Feed de Alertas / Historial en Vivo */}
          <div className="alerts-feed-section">
            <div className="feed-header">
              <h3>Historial de Confirmaciones en Vivo ({displayAlerts.length})</h3>
              <span className="live-pulse-badge">● Escuchando en tiempo real</span>
            </div>

            {displayAlerts.length === 0 ? (
              <div className="empty-alerts-box">
                <Sparkles size={32} />
                <p>
                  Aún no hay confirmaciones registradas. Cuando un invitado confirme o modifique su asistencia, aparecerá aquí al instante y sonará la campana.
                </p>
              </div>
            ) : (
              <div className="alerts-list">
                {displayAlerts.map((al) => {
                  const isUnread = !al.read;
                  return (
                    <article
                      key={al.id}
                      className={`alert-card ${isUnread ? 'is-unread' : ''}`}
                    >
                      <div className="alert-card-top">
                        <div className="alert-title-row">
                          {isUnread && (
                            <span className="alert-unread-dot" title="No leída" />
                          )}
                          <h4>{al.displayTitle}</h4>
                          <span className={`scope-badge is-${al.eventScope}`}>
                            {al.eventScope === 'party_only'
                              ? '🎂 Solo Cumpleaños'
                              : '🕊️ Bautizo + Cumpleaños'}
                          </span>
                        </div>
                        <span className="alert-timestamp">
                          <Clock size={12} />{' '}
                          {new Date(al.timestamp).toLocaleString()}
                        </span>
                      </div>

                      <p className="alert-summary-text">{al.summary}</p>

                      {al.details && (
                        <div className="alert-details-tags">
                          {al.details.attending.length > 0 && (
                            <span className="alert-tag-attending">
                              ✓ Asisten: {al.details.attending.join(', ')}
                            </span>
                          )}
                          {al.details.declined.length > 0 && (
                            <span className="alert-tag-declined">
                              ✕ No asisten: {al.details.declined.join(', ')}
                            </span>
                          )}
                          {al.details.plusOnes.length > 0 && (
                            <span className="alert-tag-plus">
                              + Acompañantes: {al.details.plusOnes.join(', ')}
                            </span>
                          )}
                          {al.details.notes && (
                            <p className="alert-guest-note">
                              💬 <em>"{al.details.notes}"</em>
                            </p>
                          )}
                        </div>
                      )}

                      <div className="alert-card-actions">
                        <button
                          type="button"
                          className="btn-forward-wa"
                          onClick={() => handleForwardAlertWhatsApp('mom', al)}
                          title="Enviar aviso al WhatsApp de Mamá"
                        >
                          <Send size={13} />
                          <span>Avisar a Mamá</span>
                        </button>

                        <button
                          type="button"
                          className="btn-forward-wa"
                          onClick={() => handleForwardAlertWhatsApp('dad', al)}
                          title="Enviar aviso al WhatsApp de Papá"
                        >
                          <Send size={13} />
                          <span>Avisar a Papá</span>
                        </button>

                        {isUnread && (
                          <button
                            type="button"
                            className="btn-mark-read"
                            onClick={() => handleMarkAlertRead(al.id)}
                            title="Marcar como leída"
                          >
                            <Check size={14} />
                            <span>Leída</span>
                          </button>
                        )}

                        <button
                          type="button"
                          className="btn-delete-alert"
                          onClick={() => handleDeleteAlert(al.id)}
                          title="Eliminar registro de alerta"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ============================================================ */}
      {/* ==================== TAB 2: MESAS Y ASIENTOS ================ */}
      {/* ============================================================ */}
      {activeTab === 'tables' && (
        <div className="tables-management-layout">
          {/* Métricas Generales de Mesas */}
          <div className="tables-summary-grid">
            <div className="table-kpi-card">
              <span>Mesas Creadas</span>
              <strong>{tableMetrics.totalTables}</strong>
              <small>Capacidad total: {tableMetrics.totalSalonCapacity} personas</small>
            </div>
            <div className="table-kpi-card" style={{ borderLeft: '4px solid #38a169' }}>
              <span>Asientos Ocupados</span>
              <strong style={{ color: '#1f663c' }}>{tableMetrics.totalSeatsOccupied}</strong>
              <small>Personas confirmadas asignadas</small>
            </div>
            <div className="table-kpi-card" style={{ borderLeft: '4px solid #3182ce' }}>
              <span>Asientos Libres</span>
              <strong style={{ color: '#1a4971' }}>{tableMetrics.totalSeatsAvailable}</strong>
              <small>Disponibles para asignar</small>
            </div>
            <div className="table-kpi-card" style={{ borderLeft: '4px solid #dd6b20' }}>
              <span>Mesas Llenas</span>
              <strong>{tableMetrics.fullTablesCount}</strong>
              <small>
                {tableMetrics.overcapacityTablesCount > 0
                  ? `⚠️ ${tableMetrics.overcapacityTablesCount} con sobrecupo`
                  : 'Sin sobrecupos'}
              </small>
            </div>
          </div>

          <div className="dashboard-content-columns">
            {/* Columna Izquierda: Formulario Crear / Editar Mesa */}
            <section className="dashboard-panel">
              <h2>{editingTableId ? 'Editar Mesa' : 'Agregar Nueva Mesa'}</h2>
              <p className="panel-helper">
                Define el nombre o número de la mesa y la cantidad máxima de personas permitidas para evitar sobrecupos.
              </p>

              <form onSubmit={handleSaveTable} className="dashboard-form">
                <div className="form-group">
                  <label>Nombre o Número de Mesa</label>
                  <input
                    type="text"
                    placeholder="Ej. Mesa 1, Mesa de Honor o Mesa Familia García"
                    value={tableName}
                    onChange={(e) => setTableName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Capacidad máxima (personas)</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={tableCapacity}
                      onChange={(e) => setTableCapacity(Math.max(1, Number(e.target.value)))}
                      required
                    />
                    <small style={{ color: '#7a6544' }}>Cantidad de sillas/personas</small>
                  </div>

                  <div className="form-group">
                    <label>Atajos de capacidad</label>
                    <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                      {[6, 8, 10, 12].map((cap) => (
                        <button
                          key={cap}
                          type="button"
                          className="btn-card-small"
                          onClick={() => setTableCapacity(cap)}
                          style={{
                            fontWeight: tableCapacity === cap ? 800 : 500,
                            borderColor: tableCapacity === cap ? '#2b2111' : '#cfbe9e',
                          }}
                        >
                          {cap} pers.
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="form-group">
                  <label>Notas de ubicación (opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. Cerca de la pista, Frente al jardín"
                    value={tableNotes}
                    onChange={(e) => setTableNotes(e.target.value)}
                  />
                </div>

                {tableFormFeedback && (
                  <div className="form-feedback-banner">{tableFormFeedback}</div>
                )}

                <div className="form-actions">
                  {editingTableId && (
                    <button
                      type="button"
                      className="btn-secondary-journey"
                      onClick={resetTableForm}
                    >
                      Cancelar
                    </button>
                  )}
                  <button type="submit" className="btn-start-journey">
                    <Plus size={16} />
                    <span>{editingTableId ? 'Guardar Cambios' : 'Crear Mesa'}</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Columna Derecha: Tarjetas de Mesas */}
            <section className="dashboard-panel">
              <div className="panel-header-with-filter">
                <h2>Mesas del Evento ({tables.length})</h2>
              </div>

              {tables.length === 0 ? (
                <div className="empty-state-notice">
                  <Table size={36} style={{ margin: '0 auto 10px', color: '#bca680' }} />
                  <h4>No hay mesas registradas aún</h4>
                  <p>Crea tu primera mesa en el formulario de la izquierda (ej. Mesa 1 con 8 o 10 personas).</p>
                </div>
              ) : (
                <div className="tables-cards-grid">
                  {tables.map((tbl) => {
                    const occ = calculateTableOccupancy(tbl.id, tbl.capacity, invitations);
                    const pct = Math.min(100, Math.round((occ.confirmedCount / tbl.capacity) * 100));

                    let meterColor = 'is-green';
                    let tagClass = 'is-green';
                    if (occ.isOverCapacity) {
                      meterColor = 'is-red';
                      tagClass = 'is-red';
                    } else if (occ.confirmedCount >= tbl.capacity) {
                      meterColor = 'is-full';
                      tagClass = 'is-full';
                    } else if (pct >= 75) {
                      meterColor = 'is-yellow';
                      tagClass = 'is-yellow';
                    }

                    return (
                      <div
                        key={tbl.id}
                        className={`table-card ${occ.isOverCapacity ? 'is-overcap' : ''}`}
                      >
                        <div className="table-card-top">
                          <div>
                            <h3>{tbl.name}</h3>
                            {tbl.notes && <p className="table-card-notes">{tbl.notes}</p>}
                          </div>

                          <span className={`table-capacity-tag ${tagClass}`}>
                            {occ.confirmedCount} / {tbl.capacity} pers.
                          </span>
                        </div>

                        {/* Barra de Ocupación Visual */}
                        <div className="table-meter-container">
                          <div className="table-meter-bar">
                            <div
                              className={`table-meter-fill ${meterColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="table-meter-labels">
                            <span>
                              {occ.confirmedCount} confirmados ({occ.expectedCount} previstos)
                            </span>
                            <span>
                              {occ.isOverCapacity
                                ? `⚠️ Sobrecupo (+${occ.confirmedCount - tbl.capacity})`
                                : `${occ.availableSeats} libres`}
                            </span>
                          </div>
                        </div>

                        {occ.isOverCapacity && (
                          <div className="table-overcap-alert">
                            <AlertTriangle size={14} />
                            <span>¡Esta mesa supera su capacidad máxima!</span>
                          </div>
                        )}

                        {/* Lista de Invitados Sentados */}
                        <div style={{ marginTop: '4px' }}>
                          <span
                            style={{
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              color: '#6e5833',
                              letterSpacing: '0.04em',
                            }}
                          >
                            Invitados Asignados ({occ.memberNames.length}):
                          </span>

                          <div className="table-guests-chips" style={{ marginTop: '5px' }}>
                            {occ.memberNames.length === 0 ? (
                              <small style={{ color: '#97825f', fontStyle: 'italic' }}>
                                Ninguna persona asignada todavía.
                              </small>
                            ) : (
                              occ.memberNames.map((g, idx) => (
                                <div key={idx} className="table-guest-item-row">
                                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                                    <span className="table-guest-item-name">{g.name}</span>
                                    <small>{g.invitationTitle}</small>
                                  </div>
                                  <span
                                    className={`status-tag is-${g.status}`}
                                    style={{ fontSize: '0.68rem', padding: '1px 6px' }}
                                  >
                                    {g.status === 'attending'
                                      ? '✓ Asiste'
                                      : g.status === 'declined'
                                      ? '✕ No'
                                      : '⏳'}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Botones de acción */}
                        <div className="table-card-actions">
                          <button
                            type="button"
                            className="btn-card-small"
                            onClick={() => handleEditTable(tbl)}
                          >
                            <Edit3 size={13} /> Editar
                          </button>
                          <button
                            type="button"
                            className="btn-card-small is-danger"
                            onClick={() => handleDeleteTable(tbl)}
                          >
                            <Trash2 size={13} /> Eliminar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ==================== TAB 3: INVITACIONES (TOKENS) =========== */}
      {/* ============================================================ */}
      {activeTab === 'invitations' && (
        <div className="dashboard-content-columns">
          {/* Columna Izquierda: Formulario Crear / Editar Invitación */}
          <section className="dashboard-panel">
            <h2>{editingId ? 'Editar Invitación' : 'Nueva Invitación con Token'}</h2>
            <p className="panel-helper">
              Crea invitaciones individuales o por pareja (ej. <em>Esposos Picapiedra</em> con Juan y María para selección individual), asigna acompañantes permitidos (+1/+2/+3), teléfono para WhatsApp y mesa del evento.
            </p>

            <form onSubmit={handleSaveInvitation} className="dashboard-form">
              <div className="form-group">
                <label>Título que dirá la invitación</label>
                <input
                  type="text"
                  placeholder="Ej. Esposos Picapiedra o Mateo Picapiedra"
                  value={displayTitle}
                  onChange={(e) => setDisplayTitle(e.target.value)}
                  required
                />
              </div>

              {/* Selector de Categoría de Público (Niño(s)+Adulto vs Solo Adultos) */}
              <div className="form-group">
                <label>
                  <Users size={14} /> Categoría de Invitados (Público y Mensaje)
                </label>
                <div className="scope-selection-grid">
                  <label
                    className={`scope-select-box ${
                      invAudienceType === 'kids_with_adult' ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="invAudience"
                      checked={invAudienceType === 'kids_with_adult'}
                      onChange={() => handleAudienceTypeChange('kids_with_adult')}
                    />
                    <div>
                      <strong>🧒 Niño(s) + 1 Adulto acompañante</strong>
                      <p>
                        Saluda a los niños por su nombre e incluye espacio reservado para 1 adulto acompañante.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`scope-select-box ${
                      invAudienceType === 'adults_only' ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="invAudience"
                      checked={invAudienceType === 'adults_only'}
                      onChange={() => handleAudienceTypeChange('adults_only')}
                    />
                    <div>
                      <strong>👤 Solo Adultos</strong>
                      <p>
                        Invitación exclusiva para adulto(s) con el saludo personalizado de Christopher Gabriel.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Selector de Tipo de Evento / Horario */}
              <div className="form-group">
                <label>
                  <Calendar size={14} /> Tipo de Invitación / Evento al que asiste
                </label>
                <div className="scope-selection-grid">
                  <label
                    className={`scope-select-box ${
                      invEventScope === 'full' ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="invScope"
                      checked={invEventScope === 'full'}
                      onChange={() => setInvEventScope('full')}
                    />
                    <div>
                      <strong>🕊️ Sacramento del Bautismo, Almuerzo + Fiesta de Cumpleaños</strong>
                      <p>
                        Sacramento del Bautismo a las {eventInfo.massTime}, almuerzo a las {eventInfo.lunchTime} y continúa con el cumpleaños a las {eventInfo.partyTime}.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`scope-select-box ${
                      invEventScope === 'party_only' ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="invScope"
                      checked={invEventScope === 'party_only'}
                      onChange={() => setInvEventScope('party_only')}
                    />
                    <div>
                      <strong>🎂 Solo Fiesta de Cumpleaños</strong>
                      <p>
                        Inicia a las {eventInfo.partyTime}. Oculta el Sacramento del Bautismo ({eventInfo.massTime}) y el almuerzo ({eventInfo.lunchTime}) en la tarjeta del invitado.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>
                    <Phone size={14} /> Teléfono general / WhatsApp
                  </label>
                  <input
                    type="tel"
                    placeholder="Ej. +502 5555 1234"
                    value={invPhone}
                    onChange={(e) => setInvPhone(e.target.value)}
                  />
                  <small style={{ color: '#7a6544' }}>Para compartirle directamente por WhatsApp</small>
                </div>

                <div className="form-group">
                  <label>
                    <Table size={14} /> Mesa asignada para el evento
                  </label>
                  <select
                    value={invTableId}
                    onChange={(e) => setInvTableId(e.target.value)}
                  >
                    <option value="">(Sin mesa asignada por ahora)</option>
                    {tables.map((t) => {
                      const occ = calculateTableOccupancy(
                        t.id,
                        t.capacity,
                        invitations.filter((i) => i.id !== editingId)
                      );
                      return (
                        <option key={t.id} value={t.id}>
                          {t.name} ({occ.confirmedCount}/{t.capacity} pers. - {occ.availableSeats} libres)
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>Grupo Familiar (para ver quiénes confirman)</label>
                  <select
                    value={selectedFamilyId}
                    onChange={(e) => setSelectedFamilyId(e.target.value)}
                  >
                    <option value="">Sin grupo familiar (Individual)</option>
                    {families.map((fam) => (
                      <option key={fam.id} value={fam.id}>
                        {fam.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Acompañantes extra permitidos (+1/+2/+3)</label>
                  <select
                    value={maxPlusOnes}
                    onChange={(e) =>
                      setMaxPlusOnes(Number(e.target.value) as 0 | 1 | 2 | 3)
                    }
                  >
                    <option value={0}>Sin acompañantes (+0, solo titulares)</option>
                    <option value={1}>Permitir +1 acompañante</option>
                    <option value={2}>Permitir hasta +2 acompañantes</option>
                    <option value={3}>Permitir hasta +3 acompañantes</option>
                  </select>
                </div>
              </div>

              {/* Lista de Personas Titulares en esta Invitación */}
              <div className="form-group">
                <label>
                  Personas en esta invitación (nombre, rol y teléfono individual)
                </label>
                <div className="members-inputs-stack">
                  {memberNames.map((name, idx) => (
                    <div key={idx} className="member-input-row" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {invAudienceType === 'kids_with_adult' && (
                        <select
                          className="member-role-select"
                          value={memberRoles[idx] || 'child'}
                          onChange={(e) => {
                            const copy = [...memberRoles];
                            copy[idx] = e.target.value as MemberRole;
                            setMemberRoles(copy);
                          }}
                          aria-label="Rol de la persona"
                        >
                          <option value="child">🧒 Niño/a</option>
                          <option value="adult">👤 Adulto</option>
                        </select>
                      )}
                      <input
                        type="text"
                        placeholder={
                          invAudienceType === 'kids_with_adult'
                            ? memberRoles[idx] === 'adult'
                              ? 'Nombre del adulto acompañante'
                              : `Nombre del niño/a #${idx + 1}`
                            : `Nombre persona #${idx + 1}`
                        }
                        value={name}
                        onChange={(e) => {
                          const copy = [...memberNames];
                          copy[idx] = e.target.value;
                          setMemberNames(copy);
                        }}
                        style={{ flex: 1.2, minWidth: '150px' }}
                        required
                      />
                      <input
                        type="tel"
                        placeholder="WhatsApp (opcional)"
                        value={memberPhones[idx] || ''}
                        onChange={(e) => {
                          const copy = [...memberPhones];
                          copy[idx] = e.target.value;
                          setMemberPhones(copy);
                        }}
                        style={{ flex: 0.9, maxWidth: '170px' }}
                      />
                      {memberNames.length > 1 && (
                        <button
                          type="button"
                          className="btn-icon-danger"
                          onClick={() => {
                            setMemberNames(memberNames.filter((_, i) => i !== idx));
                            setMemberRoles(memberRoles.filter((_, i) => i !== idx));
                            setMemberPhones(memberPhones.filter((_, i) => i !== idx));
                          }}
                          title="Quitar persona"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {invAudienceType === 'kids_with_adult' ? (
                  <div className="member-add-actions-row">
                    <button
                      type="button"
                      className="btn-add-member-line"
                      onClick={() => {
                        setMemberNames([...memberNames, '']);
                        setMemberRoles([...memberRoles, 'child']);
                        setMemberPhones([...memberPhones, '']);
                      }}
                    >
                      <Plus size={14} />
                      <span>Agregar otro niño/a</span>
                    </button>
                    <button
                      type="button"
                      className="btn-add-member-line"
                      onClick={() => {
                        setMemberNames([...memberNames, '']);
                        setMemberRoles([...memberRoles, 'adult']);
                        setMemberPhones([...memberPhones, '']);
                      }}
                    >
                      <Plus size={14} />
                      <span>Agregar adulto acompañante</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn-add-member-line"
                    onClick={() => {
                      setMemberNames([...memberNames, '']);
                      setMemberRoles([...memberRoles, 'adult']);
                      setMemberPhones([...memberPhones, '']);
                    }}
                  >
                    <Plus size={14} />
                    <span>
                      Agregar otra persona titular a esta misma invitación (ej. Esposa/Esposo)
                    </span>
                  </button>
                )}
              </div>

              {/* Vista previa en vivo del mensaje personalizado */}
              <div className="invitation-greeting-preview">
                <span className="preview-kicker">
                  Vista previa del texto base que verá el invitado:
                </span>
                <p>
                  {buildInvitationGreetingMessage({
                    audienceType: invAudienceType,
                    displayTitle,
                    members: memberNames.map((n, idx) => ({
                      id: `preview-${idx}`,
                      name: n,
                      status: 'pending',
                      role:
                        invAudienceType === 'kids_with_adult'
                          ? memberRoles[idx] || 'child'
                          : 'adult',
                    })),
                  })}
                </p>
              </div>

              <div className="form-group">
                <label>Token único (opcional, se autogenera si se deja vacío)</label>
                <input
                  type="text"
                  placeholder="Ej. esposos-picapiedra"
                  value={customToken}
                  onChange={(e) => setCustomToken(e.target.value)}
                />
              </div>

              {formFeedback && (
                <div className="form-feedback-banner">{formFeedback}</div>
              )}

              <div className="form-actions">
                {editingId && (
                  <button
                    type="button"
                    className="btn-secondary-journey"
                    onClick={resetInvitationForm}
                  >
                    Cancelar edición
                  </button>
                )}
                <button type="submit" className="btn-start-journey">
                  <Plus size={16} />
                  <span>{editingId ? 'Guardar cambios' : 'Crear invitación'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Columna Derecha: Tarjetas de Invitaciones */}
          <section className="dashboard-panel">
            <div className="panel-header-with-filter">
              <h2>Invitaciones Generadas</h2>
              <button
                type="button"
                className="btn-import-csv"
                onClick={handleOpenCsvImportModal}
                title="Importar invitados desde un archivo CSV"
              >
                <Upload size={14} />
                <span>Cargar Lista CSV</span>
              </button>
            </div>

            <div className="invitations-cards-list">
              {invitations.map((inv) => {
                const famName = families.find((f) => f.id === inv.familyGroupId)?.name;
                const assignedTable = tables.find((t) => t.id === inv.tableId);
                const kidsInv = isKidsInvitation(inv);

                return (
                  <article key={inv.id} className="inv-admin-card">
                    <div className="inv-admin-card-top">
                      <div>
                        <div className="inv-badges-row">
                          {famName ? (
                            <span className="badge-family">{famName}</span>
                          ) : (
                            <span className="badge-individual">Individual</span>
                          )}

                          <span className={`scope-badge is-${inv.eventScope || 'full'}`}>
                            {inv.eventScope === 'party_only'
                              ? '🎂 Solo Cumpleaños'
                              : '🕊️ Bautizo + Cumple'}
                          </span>

                          <span
                            className={`audience-badge ${
                              kidsInv ? 'is-kids' : 'is-adults'
                            }`}
                          >
                            {kidsInv ? '🧒 Niño(s) + Adulto' : '👤 Solo Adultos'}
                          </span>

                          <span className="badge-plus">
                            {inv.maxPlusOnes > 0
                              ? `Habilitado +${inv.maxPlusOnes}`
                              : 'Sin +1'}
                          </span>

                          {assignedTable ? (
                            <span
                              className="badge-table"
                              style={{
                                background: '#eaf2fd',
                                color: '#1a4b81',
                                borderRadius: '999px',
                                padding: '2px 8px',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                              }}
                            >
                              🪑 {assignedTable.name}
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.68rem', color: '#97825f', padding: '2px 4px' }}>
                              Sin mesa
                            </span>
                          )}

                          <code className="badge-token">?t={inv.token}</code>
                        </div>

                        <h3>{inv.displayTitle}</h3>

                        {inv.phone && (
                          <small style={{ color: '#5a4628', fontWeight: 600 }}>
                            📱 Teléfono: {inv.phone}
                          </small>
                        )}
                      </div>

                      <div className="inv-card-icon-actions">
                        <button
                          type="button"
                          onClick={() => handleLoadInvitationForEdit(inv)}
                          title="Editar invitación"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`¿Eliminar la invitación "${inv.displayTitle}"?`)) {
                              deleteInvitationRecord(inv.id);
                            }
                          }}
                          title="Eliminar invitación"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    {/* Estado individual de miembros */}
                    <div className="inv-members-status-list">
                      {inv.members.map((m) => (
                        <div key={m.id} className="member-status-pill-row">
                          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span>{m.name}</span>
                            {(kidsInv || m.role) && (
                              <span
                                className={`member-role-pill ${
                                  (m.role || (kidsInv ? 'child' : 'adult')) === 'child'
                                    ? 'is-child'
                                    : 'is-adult'
                                }`}
                              >
                                {(m.role || (kidsInv ? 'child' : 'adult')) === 'child'
                                  ? 'Niño/a'
                                  : 'Adulto'}
                              </span>
                            )}
                            {m.phone && (
                              <small style={{ color: '#776241' }}>({m.phone})</small>
                            )}
                          </span>
                          <span className={`status-tag is-${m.status}`}>
                            {m.status === 'attending'
                              ? '✓ Sí asiste'
                              : m.status === 'declined'
                              ? '✕ No asiste'
                              : '⏳ Pendiente'}
                          </span>
                        </div>
                      ))}

                      {/* Acompañantes seleccionados */}
                      {inv.selectedPlusOnesCount > 0 && inv.plusOneNames.length > 0 && (
                        <div className="plus-ones-summary">
                          <strong>
                            Acompañantes confirmados (+{inv.selectedPlusOnesCount}):
                          </strong>{' '}
                          {inv.plusOneNames.join(', ')}
                        </div>
                      )}
                    </div>

                    {/* Botones de acción */}
                    <div className="inv-share-actions-row">
                      <button
                        type="button"
                        className="btn-admin-action"
                        onClick={() => handleCopyLink(inv)}
                      >
                        {copiedId === inv.id ? (
                          <>
                            <Check size={14} />
                            <span>¡Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy size={14} />
                            <span>Copiar link</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className="btn-admin-action is-whatsapp"
                        onClick={() => handleShareWhatsApp(inv)}
                      >
                        <Share2 size={14} />
                        <span>WhatsApp</span>
                      </button>

                      <a
                        href={buildInvitationUrl(inv.token)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-admin-action"
                      >
                        <ExternalLink size={14} />
                        <span>Abrir</span>
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ============================================================ */}
      {/* ==================== TAB 4: GRUPOS FAMILIARES =============== */}
      {/* ============================================================ */}
      {activeTab === 'families' && (
        <section className="dashboard-panel">
          <h2>Grupos Familiares</h2>
          <p className="panel-helper">
            Las invitaciones que compartan el mismo Grupo Familiar podrán ver
            entre sí quiénes de su familia ya confirmaron asistencia (y nadie
            fuera de su familia podrá verlo).
          </p>

          <form onSubmit={handleCreateFamily} className="family-create-row">
            <input
              type="text"
              placeholder="Nombre de la familia (ej. Familia Picapiedra)"
              value={newFamilyName}
              onChange={(e) => setNewFamilyName(e.target.value)}
              required
            />
            <button type="submit" className="btn-start-journey">
              <Plus size={16} />
              <span>Crear Familia</span>
            </button>
          </form>

          <div className="families-list-grid">
            {families.map((fam) => {
              const famInvs = invitations.filter((i) => i.familyGroupId === fam.id);
              return (
                <div key={fam.id} className="family-admin-card">
                  <div>
                    <h3>{fam.name}</h3>
                    <small>{famInvs.length} invitaciones vinculadas a esta familia</small>
                  </div>
                  <button
                    type="button"
                    className="btn-icon-danger"
                    onClick={() => {
                      if (window.confirm(`¿Eliminar el grupo familiar "${fam.name}"?`)) {
                        deleteFamilyGroup(fam.id);
                      }
                    }}
                    title="Eliminar grupo familiar"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ============================================================ */}
      {/* ==================== TAB: ÁLBUM PÚBLICO DE FOTOS =========== */}
      {/* ============================================================ */}
      {activeTab === 'gallery' && (
        <section className="dashboard-panel">
          <div className="guests-overview-header">
            <div>
              <h2>Álbum Público de Fotos y Videos</h2>
              <p className="panel-hint">
                Controla en tiempo real si la página pública <code>/fotos</code>{' '}
                está abierta, si los invitados pueden ver las fotos de los demás
                y si pueden subir nuevos recuerdos.
              </p>
            </div>
            <div className="gallery-dashboard-header-actions">
              <a
                href="/fotos"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary-journey"
              >
                <ExternalLink size={15} />
                <span>Abrir /fotos</span>
              </a>
            </div>
          </div>

          {/* Real-time On/Off Switches */}
          <div className="gallery-toggle-grid">
            <div className="gallery-toggle-card">
              <div className="gallery-toggle-info">
                <strong>
                  <Camera size={16} /> Página pública (/fotos)
                </strong>
                <p>
                  {settings.galleryEnabled !== false
                    ? 'Activa: los invitados pueden entrar a /fotos desde su enlace.'
                    : 'Desactivada: muestra aviso de álbum cerrado/en preparación.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.galleryEnabled !== false}
                className={`gallery-switch ${
                  settings.galleryEnabled !== false ? 'is-on' : 'is-off'
                }`}
                onClick={() =>
                  void handleToggleGallerySetting(
                    'galleryEnabled',
                    settings.galleryEnabled === false,
                    'Página pública /fotos'
                  )
                }
              >
                <span>
                  {settings.galleryEnabled !== false ? 'Activado' : 'Desactivado'}
                </span>
              </button>
            </div>

            <div className="gallery-toggle-card is-highlight">
              <div className="gallery-toggle-info">
                <strong>
                  {settings.galleryPublicViewEnabled !== false ? (
                    <Eye size={16} />
                  ) : (
                    <EyeOff size={16} />
                  )}{' '}
                  Ver fotos y videos en público
                </strong>
                <p>
                  {settings.galleryPublicViewEnabled !== false
                    ? 'Activado: los invitados van viendo todas las fotos y videos en vivo.'
                    : 'Desactivado: solo pueden subir sus archivos; las fotos quedan privadas para ustedes.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.galleryPublicViewEnabled !== false}
                className={`gallery-switch ${
                  settings.galleryPublicViewEnabled !== false
                    ? 'is-on'
                    : 'is-off'
                }`}
                onClick={() =>
                  void handleToggleGallerySetting(
                    'galleryPublicViewEnabled',
                    settings.galleryPublicViewEnabled === false,
                    'Ver fotos y videos en público'
                  )
                }
              >
                <span>
                  {settings.galleryPublicViewEnabled !== false
                    ? 'Visible'
                    : 'Oculto'}
                </span>
              </button>
            </div>

            <div className="gallery-toggle-card">
              <div className="gallery-toggle-info">
                <strong>
                  <Upload size={16} /> Permitir subir fotos y videos
                </strong>
                <p>
                  {settings.galleryUploadsEnabled !== false
                    ? 'Activado: los invitados pueden cargar fotos y videos.'
                    : 'Pausado: modo solo lectura para ver recuerdos sin nuevas cargas.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.galleryUploadsEnabled !== false}
                className={`gallery-switch ${
                  settings.galleryUploadsEnabled !== false ? 'is-on' : 'is-off'
                }`}
                onClick={() =>
                  void handleToggleGallerySetting(
                    'galleryUploadsEnabled',
                    settings.galleryUploadsEnabled === false,
                    'Subida de fotos y videos'
                  )
                }
              >
                <span>
                  {settings.galleryUploadsEnabled !== false
                    ? 'Permitido'
                    : 'Pausado'}
                </span>
              </button>
            </div>
          </div>

          {galleryNotice && (
            <p className="rsvp-alert is-success">{galleryNotice}</p>
          )}
          {galleryError && (
            <p className="rsvp-alert is-error">{galleryError}</p>
          )}

          {/* Share Public Link Box */}
          <div className="gallery-share-bar">
            <div className="gallery-share-link-info">
              <strong>Enlace público del álbum para invitados:</strong>
              <code>
                {typeof window !== 'undefined'
                  ? `${window.location.origin}/fotos`
                  : '/fotos'}
              </code>
            </div>
            <div className="gallery-share-buttons">
              <button
                type="button"
                className="btn-small-action"
                onClick={() => {
                  const url = `${window.location.origin}/fotos`;
                  void navigator.clipboard.writeText(url);
                  setCopiedGalleryUrl(true);
                  setTimeout(() => setCopiedGalleryUrl(false), 2200);
                }}
              >
                {copiedGalleryUrl ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedGalleryUrl ? '¡Copiado!' : 'Copiar enlace'}</span>
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `📸 ¡Comparte y mira las fotos y videos de la celebración de Christopher Gabriel aquí!: ${
                    typeof window !== 'undefined'
                      ? `${window.location.origin}/fotos`
                      : ''
                  }`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-small-action is-whatsapp"
              >
                <Share2 size={14} />
                <span>Compartir por WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Firebase Storage & Rules Notice */}
          <div className="gallery-rules-note">
            <ShieldCheck size={16} />
            <span>
              {isFirebaseConnected() ? (
                <>
                  Conectado a Firebase: las <strong>fotos</strong> se guardan
                  automáticamente (en Storage o como respaldo en Firestore{' '}
                  <code>gallery_media</code>). Para subir <strong>videos</strong>{' '}
                  (hasta 100 MB) y fotos en resolución original, asegúrate de
                  tener activado <strong>Firebase Storage</strong> en Firebase
                  Console y publicadas las reglas de{' '}
                  <code>firestore.rules</code> y <code>storage.rules</code>.
                </>
              ) : (
                <>
                  Modo respaldo local activo: las fotos y videos de prueba se
                  guardan localmente en IndexedDB de este navegador.
                </>
              )}
            </span>
          </div>

          {/* Dashboard Gallery Moderation Grid (always visible to parents) */}
          <div className="gallery-feed-toolbar">
            <div>
              <h3>Recuerdos recibidos ({galleryItems.length})</h3>
              <p className="panel-hint">
                Como anfitriones, aquí siempre pueden ver, descargar o eliminar
                cualquier foto o video aunque la vista pública esté desactivada.
              </p>
            </div>
            <div className="gallery-filter-row">
              <button
                type="button"
                className={`gallery-filter-btn ${
                  galleryFilter === 'all' ? 'is-active' : ''
                }`}
                onClick={() => setGalleryFilter('all')}
              >
                Todos ({galleryItems.length})
              </button>
              <button
                type="button"
                className={`gallery-filter-btn ${
                  galleryFilter === 'image' ? 'is-active' : ''
                }`}
                onClick={() => setGalleryFilter('image')}
              >
                <ImageIcon size={13} /> Fotos ({galleryPhotoCount})
              </button>
              <button
                type="button"
                className={`gallery-filter-btn ${
                  galleryFilter === 'video' ? 'is-active' : ''
                }`}
                onClick={() => setGalleryFilter('video')}
              >
                <Film size={13} /> Videos ({galleryVideoCount})
              </button>
            </div>
          </div>

          {galleryLoading ? (
            <div className="empty-state-box">
              Cargando fotos y videos del álbum...
            </div>
          ) : filteredGalleryItems.length === 0 ? (
            <div className="empty-state-box">
              Aún no hay fotos ni videos en el álbum. Comparte el enlace{' '}
              <code>/fotos</code> con tus invitados para empezar a recibir
              recuerdos.
            </div>
          ) : (
            <div className="gallery-media-grid is-dashboard-grid">
              {filteredGalleryItems.map((item) => (
                <article key={item.id} className="gallery-media-card is-admin">
                  <div
                    className="gallery-media-frame"
                    onClick={() => setGalleryLightboxItem(item)}
                  >
                    {item.type === 'image' ? (
                      <img
                        src={item.url}
                        alt={item.caption || item.fileName}
                        loading="lazy"
                      />
                    ) : (
                      <>
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                        />
                        <span className="gallery-video-badge">▶ Video</span>
                      </>
                    )}
                  </div>
                  <div className="gallery-media-footer">
                    <strong>{item.uploaderName}</strong>
                    {item.caption && (
                      <p className="gallery-media-caption">“{item.caption}”</p>
                    )}
                    <small>
                      {formatMediaFileSize(item.sizeBytes)} •{' '}
                      {new Date(item.createdAt).toLocaleString('es-GT', {
                        day: '2-digit',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })}
                    </small>
                    <div className="gallery-admin-card-actions">
                      <button
                        type="button"
                        className="btn-small-action"
                        onClick={() => setGalleryLightboxItem(item)}
                      >
                        <Eye size={13} />
                        <span>Ver</span>
                      </button>
                      <a
                        href={item.url}
                        download={item.fileName}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-small-action"
                      >
                        <Download size={13} />
                        <span>Bajar</span>
                      </a>
                      <button
                        type="button"
                        className="btn-icon-danger"
                        disabled={deletingMediaId === item.id}
                        onClick={() => void handleDeleteGalleryItem(item)}
                        title="Eliminar recuerdo"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ============================================================ */}
      {/* ==================== TAB 5: PARÁMETROS Y FIREBASE =========== */}
      {/* ============================================================ */}
      {activeTab === 'settings' && (
        <div className="dashboard-content-columns">
          <section className="dashboard-panel">
            <h2>Configuración del Evento, Horarios, Lugares y PIN</h2>
            <form onSubmit={handleSaveGlobalSettings} className="dashboard-form">
              <div className="form-group">
                <label>
                  <Calendar size={15} /> Fecha del evento (visible en la invitación)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Sábado, 28 de Noviembre de 2026"
                  value={eventDateInput}
                  onChange={(e) => setEventDateInput(e.target.value)}
                  required
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label>
                    <Clock size={15} /> Fecha y hora límite de última actualización (asistir o no)
                  </label>
                  <input
                    type="datetime-local"
                    value={deadlineInput}
                    onChange={(e) => setDeadlineInput(e.target.value)}
                    required
                  />
                  <small>
                    Los invitados podrán cambiar si asisten o no hasta esta fecha y hora.
                  </small>
                </div>

                <div className="form-group">
                  <label>
                    <Lock size={15} /> PIN de acceso a /mi_dashboard (guardado en Firebase)
                  </label>
                  <input
                    type="text"
                    value={newPinInput}
                    onChange={(e) => setNewPinInput(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Sección 1: Sacramento del Bautismo */}
              <div className="settings-subsection-box">
                <h3>
                  <Church size={16} /> Sacramento del Bautismo (Hora y Lugar editables)
                </h3>
                <div className="form-row-2">
                  <div className="form-group">
                    <label>Hora del Sacramento del Bautismo</label>
                    <input
                      type="text"
                      placeholder="Ej. 10:30 AM"
                      value={massTimeInput}
                      onChange={(e) => setMassTimeInput(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Lugar / Parroquia del Sacramento del Bautismo</label>
                    <input
                      type="text"
                      placeholder="Ej. Parroquia Nuestra Señora..."
                      value={massPlaceInput}
                      onChange={(e) => setMassPlaceInput(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>Dirección del Sacramento del Bautismo</label>
                  <input
                    type="text"
                    placeholder="Dirección exacta de la iglesia"
                    value={massAddressInput}
                    onChange={(e) => setMassAddressInput(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Enlace de Google Maps del Sacramento del Bautismo (opcional)</label>
                  <input
                    type="url"
                    placeholder="https://maps.google.com/?q=..."
                    value={massMapsUrlInput}
                    onChange={(e) => setMassMapsUrlInput(e.target.value)}
                  />
                  <small>
                    Si se deja vacío, se genera automáticamente desde la dirección escrita arriba.
                  </small>
                </div>
              </div>

              {/* Sección 2: Fiesta de Cumpleaños */}
              <div className="settings-subsection-box">
                <h3>
                  <PartyPopper size={16} /> Fiesta de Cumpleaños (Hora y Lugar editables)
                </h3>
                <div className="form-row-2">
                  <div className="form-group">
                    <label>Hora del cumpleaños</label>
                    <input
                      type="text"
                      placeholder="Ej. 2:30 PM"
                      value={partyTimeInput}
                      onChange={(e) => setPartyTimeInput(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Lugar del cumpleaños / recepción</label>
                    <input
                      type="text"
                      placeholder="Ej. Jardín El Pequeño Principito"
                      value={eventPlaceInput}
                      onChange={(e) => setEventPlaceInput(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>Dirección del cumpleaños</label>
                  <input
                    type="text"
                    placeholder="Ej. 4ta Calle 12-45 Zona 10, Ciudad de Guatemala"
                    value={eventAddressInput}
                    onChange={(e) => setEventAddressInput(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Enlace de Google Maps del cumpleaños (opcional)</label>
                  <input
                    type="url"
                    placeholder="https://maps.google.com/?q=..."
                    value={eventMapsUrlInput}
                    onChange={(e) => setEventMapsUrlInput(e.target.value)}
                  />
                  <small>
                    Si se deja vacío, se genera automáticamente desde la dirección escrita arriba.
                  </small>
                </div>
              </div>

              {/* Sección 3: Almuerzo de Bautizo */}
              <div className="settings-subsection-box">
                <h3>
                  <Utensils size={16} /> Almuerzo de Bautizo (Hora y Lugar editables)
                </h3>
                <div className="form-group">
                  <label>Hora del almuerzo</label>
                  <input
                    type="text"
                    placeholder="Ej. 11:30 AM"
                    value={lunchTimeInput}
                    onChange={(e) => setLunchTimeInput(e.target.value)}
                    required
                  />
                </div>

                <label className="settings-checkbox-row">
                  <input
                    type="checkbox"
                    checked={sameLocationForLunchInput}
                    onChange={(e) =>
                      setSameLocationForLunchInput(e.target.checked)
                    }
                  />
                  <span>
                    El almuerzo es en el mismo lugar y dirección que el cumpleaños
                  </span>
                </label>

                {!sameLocationForLunchInput && (
                  <div className="settings-baptism-subfields">
                    <div className="form-group">
                      <label>Lugar del almuerzo</label>
                      <input
                        type="text"
                        placeholder="Nombre del restaurante o salón"
                        value={lunchPlaceInput}
                        onChange={(e) => setLunchPlaceInput(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label>Dirección del almuerzo</label>
                      <input
                        type="text"
                        placeholder="Dirección exacta del almuerzo"
                        value={lunchAddressInput}
                        onChange={(e) => setLunchAddressInput(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label>Enlace de Google Maps del almuerzo (opcional)</label>
                      <input
                        type="url"
                        placeholder="https://maps.google.com/?q=..."
                        value={lunchMapsUrlInput}
                        onChange={(e) => setLunchMapsUrlInput(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Sección 4: Sugerencia de regalo (Habilitar / Deshabilitar en tiempo real) */}
              <div className="settings-subsection-box">
                <h3>
                  <Gift size={16} /> Sugerencia de regalo (mostrar u ocultar en invitaciones)
                </h3>
                <label className="settings-checkbox-row">
                  <input
                    type="checkbox"
                    checked={giftNoteEnabledInput}
                    onChange={(e) => {
                      const nextChecked = e.target.checked;
                      setGiftNoteEnabledInput(nextChecked);
                      void updateGlobalSettings({
                        giftNoteEnabled: nextChecked,
                      }).then(() => {
                        setSettingsSavedMsg(
                          nextChecked
                            ? 'Sugerencia de regalo HABILITADA en todas las invitaciones.'
                            : 'Sugerencia de regalo DESHABILITADA en las invitaciones.'
                        );
                        setTimeout(() => setSettingsSavedMsg(''), 3200);
                      });
                    }}
                  />
                  <span>
                    Habilitar mensaje de sugerencia de regalo en todas las invitaciones (web, WhatsApp y calendario)
                  </span>
                </label>

                <div className="form-group">
                  <label>Título de la sección</label>
                  <input
                    type="text"
                    value={giftNoteTitleInput}
                    onChange={(e) => setGiftNoteTitleInput(e.target.value)}
                    placeholder={invitationConfig.eventDetails.giftNoteTitle}
                  />
                </div>

                <div className="form-group">
                  <label>Texto de la sugerencia de regalo</label>
                  <textarea
                    rows={3}
                    value={giftNoteTextInput}
                    onChange={(e) => setGiftNoteTextInput(e.target.value)}
                    placeholder={invitationConfig.eventDetails.giftNote}
                  />
                  <small>
                    Si modificas este texto, presiona el botón inferior para guardarlo en Firebase. El check de activar/desactivar se guarda al instante.
                  </small>
                </div>
              </div>

              {settingsSavedMsg && (
                <div className="form-feedback-banner">{settingsSavedMsg}</div>
              )}

              <button type="submit" className="btn-start-journey">
                Guardar configuración del evento en base de datos
              </button>
            </form>

            <hr className="panel-divider" />

            <div className="settings-subsection-box" style={{ marginBottom: '16px' }}>
              <h3>🔤 Verificar y reparar tildes (UTF-8)</h3>
              <p className="panel-helper" style={{ marginBottom: '4px' }}>
                Si algún invitado o familia fue guardado anteriormente con caracteres extraños (por ejemplo desde un CSV antiguo), repara todas las tildes y ñ en Firestore a UTF-8 válido.
              </p>
              {utf8RepairMsg && (
                <div className="form-feedback-banner">{utf8RepairMsg}</div>
              )}
              <div>
                <button
                  type="button"
                  className="btn-secondary-journey"
                  onClick={handleRepairDatabaseUtf8}
                  disabled={repairingUtf8}
                >
                  <span>
                    {repairingUtf8
                      ? 'Verificando UTF-8...'
                      : '🔤 Verificar y reparar tildes (UTF-8)'}
                  </span>
                </button>
              </div>
            </div>

            <div className="danger-zone-box">
              <h3>🗑️ Vaciar Base de Datos de Invitados</h3>
              <p className="panel-helper" style={{ marginBottom: '10px' }}>
                Elimina todas las invitaciones, grupos familiares y alertas de confirmación para empezar con una lista limpia. Tu PIN, fecha límite, dirección del evento y teléfonos de papás se conservan intactos.
              </p>

              <label className="settings-checkbox-row" style={{ marginBottom: '12px' }}>
                <input
                  type="checkbox"
                  checked={clearTablesToo}
                  onChange={(e) => setClearTablesToo(e.target.checked)}
                />
                <span>También eliminar las mesas configuradas ({tables.length})</span>
              </label>

              <button
                type="button"
                className="btn-danger-clear"
                onClick={handleClearGuestDatabase}
                disabled={clearingDb}
              >
                <Trash2 size={15} />
                <span>
                  {clearingDb
                    ? 'Vaciando base de datos...'
                    : 'Vaciar invitados, familias y alertas'}
                </span>
              </button>
            </div>
          </section>

          <section className="dashboard-panel">
            <h2>Conexión a Firebase (Cloud Firestore)</h2>
            <p className="panel-helper">
              Puedes colocar tus credenciales en el archivo <code>.env</code>{' '}
              (variables <code>VITE_FIREBASE_*</code>) o pegarlas directamente aquí:
            </p>

            <form onSubmit={handleSaveFirebaseCreds} className="dashboard-form">
              <div className="form-group">
                <label>Firebase apiKey</label>
                <input
                  type="text"
                  placeholder="AIzaSy..."
                  value={fbApiKey}
                  onChange={(e) => setFbApiKey(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Firebase projectId</label>
                <input
                  type="text"
                  placeholder="mi-proyecto-firebase"
                  value={fbProjectId}
                  onChange={(e) => setFbProjectId(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Firebase authDomain (opcional)</label>
                <input
                  type="text"
                  placeholder="mi-proyecto.firebaseapp.com"
                  value={fbAuthDomain}
                  onChange={(e) => setFbAuthDomain(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Firebase appId (opcional)</label>
                <input
                  type="text"
                  placeholder="1:123456:web:abcdef"
                  value={fbAppId}
                  onChange={(e) => setFbAppId(e.target.value)}
                />
              </div>

              <button type="submit" className="btn-start-journey">
                <Database size={16} />
                <span>Guardar credenciales Firebase y reconectar</span>
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Floating Toast Notification when a guest confirms in real-time */}
      {activeToast && (
        <aside
          className="floating-realtime-toast"
          role="alert"
          onClick={() => setActiveTab('alerts')}
        >
          <div className="toast-icon">
            <Bell size={20} />
          </div>
          <div className="toast-body">
            <strong>🌟 ¡Nueva confirmación recibida!</strong>
            <p>{activeToast.summary}</p>
            <small>Toca para abrir el panel de alertas</small>
          </div>
          <button
            type="button"
            className="toast-close-btn"
            onClick={(e) => {
              e.stopPropagation();
              setActiveToast(null);
            }}
            title="Cerrar aviso"
          >
            <X size={15} />
          </button>
        </aside>
      )}

      {/* Modal: Cargar Lista de Invitados desde CSV */}
      {showCsvImportModal && (
        <div
          className="csv-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="csv-modal-title"
          onClick={() => !importingCsv && setShowCsvImportModal(false)}
        >
          <div
            className="csv-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="csv-modal-header">
              <div>
                <h2 id="csv-modal-title">
                  <FileSpreadsheet size={20} /> Cargar Lista de Invitados (CSV)
                </h2>
                <p>
                  Sube tu archivo CSV siguiendo el formato de la plantilla para crear todas las invitaciones, familias y mesas en segundos.
                </p>
              </div>
              <button
                type="button"
                className="btn-card-small"
                onClick={() => !importingCsv && setShowCsvImportModal(false)}
                title="Cerrar ventana"
              >
                <X size={16} />
              </button>
            </div>

            <div className="csv-modal-body">
              {/* Guía rápida + descarga de plantilla */}
              <div className="csv-guide-box">
                <div className="csv-guide-top">
                  <div>
                    <strong>Diseño de columnas de la plantilla:</strong>
                    <p>
                      <code>titulo_invitacion</code>, <code>categoria</code> (<code>ninos_y_adulto</code> / <code>solo_adultos</code>), <code>evento</code> (<code>almuerzo_y_cumple</code> / <code>solo_cumple</code>), <code>ninos</code>, <code>adultos</code>, <code>acompanantes_extra</code> (0–3), <code>telefono</code>, <code>familia</code>, <code>mesa</code>, <code>token</code>.
                    </p>
                    <small>
                      💡 Para varios nombres o teléfonos en una sola celda (ej. 2 niños o pareja), sepáralos con <code>|</code>.
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn-template-csv"
                    onClick={handleDownloadCsvTemplate}
                  >
                    <Download size={14} />
                    <span>Descargar Plantilla CSV</span>
                  </button>
                </div>
              </div>

              {/* Selector de archivo CSV */}
              <label className="csv-upload-dropzone">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileSelected}
                  disabled={importingCsv}
                />
                <Upload size={22} />
                <div>
                  <strong>
                    {csvFileName
                      ? `Archivo seleccionado: ${csvFileName}`
                      : 'Haz clic aquí para seleccionar tu archivo .csv'}
                  </strong>
                  <span>
                    Compatible con Excel (CSV delimitado por comas o punto y coma) y Google Sheets.
                  </span>
                </div>
              </label>

              {/* Error general de encabezados / archivo */}
              {csvSummary?.fileError && (
                <div className="csv-row-error" style={{ padding: '12px 14px', borderRadius: '12px' }}>
                  <AlertTriangle size={16} />
                  <span>{csvSummary.fileError}</span>
                </div>
              )}

              {/* Resumen y vista previa fila por fila */}
              {csvSummary && !csvSummary.fileError && (
                <>
                  <div className="csv-summary-pills">
                    {csvSummary.detectedEncoding && (
                      <span className="guest-kpi-pill is-tabled">
                        <span>Codificación:</span>{' '}
                        <strong>{csvSummary.detectedEncoding} → UTF-8 válido</strong>
                      </span>
                    )}
                    <span className="guest-kpi-pill is-attending">
                      <CheckCircle2 size={14} />
                      <span>Invitaciones válidas:</span>{' '}
                      <strong>{csvSummary.validRows.length}</strong>
                    </span>
                    <span className="guest-kpi-pill is-tabled">
                      <Users size={14} />
                      <span>Personas totales:</span>{' '}
                      <strong>{csvSummary.totalPeopleCount}</strong>
                    </span>
                    {csvSummary.invalidRows.length > 0 && (
                      <span className="guest-kpi-pill is-declined">
                        <XCircle size={14} />
                        <span>Filas con error (se omitirán):</span>{' '}
                        <strong>{csvSummary.invalidRows.length}</strong>
                      </span>
                    )}
                    {csvSummary.newFamilies.length > 0 && (
                      <span className="guest-kpi-pill is-pending">
                        <span>Familias nuevas a crear:</span>{' '}
                        <strong>{csvSummary.newFamilies.join(', ')}</strong>
                      </span>
                    )}
                    {csvSummary.newTables.length > 0 && (
                      <span className="guest-kpi-pill is-pending">
                        <span>Mesas nuevas (cap. 8):</span>{' '}
                        <strong>{csvSummary.newTables.join(', ')}</strong>
                      </span>
                    )}
                  </div>

                  <div className="csv-preview-table-wrap">
                    <table className="guests-table">
                      <thead>
                        <tr>
                          <th>Línea</th>
                          <th>Invitación / Categoría / Evento</th>
                          <th>Integrantes y +Extra</th>
                          <th>Teléfono / Familia / Mesa / Token</th>
                          <th>Validación</th>
                        </tr>
                      </thead>
                      <tbody>
                        {csvSummary.rows.map((row) => {
                          const hasErr = row.errors.length > 0;
                          return (
                            <tr
                              key={`${row.rowNumber}-${row.token}`}
                              className={hasErr ? 'csv-tr-error' : ''}
                            >
                              <td>#{row.rowNumber}</td>
                              <td>
                                <div className="guest-name-cell">
                                  <span className="guest-primary-name">
                                    {row.displayTitle || '(Sin título)'}
                                  </span>
                                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '3px' }}>
                                    <span
                                      className={`audience-badge ${
                                        row.audienceType === 'kids_with_adult'
                                          ? 'is-kids'
                                          : 'is-adults'
                                      }`}
                                    >
                                      {row.audienceType === 'kids_with_adult'
                                        ? '🧒 Niño(s) + Adulto'
                                        : '👤 Solo Adultos'}
                                    </span>
                                    <span className={`scope-badge is-${row.eventScope}`}>
                                      {row.eventScope === 'party_only'
                                        ? '🎂 Solo Cumple'
                                        : '🕊️ Bautizo + Cumple'}
                                    </span>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  {row.members.map((m, idx) => (
                                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                      <span>{m.name}</span>
                                      <span
                                        className={`member-role-pill ${
                                          m.role === 'child' ? 'is-child' : 'is-adult'
                                        }`}
                                      >
                                        {m.role === 'child' ? 'Niño/a' : 'Adulto'}
                                      </span>
                                    </div>
                                  ))}
                                  {row.maxPlusOnes > 0 && (
                                    <small style={{ color: '#7a5513', fontWeight: 700 }}>
                                      +{row.maxPlusOnes} acompañante(s)
                                    </small>
                                  )}
                                </div>
                              </td>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '0.76rem' }}>
                                  {row.phone && <span>📱 {row.phone}</span>}
                                  {row.familyName && <span>👨‍👩‍👧 {row.familyName}</span>}
                                  {row.tableName && <span>🪑 {row.tableName}</span>}
                                  {row.token && (
                                    <code className="badge-token" style={{ alignSelf: 'flex-start' }}>
                                      ?t={row.token}
                                    </code>
                                  )}
                                </div>
                              </td>
                              <td>
                                {hasErr ? (
                                  <div className="csv-row-error">
                                    {row.errors.map((err, i) => (
                                      <div key={i}>✕ {err}</div>
                                    ))}
                                  </div>
                                ) : (
                                  <div>
                                    <span className="csv-row-ok">✓ Listo</span>
                                    {row.warnings.map((w, i) => (
                                      <div key={i} className="csv-row-warning">
                                        ⚠ {w}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="csv-modal-footer">
              <button
                type="button"
                className="btn-secondary-journey"
                onClick={() => setShowCsvImportModal(false)}
                disabled={importingCsv}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-start-journey"
                onClick={handleConfirmCsvImport}
                disabled={
                  importingCsv ||
                  !csvSummary ||
                  Boolean(csvSummary.fileError) ||
                  csvSummary.validRows.length === 0
                }
              >
                <FileText size={16} />
                <span>
                  {importingCsv
                    ? 'Importando...'
                    : `Importar ${csvSummary?.validRows.length ?? 0} Invitaciones`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dashboard Gallery Preview Modal */}
      {galleryLightboxItem && (
        <div
          className="gallery-lightbox-backdrop"
          onClick={() => setGalleryLightboxItem(null)}
        >
          <div
            className="gallery-lightbox-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="gallery-lightbox-topbar">
              <div>
                <strong>{galleryLightboxItem.uploaderName}</strong>
                <small>{galleryLightboxItem.fileName}</small>
              </div>
              <div className="gallery-lightbox-actions">
                <a
                  href={galleryLightboxItem.url}
                  download={galleryLightboxItem.fileName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-lightbox-action"
                >
                  <Download size={16} />
                  <span>Descargar</span>
                </a>
                <button
                  type="button"
                  className="btn-lightbox-action is-danger"
                  disabled={deletingMediaId === galleryLightboxItem.id}
                  onClick={() => void handleDeleteGalleryItem(galleryLightboxItem)}
                >
                  <Trash2 size={16} />
                  <span>Eliminar</span>
                </button>
                <button
                  type="button"
                  className="btn-lightbox-close"
                  onClick={() => setGalleryLightboxItem(null)}
                  aria-label="Cerrar visor"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="gallery-lightbox-stage">
              {galleryLightboxItem.type === 'image' ? (
                <img
                  src={galleryLightboxItem.url}
                  alt={
                    galleryLightboxItem.caption || galleryLightboxItem.fileName
                  }
                />
              ) : (
                <video
                  key={galleryLightboxItem.id}
                  src={galleryLightboxItem.url}
                  controls
                  playsInline
                  autoPlay
                />
              )}
            </div>

            {galleryLightboxItem.caption && (
              <p className="gallery-lightbox-caption">
                “{galleryLightboxItem.caption}”
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
