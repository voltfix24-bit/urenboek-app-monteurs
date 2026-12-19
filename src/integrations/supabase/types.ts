export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      aanwijs_partijen: {
        Row: {
          id: string
          naam: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          naam: string
        }
        Update: {
          id?: string
          naam?: string
        }
        Relationships: []
      }
      aanwijzingen: {
        Row: {
          aangewezen_door: string
          aangewezen_op: string
          brief_url: string | null
          created_at: string
          geldig_tot: string
          id: string
          medewerker_id: string
          norm: string
          partij_id: string
          rol: string
        }
        ComputedFields: never
        Insert: {
          aangewezen_door: string
          aangewezen_op: string
          brief_url?: string | null
          created_at?: string
          geldig_tot: string
          id?: string
          medewerker_id: string
          norm: string
          partij_id: string
          rol: string
        }
        Update: {
          aangewezen_door?: string
          aangewezen_op?: string
          brief_url?: string | null
          created_at?: string
          geldig_tot?: string
          id?: string
          medewerker_id?: string
          norm?: string
          partij_id?: string
          rol?: string
        }
        Relationships: [
          {
            foreignKeyName: "aanwijzingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aanwijzingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aanwijzingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aanwijzingen_partij_id_fkey"
            columns: ["partij_id"]
            isOneToOne: false
            referencedRelation: "aanwijs_partijen"
            referencedColumns: ["id"]
          },
        ]
      }
      app_setup: {
        Row: {
          created_at: string
          id: string
          setup_done: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          setup_done?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          setup_done?: boolean
        }
        Relationships: []
      }
      bedrijfsgegevens: {
        Row: {
          bedrijfsnaam: string
          betalingstermijn: number
          btw_nummer: string | null
          dba_signaal_weken: number
          email: string | null
          iban: string | null
          iban_naam: string | null
          id: string
          kvk_nummer: string | null
          land: string
          planning_conceptmodus: boolean
          planning_weekgrens: number
          postcode: string | null
          rechtsvorm: string | null
          stad: string | null
          straat: string | null
          telefoon: string | null
          updated_at: string
          updated_by: string | null
          vaste_kosten_per_week: number
          website: string | null
        }
        ComputedFields: never
        Insert: {
          bedrijfsnaam: string
          betalingstermijn?: number
          btw_nummer?: string | null
          dba_signaal_weken?: number
          email?: string | null
          iban?: string | null
          iban_naam?: string | null
          id?: string
          kvk_nummer?: string | null
          land?: string
          planning_conceptmodus?: boolean
          planning_weekgrens?: number
          postcode?: string | null
          rechtsvorm?: string | null
          stad?: string | null
          straat?: string | null
          telefoon?: string | null
          updated_at?: string
          updated_by?: string | null
          vaste_kosten_per_week?: number
          website?: string | null
        }
        Update: {
          bedrijfsnaam?: string
          betalingstermijn?: number
          btw_nummer?: string | null
          dba_signaal_weken?: number
          email?: string | null
          iban?: string | null
          iban_naam?: string | null
          id?: string
          kvk_nummer?: string | null
          land?: string
          planning_conceptmodus?: boolean
          planning_weekgrens?: number
          postcode?: string | null
          rechtsvorm?: string | null
          stad?: string | null
          straat?: string | null
          telefoon?: string | null
          updated_at?: string
          updated_by?: string | null
          vaste_kosten_per_week?: number
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bedrijfsgegevens_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bedrijfsgegevens_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bedrijfsgegevens_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      beschikbaarheid: {
        Row: {
          behandeld_door: string | null
          created_at: string
          datum_tot: string
          datum_van: string
          id: string
          medewerker_id: string
          reden: string | null
          status: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          behandeld_door?: string | null
          created_at?: string
          datum_tot: string
          datum_van: string
          id?: string
          medewerker_id: string
          reden?: string | null
          status?: string
          type?: string
          updated_at?: string
        }
        Update: {
          behandeld_door?: string | null
          created_at?: string
          datum_tot?: string
          datum_van?: string
          id?: string
          medewerker_id?: string
          reden?: string | null
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "beschikbaarheid_behandeld_door_fkey"
            columns: ["behandeld_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beschikbaarheid_behandeld_door_fkey"
            columns: ["behandeld_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beschikbaarheid_behandeld_door_fkey"
            columns: ["behandeld_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beschikbaarheid_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beschikbaarheid_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beschikbaarheid_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      certificaten: {
        Row: {
          bestand_url: string | null
          created_at: string
          ggi_gebieden: string[] | null
          id: string
          medewerker_id: string
          naam: string
          subtype: string | null
          type: string
          updated_at: string
          vervaldatum: string
        }
        ComputedFields: never
        Insert: {
          bestand_url?: string | null
          created_at?: string
          ggi_gebieden?: string[] | null
          id?: string
          medewerker_id: string
          naam: string
          subtype?: string | null
          type?: string
          updated_at?: string
          vervaldatum: string
        }
        Update: {
          bestand_url?: string | null
          created_at?: string
          ggi_gebieden?: string[] | null
          id?: string
          medewerker_id?: string
          naam?: string
          subtype?: string | null
          type?: string
          updated_at?: string
          vervaldatum?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificaten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificaten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificaten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_berichten: {
        Row: {
          afzender_id: string
          created_at: string
          gelezen_op: string | null
          gesprek_id: string
          id: string
          inhoud: string
        }
        ComputedFields: never
        Insert: {
          afzender_id: string
          created_at?: string
          gelezen_op?: string | null
          gesprek_id: string
          id?: string
          inhoud: string
        }
        Update: {
          afzender_id?: string
          created_at?: string
          gelezen_op?: string | null
          gesprek_id?: string
          id?: string
          inhoud?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_berichten_afzender_id_fkey"
            columns: ["afzender_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_berichten_afzender_id_fkey"
            columns: ["afzender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_berichten_afzender_id_fkey"
            columns: ["afzender_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_berichten_gesprek_id_fkey"
            columns: ["gesprek_id"]
            isOneToOne: false
            referencedRelation: "gesprekken"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_berichten: {
        Row: {
          aangemaakt_op: string
          bericht_type: string
          contract_id: string
          gelezen_op: string | null
          id: string
          richting: string
          toelichting: string | null
          wat_klopt_niet: string[] | null
        }
        ComputedFields: never
        Insert: {
          aangemaakt_op?: string
          bericht_type: string
          contract_id: string
          gelezen_op?: string | null
          id?: string
          richting: string
          toelichting?: string | null
          wat_klopt_niet?: string[] | null
        }
        Update: {
          aangemaakt_op?: string
          bericht_type?: string
          contract_id?: string
          gelezen_op?: string | null
          id?: string
          richting?: string
          toelichting?: string | null
          wat_klopt_niet?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_berichten_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracten"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_tokens: {
        Row: {
          contract_id: string
          gebruikt: boolean
          gebruikt_op: string | null
          geldig_tot: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          gebruikt?: boolean
          gebruikt_op?: string | null
          geldig_tot: string
          id?: string
          token: string
        }
        Update: {
          contract_id?: string
          gebruikt?: boolean
          gebruikt_op?: string | null
          geldig_tot?: string
          id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_tokens_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracten"
            referencedColumns: ["id"]
          },
        ]
      }
      contracten: {
        Row: {
          aangemaakt_door: string
          aangemaakt_op: string
          contract_data: NonNullable<Json>
          contract_nummer: string
          einddatum: string | null
          herinnering_verstuurd: boolean
          id: string
          kandidaat_id: string | null
          og_handtekening: string | null
          og_ip: string | null
          og_naam: string | null
          og_profiel_id: string | null
          og_timestamp: string | null
          og_user_agent: string | null
          ot_handtekening: string | null
          ot_ip: string | null
          ot_naam: string | null
          ot_timestamp: string | null
          ot_user_agent: string | null
          pdf_hash: string | null
          pdf_path: string | null
          profiel_id: string | null
          startdatum: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aangemaakt_door: string
          aangemaakt_op?: string
          contract_data?: NonNullable<Json>
          contract_nummer: string
          einddatum?: string | null
          herinnering_verstuurd?: boolean
          id?: string
          kandidaat_id?: string | null
          og_handtekening?: string | null
          og_ip?: string | null
          og_naam?: string | null
          og_profiel_id?: string | null
          og_timestamp?: string | null
          og_user_agent?: string | null
          ot_handtekening?: string | null
          ot_ip?: string | null
          ot_naam?: string | null
          ot_timestamp?: string | null
          ot_user_agent?: string | null
          pdf_hash?: string | null
          pdf_path?: string | null
          profiel_id?: string | null
          startdatum?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          aangemaakt_door?: string
          aangemaakt_op?: string
          contract_data?: NonNullable<Json>
          contract_nummer?: string
          einddatum?: string | null
          herinnering_verstuurd?: boolean
          id?: string
          kandidaat_id?: string | null
          og_handtekening?: string | null
          og_ip?: string | null
          og_naam?: string | null
          og_profiel_id?: string | null
          og_timestamp?: string | null
          og_user_agent?: string | null
          ot_handtekening?: string | null
          ot_ip?: string | null
          ot_naam?: string | null
          ot_timestamp?: string | null
          ot_user_agent?: string | null
          pdf_hash?: string | null
          pdf_path?: string | null
          profiel_id?: string | null
          startdatum?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracten_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_kandidaat_id_fkey"
            columns: ["kandidaat_id"]
            isOneToOne: false
            referencedRelation: "kandidaten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_og_profiel_id_fkey"
            columns: ["og_profiel_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_og_profiel_id_fkey"
            columns: ["og_profiel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_og_profiel_id_fkey"
            columns: ["og_profiel_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracten_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      dba_checks: {
        Row: {
          antwoorden: NonNullable<Json>
          created_at: string
          id: string
          medewerker_id: string
          vastgelegd_door: string | null
          vastgelegd_op: string
        }
        ComputedFields: never
        Insert: {
          antwoorden: NonNullable<Json>
          created_at?: string
          id?: string
          medewerker_id: string
          vastgelegd_door?: string | null
          vastgelegd_op?: string
        }
        Update: {
          antwoorden?: NonNullable<Json>
          created_at?: string
          id?: string
          medewerker_id?: string
          vastgelegd_door?: string | null
          vastgelegd_op?: string
        }
        Relationships: [
          {
            foreignKeyName: "dba_checks_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dba_checks_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dba_checks_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dba_checks_vastgelegd_door_fkey"
            columns: ["vastgelegd_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dba_checks_vastgelegd_door_fkey"
            columns: ["vastgelegd_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dba_checks_vastgelegd_door_fkey"
            columns: ["vastgelegd_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      detacheringen: {
        Row: {
          created_at: string
          id: string
          medewerker_id: string
          notitie: string | null
          opdrachtgever_id: string
          project_id: string | null
          rol: string
          tarief_override: number | null
          tot: string | null
          uren_per_week: number | null
          van: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          medewerker_id: string
          notitie?: string | null
          opdrachtgever_id: string
          project_id?: string | null
          rol: string
          tarief_override?: number | null
          tot?: string | null
          uren_per_week?: number | null
          van: string
        }
        Update: {
          created_at?: string
          id?: string
          medewerker_id?: string
          notitie?: string | null
          opdrachtgever_id?: string
          project_id?: string | null
          rol?: string
          tarief_override?: number | null
          tot?: string | null
          uren_per_week?: number | null
          van?: string
        }
        Relationships: [
          {
            foreignKeyName: "detacheringen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "detacheringen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "detacheringen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "detacheringen_opdrachtgever_id_fkey"
            columns: ["opdrachtgever_id"]
            isOneToOne: false
            referencedRelation: "opdrachtgevers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "detacheringen_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "detacheringen_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
        ]
      }
      forecast_regels: {
        Row: {
          aantal: number | null
          created_at: string
          eigen_kosten: number | null
          forecast_id: string
          geplande_uren: number | null
          id: string
          medewerker_id: string | null
          spec_code: string | null
          spec_omschrijving: string | null
          tarief: number | null
          type: string
          updated_at: string
          uurtarief_snap: number | null
          werkelijk_aantal: number | null
        }
        ComputedFields: never
        Insert: {
          aantal?: number | null
          created_at?: string
          eigen_kosten?: number | null
          forecast_id: string
          geplande_uren?: number | null
          id?: string
          medewerker_id?: string | null
          spec_code?: string | null
          spec_omschrijving?: string | null
          tarief?: number | null
          type: string
          updated_at?: string
          uurtarief_snap?: number | null
          werkelijk_aantal?: number | null
        }
        Update: {
          aantal?: number | null
          created_at?: string
          eigen_kosten?: number | null
          forecast_id?: string
          geplande_uren?: number | null
          id?: string
          medewerker_id?: string | null
          spec_code?: string | null
          spec_omschrijving?: string | null
          tarief?: number | null
          type?: string
          updated_at?: string
          uurtarief_snap?: number | null
          werkelijk_aantal?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "forecast_regels_forecast_id_fkey"
            columns: ["forecast_id"]
            isOneToOne: false
            referencedRelation: "project_forecast"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forecast_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forecast_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forecast_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      gesprekken: {
        Row: {
          created_at: string
          id: string
          laatste_bericht_op: string
          laatste_bericht_preview: string
          medewerker_id: string
          onderwerp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          laatste_bericht_op?: string
          laatste_bericht_preview?: string
          medewerker_id: string
          onderwerp?: string
        }
        Update: {
          created_at?: string
          id?: string
          laatste_bericht_op?: string
          laatste_bericht_preview?: string
          medewerker_id?: string
          onderwerp?: string
        }
        Relationships: [
          {
            foreignKeyName: "gesprekken_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gesprekken_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gesprekken_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      inkooporder_regels: {
        Row: {
          activiteit: string | null
          afstand_bron: string | null
          bedrag: number
          datum: string
          id: string
          inkooporder_id: string
          kilometers: number | null
          km_tarief: number | null
          medewerker_id: string | null
          medewerker_naam: string | null
          project_adres: string | null
          project_id: string | null
          project_naam: string | null
          regel_type: string
          retour_km: number | null
          startlocatie: string | null
          uren: number
          uren_boeking_id: string | null
          uurtarief: number
          vrije_km: number | null
        }
        ComputedFields: never
        Insert: {
          activiteit?: string | null
          afstand_bron?: string | null
          bedrag: number
          datum: string
          id?: string
          inkooporder_id: string
          kilometers?: number | null
          km_tarief?: number | null
          medewerker_id?: string | null
          medewerker_naam?: string | null
          project_adres?: string | null
          project_id?: string | null
          project_naam?: string | null
          regel_type?: string
          retour_km?: number | null
          startlocatie?: string | null
          uren: number
          uren_boeking_id?: string | null
          uurtarief: number
          vrije_km?: number | null
        }
        Update: {
          activiteit?: string | null
          afstand_bron?: string | null
          bedrag?: number
          datum?: string
          id?: string
          inkooporder_id?: string
          kilometers?: number | null
          km_tarief?: number | null
          medewerker_id?: string | null
          medewerker_naam?: string | null
          project_adres?: string | null
          project_id?: string | null
          project_naam?: string | null
          regel_type?: string
          retour_km?: number | null
          startlocatie?: string | null
          uren?: number
          uren_boeking_id?: string | null
          uurtarief?: number
          vrije_km?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inkooporder_regels_inkooporder_id_fkey"
            columns: ["inkooporder_id"]
            isOneToOne: false
            referencedRelation: "inkooporders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporder_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporder_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporder_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporder_regels_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporder_regels_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporder_regels_uren_boeking_id_fkey"
            columns: ["uren_boeking_id"]
            isOneToOne: false
            referencedRelation: "uren_boekingen"
            referencedColumns: ["id"]
          },
        ]
      }
      inkooporders: {
        Row: {
          aangemaakt_door: string | null
          aangemaakt_op: string
          betaald_op: string | null
          btw_bedrag: number | null
          factuur_datum: string | null
          factuur_nummer: string | null
          id: string
          leverancier_snapshot: Json | null
          medewerker_id: string
          notitie: string | null
          order_nummer: string
          order_type: string
          periode_tot: string
          periode_van: string
          status: string
          totaal_excl_btw: number | null
          totaal_incl_btw: number | null
          totaal_uren: number | null
          verzonden_op: string | null
          week_jaar: number | null
          week_nummer: number | null
        }
        ComputedFields: never
        Insert: {
          aangemaakt_door?: string | null
          aangemaakt_op?: string
          betaald_op?: string | null
          btw_bedrag?: number | null
          factuur_datum?: string | null
          factuur_nummer?: string | null
          id?: string
          leverancier_snapshot?: Json | null
          medewerker_id: string
          notitie?: string | null
          order_nummer: string
          order_type?: string
          periode_tot: string
          periode_van: string
          status?: string
          totaal_excl_btw?: number | null
          totaal_incl_btw?: number | null
          totaal_uren?: number | null
          verzonden_op?: string | null
          week_jaar?: number | null
          week_nummer?: number | null
        }
        Update: {
          aangemaakt_door?: string | null
          aangemaakt_op?: string
          betaald_op?: string | null
          btw_bedrag?: number | null
          factuur_datum?: string | null
          factuur_nummer?: string | null
          id?: string
          leverancier_snapshot?: Json | null
          medewerker_id?: string
          notitie?: string | null
          order_nummer?: string
          order_type?: string
          periode_tot?: string
          periode_van?: string
          status?: string
          totaal_excl_btw?: number | null
          totaal_incl_btw?: number | null
          totaal_uren?: number | null
          verzonden_op?: string | null
          week_jaar?: number | null
          week_nummer?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inkooporders_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporders_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporders_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporders_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporders_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inkooporders_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_regels: {
        Row: {
          aanpasbaar: boolean
          actief: boolean
          created_at: string
          hint: string | null
          id: string
          label: string
          max_aantal: number
          min_aantal: number
          sluit_uit_code: string | null
          sluit_uit_reden: string | null
          spec_code: string
          standaard_aantal: number
          trigger_type: string
          trigger_veld: string | null
          trigger_waarde: string | null
          updated_at: string
          vereist_code: string | null
          volgorde: number
          waarschuwing: string | null
        }
        ComputedFields: never
        Insert: {
          aanpasbaar?: boolean
          actief?: boolean
          created_at?: string
          hint?: string | null
          id?: string
          label: string
          max_aantal?: number
          min_aantal?: number
          sluit_uit_code?: string | null
          sluit_uit_reden?: string | null
          spec_code: string
          standaard_aantal?: number
          trigger_type: string
          trigger_veld?: string | null
          trigger_waarde?: string | null
          updated_at?: string
          vereist_code?: string | null
          volgorde?: number
          waarschuwing?: string | null
        }
        Update: {
          aanpasbaar?: boolean
          actief?: boolean
          created_at?: string
          hint?: string | null
          id?: string
          label?: string
          max_aantal?: number
          min_aantal?: number
          sluit_uit_code?: string | null
          sluit_uit_reden?: string | null
          spec_code?: string
          standaard_aantal?: number
          trigger_type?: string
          trigger_veld?: string | null
          trigger_waarde?: string | null
          updated_at?: string
          vereist_code?: string | null
          volgorde?: number
          waarschuwing?: string | null
        }
        Relationships: []
      }
      kandidaten: {
        Row: {
          aangemaakt_door: string
          aangemaakt_op: string
          achternaam: string
          afgesproken_tarief: number | null
          email: string
          id: string
          notities: string | null
          profiel_id: string | null
          status: string
          telefoon: string | null
          voornaam: string
        }
        ComputedFields: never
        Insert: {
          aangemaakt_door: string
          aangemaakt_op?: string
          achternaam: string
          afgesproken_tarief?: number | null
          email: string
          id?: string
          notities?: string | null
          profiel_id?: string | null
          status?: string
          telefoon?: string | null
          voornaam: string
        }
        Update: {
          aangemaakt_door?: string
          aangemaakt_op?: string
          achternaam?: string
          afgesproken_tarief?: number | null
          email?: string
          id?: string
          notities?: string | null
          profiel_id?: string | null
          status?: string
          telefoon?: string | null
          voornaam?: string
        }
        Relationships: [
          {
            foreignKeyName: "kandidaten_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kandidaten_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kandidaten_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kandidaten_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kandidaten_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kandidaten_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      kostentarieven: {
        Row: {
          created_at: string
          geldig_vanaf: string
          id: string
          medewerker_id: string
          uurtarief: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          geldig_vanaf: string
          id?: string
          medewerker_id: string
          uurtarief: number
        }
        Update: {
          created_at?: string
          geldig_vanaf?: string
          id?: string
          medewerker_id?: string
          uurtarief?: number
        }
        Relationships: [
          {
            foreignKeyName: "kostentarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kostentarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kostentarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      manager_handtekeningen: {
        Row: {
          aangemaakt_op: string
          handtekening: string
          id: string
          profiel_id: string
          updated_op: string | null
        }
        ComputedFields: never
        Insert: {
          aangemaakt_op?: string
          handtekening: string
          id?: string
          profiel_id: string
          updated_op?: string | null
        }
        Update: {
          aangemaakt_op?: string
          handtekening?: string
          id?: string
          profiel_id?: string
          updated_op?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "manager_handtekeningen_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: true
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manager_handtekeningen_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manager_handtekeningen_profiel_id_fkey"
            columns: ["profiel_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      mededeling_leesstatus: {
        Row: {
          gelezen_op: string | null
          id: string
          mededeling_id: string
          medewerker_id: string
        }
        ComputedFields: never
        Insert: {
          gelezen_op?: string | null
          id?: string
          mededeling_id: string
          medewerker_id: string
        }
        Update: {
          gelezen_op?: string | null
          id?: string
          mededeling_id?: string
          medewerker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mededeling_leesstatus_mededeling_id_fkey"
            columns: ["mededeling_id"]
            isOneToOne: false
            referencedRelation: "mededelingen"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mededeling_leesstatus_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mededeling_leesstatus_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mededeling_leesstatus_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      mededelingen: {
        Row: {
          created_at: string
          id: string
          inhoud: string
          ontvanger_id: string | null
          ontvanger_type: string
          titel: string
          urgentie: string
          verzonden_door: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inhoud?: string
          ontvanger_id?: string | null
          ontvanger_type?: string
          titel: string
          urgentie?: string
          verzonden_door: string
        }
        Update: {
          created_at?: string
          id?: string
          inhoud?: string
          ontvanger_id?: string | null
          ontvanger_type?: string
          titel?: string
          urgentie?: string
          verzonden_door?: string
        }
        Relationships: [
          {
            foreignKeyName: "mededelingen_ontvanger_id_fkey"
            columns: ["ontvanger_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mededelingen_ontvanger_id_fkey"
            columns: ["ontvanger_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mededelingen_ontvanger_id_fkey"
            columns: ["ontvanger_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      medewerker_app_status: {
        Row: {
          app_versie: string | null
          medewerker_id: string
          planning_sync_op: string | null
          updated_at: string
          versie_gemeld_op: string | null
        }
        ComputedFields: never
        Insert: {
          app_versie?: string | null
          medewerker_id: string
          planning_sync_op?: string | null
          updated_at?: string
          versie_gemeld_op?: string | null
        }
        Update: {
          app_versie?: string | null
          medewerker_id?: string
          planning_sync_op?: string | null
          updated_at?: string
          versie_gemeld_op?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "medewerker_app_status_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: true
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medewerker_app_status_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medewerker_app_status_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      medewerker_meldingen_log: {
        Row: {
          created_at: string
          sleutel: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          sleutel: string
        }
        Update: {
          created_at?: string
          sleutel?: string
        }
        Relationships: []
      }
      onderaannemer_koppeling_audit: {
        Row: {
          created_at: string
          id: string
          monteur_id: string
          nieuwe_onderaannemer_id: string | null
          oude_onderaannemer_id: string | null
          reden: string | null
          uitgevoerd_door: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          monteur_id: string
          nieuwe_onderaannemer_id?: string | null
          oude_onderaannemer_id?: string | null
          reden?: string | null
          uitgevoerd_door?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          monteur_id?: string
          nieuwe_onderaannemer_id?: string | null
          oude_onderaannemer_id?: string | null
          reden?: string | null
          uitgevoerd_door?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "onderaannemer_koppeling_audit_monteur_id_fkey"
            columns: ["monteur_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_monteur_id_fkey"
            columns: ["monteur_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_monteur_id_fkey"
            columns: ["monteur_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_nieuwe_onderaannemer_id_fkey"
            columns: ["nieuwe_onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_nieuwe_onderaannemer_id_fkey"
            columns: ["nieuwe_onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_nieuwe_onderaannemer_id_fkey"
            columns: ["nieuwe_onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_oude_onderaannemer_id_fkey"
            columns: ["oude_onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_oude_onderaannemer_id_fkey"
            columns: ["oude_onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_oude_onderaannemer_id_fkey"
            columns: ["oude_onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_uitgevoerd_door_fkey"
            columns: ["uitgevoerd_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_uitgevoerd_door_fkey"
            columns: ["uitgevoerd_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onderaannemer_koppeling_audit_uitgevoerd_door_fkey"
            columns: ["uitgevoerd_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      opdrachtgevers: {
        Row: {
          contactpersoon: string
          created_at: string
          email: string
          id: string
          naam: string
          telefoon: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contactpersoon?: string
          created_at?: string
          email?: string
          id?: string
          naam: string
          telefoon?: string
          updated_at?: string
        }
        Update: {
          contactpersoon?: string
          created_at?: string
          email?: string
          id?: string
          naam?: string
          telefoon?: string
          updated_at?: string
        }
        Relationships: []
      }
      overuren_meldingen: {
        Row: {
          behandeld_door: string | null
          behandeld_op: string | null
          created_at: string
          datum: string
          geboekte_uren: number
          id: string
          ingeplande_uren: number | null
          limiet_uren: number
          medewerker_id: string
          status: string
          toelichting: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          behandeld_door?: string | null
          behandeld_op?: string | null
          created_at?: string
          datum: string
          geboekte_uren: number
          id?: string
          ingeplande_uren?: number | null
          limiet_uren: number
          medewerker_id: string
          status?: string
          toelichting?: string | null
          type: string
        }
        Update: {
          behandeld_door?: string | null
          behandeld_op?: string | null
          created_at?: string
          datum?: string
          geboekte_uren?: number
          id?: string
          ingeplande_uren?: number | null
          limiet_uren?: number
          medewerker_id?: string
          status?: string
          toelichting?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "overuren_meldingen_behandeld_door_fkey"
            columns: ["behandeld_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overuren_meldingen_behandeld_door_fkey"
            columns: ["behandeld_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overuren_meldingen_behandeld_door_fkey"
            columns: ["behandeld_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overuren_meldingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overuren_meldingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overuren_meldingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      planner_match_audit: {
        Row: {
          created_at: string
          fout_reden: string | null
          id: string
          kind: string
          manager_user_id: string
          planner_id: string
          status: string
          uitkomst: string
          urenapp_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fout_reden?: string | null
          id?: string
          kind: string
          manager_user_id: string
          planner_id: string
          status: string
          uitkomst: string
          urenapp_id: string
        }
        Update: {
          created_at?: string
          fout_reden?: string | null
          id?: string
          kind?: string
          manager_user_id?: string
          planner_id?: string
          status?: string
          uitkomst?: string
          urenapp_id?: string
        }
        Relationships: []
      }
      planner_planning_sync_audit: {
        Row: {
          created_at: string
          datum: string
          external_id: string
          fout_reden: string | null
          id: string
          manager_user_id: string
          planning_id: string | null
          uitkomst: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          datum: string
          external_id: string
          fout_reden?: string | null
          id?: string
          manager_user_id: string
          planning_id?: string | null
          uitkomst: string
        }
        Update: {
          created_at?: string
          datum?: string
          external_id?: string
          fout_reden?: string | null
          id?: string
          manager_user_id?: string
          planning_id?: string | null
          uitkomst?: string
        }
        Relationships: []
      }
      planning: {
        Row: {
          activiteit: string | null
          activiteit_kleur: string | null
          collega_ids: string[] | null
          contact_telefoon: string | null
          contactpersoon: string | null
          created_at: string
          created_by: string
          datum: string
          eindtijd: string
          external_deleted_at: string | null
          external_id: string | null
          external_source: string | null
          external_updated_at: string | null
          id: string
          medewerker_id: string
          notitie: string
          planning_group_id: string | null
          project_id: string
          starttijd: string
          sync_locked: boolean
          updated_at: string
          week_opmerking: string | null
          werklocatie: string | null
        }
        ComputedFields: never
        Insert: {
          activiteit?: string | null
          activiteit_kleur?: string | null
          collega_ids?: string[] | null
          contact_telefoon?: string | null
          contactpersoon?: string | null
          created_at?: string
          created_by: string
          datum: string
          eindtijd?: string
          external_deleted_at?: string | null
          external_id?: string | null
          external_source?: string | null
          external_updated_at?: string | null
          id?: string
          medewerker_id: string
          notitie?: string
          planning_group_id?: string | null
          project_id: string
          starttijd?: string
          sync_locked?: boolean
          updated_at?: string
          week_opmerking?: string | null
          werklocatie?: string | null
        }
        Update: {
          activiteit?: string | null
          activiteit_kleur?: string | null
          collega_ids?: string[] | null
          contact_telefoon?: string | null
          contactpersoon?: string | null
          created_at?: string
          created_by?: string
          datum?: string
          eindtijd?: string
          external_deleted_at?: string | null
          external_id?: string | null
          external_source?: string | null
          external_updated_at?: string | null
          id?: string
          medewerker_id?: string
          notitie?: string
          planning_group_id?: string | null
          project_id?: string
          starttijd?: string
          sync_locked?: boolean
          updated_at?: string
          week_opmerking?: string | null
          werklocatie?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "planning_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_concept: {
        Row: {
          actie: Database["public"]["Enums"]["planning_concept_actie"]
          activiteit: string | null
          activiteit_kleur: string | null
          collega_ids: string[] | null
          contact_telefoon: string | null
          contactpersoon: string | null
          created_at: string
          created_by: string | null
          datum: string
          eindtijd: string | null
          id: string
          medewerker_id: string
          notitie: string | null
          planning_group_id: string | null
          planning_id: string | null
          project_id: string | null
          starttijd: string | null
          updated_at: string
          werklocatie: string | null
        }
        ComputedFields: never
        Insert: {
          actie: Database["public"]["Enums"]["planning_concept_actie"]
          activiteit?: string | null
          activiteit_kleur?: string | null
          collega_ids?: string[] | null
          contact_telefoon?: string | null
          contactpersoon?: string | null
          created_at?: string
          created_by?: string | null
          datum: string
          eindtijd?: string | null
          id?: string
          medewerker_id: string
          notitie?: string | null
          planning_group_id?: string | null
          planning_id?: string | null
          project_id?: string | null
          starttijd?: string | null
          updated_at?: string
          werklocatie?: string | null
        }
        Update: {
          actie?: Database["public"]["Enums"]["planning_concept_actie"]
          activiteit?: string | null
          activiteit_kleur?: string | null
          collega_ids?: string[] | null
          contact_telefoon?: string | null
          contactpersoon?: string | null
          created_at?: string
          created_by?: string | null
          datum?: string
          eindtijd?: string | null
          id?: string
          medewerker_id?: string
          notitie?: string | null
          planning_group_id?: string | null
          planning_id?: string | null
          project_id?: string | null
          starttijd?: string | null
          updated_at?: string
          werklocatie?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "planning_concept_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_concept_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_concept_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_concept_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_concept_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_concept_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_concept_planning_id_fkey"
            columns: ["planning_id"]
            isOneToOne: false
            referencedRelation: "planning"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_concept_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_concept_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_gelezen: {
        Row: {
          gelezen_op: string | null
          laatst_gepubliceerd_op: string | null
          medewerker_id: string
        }
        ComputedFields: never
        Insert: {
          gelezen_op?: string | null
          laatst_gepubliceerd_op?: string | null
          medewerker_id: string
        }
        Update: {
          gelezen_op?: string | null
          laatst_gepubliceerd_op?: string | null
          medewerker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "planning_gelezen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: true
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_gelezen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_gelezen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_gezien: {
        Row: {
          datum: string
          gezien_op: string
          medewerker_id: string
          revisie: number
        }
        ComputedFields: never
        Insert: {
          datum: string
          gezien_op?: string
          medewerker_id: string
          revisie: number
        }
        Update: {
          datum?: string
          gezien_op?: string
          medewerker_id?: string
          revisie?: number
        }
        Relationships: [
          {
            foreignKeyName: "planning_gezien_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_gezien_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_gezien_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_revisies: {
        Row: {
          datum: string
          gewijzigd_op: string
          medewerker_id: string
          revisie: number
          soort: string
          txid: number
        }
        ComputedFields: never
        Insert: {
          datum: string
          gewijzigd_op?: string
          medewerker_id: string
          revisie: number
          soort: string
          txid: number
        }
        Update: {
          datum?: string
          gewijzigd_op?: string
          medewerker_id?: string
          revisie?: number
          soort?: string
          txid?: number
        }
        Relationships: [
          {
            foreignKeyName: "planning_revisies_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_revisies_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_revisies_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_templates: {
        Row: {
          activiteiten: string[]
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          naam: string
          omschrijving: string | null
          updated_at: string
          volgorde: number
        }
        ComputedFields: never
        Insert: {
          activiteiten: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          naam: string
          omschrijving?: string | null
          updated_at?: string
          volgorde?: number
        }
        Update: {
          activiteiten?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          naam?: string
          omschrijving?: string | null
          updated_at?: string
          volgorde?: number
        }
        Relationships: [
          {
            foreignKeyName: "planning_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: string
          activated_at: string | null
          adres: string
          avatar_url: string | null
          avb_polis_tot: string | null
          bedrijfsgegevens_updated_at: string | null
          bedrijfsgegevens_updated_by: string | null
          bedrijfsnaam: string | null
          betalingstermijn: number
          btw_nummer: string | null
          contactpersoon: string | null
          contract_einddatum: string | null
          created_at: string
          email: string | null
          factuuradres: string | null
          fictief_uurtarief: number | null
          full_name: string
          g_rekening: string | null
          geboortedatum: string | null
          geverifieerd_door: string | null
          geverifieerd_op: string | null
          iban: string | null
          id: string
          invited_at: string | null
          is_eigenaar: boolean
          is_onderaannemer: boolean
          kvk_nummer: string | null
          kvk_uittreksel_op: string | null
          noodcontact_naam: string | null
          noodcontact_tel: string | null
          onboarding_voltooid: boolean
          onboarding_voltooid_op: string | null
          onderaannemer_id: string | null
          onderaannemer_km_tarief: number
          onderaannemer_reiskosten_per_ploeg: boolean
          onderaannemer_startlocatie: string | null
          onderaannemer_vrije_km_per_dag: number
          planbaar: boolean
          planbaar_reden: string | null
          planbaar_tot: string | null
          planner_monteur_id: string | null
          planning_partner_ids: string[]
          ploeg: string | null
          rijbewijs: boolean
          telefoon: string
          uit_dienst_op: string | null
          uit_dienst_reden: string | null
          updated_at: string
          user_id: string
          uurtarief: number | null
          vaste_vrije_dagen: number[]
          verklaring_betalingsgedrag_op: string | null
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          activated_at?: string | null
          adres?: string
          avatar_url?: string | null
          avb_polis_tot?: string | null
          bedrijfsgegevens_updated_at?: string | null
          bedrijfsgegevens_updated_by?: string | null
          bedrijfsnaam?: string | null
          betalingstermijn?: number
          btw_nummer?: string | null
          contactpersoon?: string | null
          contract_einddatum?: string | null
          created_at?: string
          email?: string | null
          factuuradres?: string | null
          fictief_uurtarief?: number | null
          full_name: string
          g_rekening?: string | null
          geboortedatum?: string | null
          geverifieerd_door?: string | null
          geverifieerd_op?: string | null
          iban?: string | null
          id?: string
          invited_at?: string | null
          is_eigenaar?: boolean
          is_onderaannemer?: boolean
          kvk_nummer?: string | null
          kvk_uittreksel_op?: string | null
          noodcontact_naam?: string | null
          noodcontact_tel?: string | null
          onboarding_voltooid?: boolean
          onboarding_voltooid_op?: string | null
          onderaannemer_id?: string | null
          onderaannemer_km_tarief?: number
          onderaannemer_reiskosten_per_ploeg?: boolean
          onderaannemer_startlocatie?: string | null
          onderaannemer_vrije_km_per_dag?: number
          planbaar?: boolean
          planbaar_reden?: string | null
          planbaar_tot?: string | null
          planner_monteur_id?: string | null
          planning_partner_ids?: string[]
          ploeg?: string | null
          rijbewijs?: boolean
          telefoon?: string
          uit_dienst_op?: string | null
          uit_dienst_reden?: string | null
          updated_at?: string
          user_id: string
          uurtarief?: number | null
          vaste_vrije_dagen?: number[]
          verklaring_betalingsgedrag_op?: string | null
        }
        Update: {
          account_status?: string
          activated_at?: string | null
          adres?: string
          avatar_url?: string | null
          avb_polis_tot?: string | null
          bedrijfsgegevens_updated_at?: string | null
          bedrijfsgegevens_updated_by?: string | null
          bedrijfsnaam?: string | null
          betalingstermijn?: number
          btw_nummer?: string | null
          contactpersoon?: string | null
          contract_einddatum?: string | null
          created_at?: string
          email?: string | null
          factuuradres?: string | null
          fictief_uurtarief?: number | null
          full_name?: string
          g_rekening?: string | null
          geboortedatum?: string | null
          geverifieerd_door?: string | null
          geverifieerd_op?: string | null
          iban?: string | null
          id?: string
          invited_at?: string | null
          is_eigenaar?: boolean
          is_onderaannemer?: boolean
          kvk_nummer?: string | null
          kvk_uittreksel_op?: string | null
          noodcontact_naam?: string | null
          noodcontact_tel?: string | null
          onboarding_voltooid?: boolean
          onboarding_voltooid_op?: string | null
          onderaannemer_id?: string | null
          onderaannemer_km_tarief?: number
          onderaannemer_reiskosten_per_ploeg?: boolean
          onderaannemer_startlocatie?: string | null
          onderaannemer_vrije_km_per_dag?: number
          planbaar?: boolean
          planbaar_reden?: string | null
          planbaar_tot?: string | null
          planner_monteur_id?: string | null
          planning_partner_ids?: string[]
          ploeg?: string | null
          rijbewijs?: boolean
          telefoon?: string
          uit_dienst_op?: string | null
          uit_dienst_reden?: string | null
          updated_at?: string
          user_id?: string
          uurtarief?: number | null
          vaste_vrije_dagen?: number[]
          verklaring_betalingsgedrag_op?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_bedrijfsgegevens_updated_by_fkey"
            columns: ["bedrijfsgegevens_updated_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_bedrijfsgegevens_updated_by_fkey"
            columns: ["bedrijfsgegevens_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_bedrijfsgegevens_updated_by_fkey"
            columns: ["bedrijfsgegevens_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_geverifieerd_door_fkey"
            columns: ["geverifieerd_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_geverifieerd_door_fkey"
            columns: ["geverifieerd_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_geverifieerd_door_fkey"
            columns: ["geverifieerd_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_onderaannemer_id_fkey"
            columns: ["onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_onderaannemer_id_fkey"
            columns: ["onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_onderaannemer_id_fkey"
            columns: ["onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      project_forecast: {
        Row: {
          created_at: string
          id: string
          methode: string
          project_id: string
          updated_at: string
          verwachte_omzet: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          methode: string
          project_id: string
          updated_at?: string
          verwachte_omzet?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          methode?: string
          project_id?: string
          updated_at?: string
          verwachte_omzet?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_forecast_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_forecast_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
        ]
      }
      project_planning_matrix: {
        Row: {
          id: string
          project_id: string
          state_json: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          project_id: string
          state_json?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          project_id?: string
          state_json?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_planning_matrix_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_planning_matrix_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_planning_matrix_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_planning_matrix_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_planning_matrix_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      project_planning_status: {
        Row: {
          definitief_door: string | null
          definitief_op: string | null
          id: string
          is_definitief: boolean
          project_id: string
        }
        ComputedFields: never
        Insert: {
          definitief_door?: string | null
          definitief_op?: string | null
          id?: string
          is_definitief?: boolean
          project_id: string
        }
        Update: {
          definitief_door?: string | null
          definitief_op?: string | null
          id?: string
          is_definitief?: boolean
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_planning_status_definitief_door_fkey"
            columns: ["definitief_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_planning_status_definitief_door_fkey"
            columns: ["definitief_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_planning_status_definitief_door_fkey"
            columns: ["definitief_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_planning_status_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_planning_status_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          active: boolean
          adres: string | null
          benodigd_per_dag: number | null
          case_type: string | null
          contactpersoon_email: string | null
          contactpersoon_naam: string | null
          contactpersoon_tel: string | null
          created_at: string
          id: string
          intake_gedaan: boolean
          naam: string
          nummer: string
          opdrachtgever_id: string | null
          planner_project_id: string | null
          planner_sync_enabled: boolean
          planner_sync_exclusion_reason: string | null
          postcode: string | null
          projectjaar: number | null
          rmu_configuratie_id: string | null
          rmu_merk: string | null
          soort: string
          stad: string | null
          stationsnaam: string | null
          status: string
          status_gewijzigd_door: string | null
          status_gewijzigd_op: string | null
          straat: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          adres?: string | null
          benodigd_per_dag?: number | null
          case_type?: string | null
          contactpersoon_email?: string | null
          contactpersoon_naam?: string | null
          contactpersoon_tel?: string | null
          created_at?: string
          id?: string
          intake_gedaan?: boolean
          naam: string
          nummer: string
          opdrachtgever_id?: string | null
          planner_project_id?: string | null
          planner_sync_enabled?: boolean
          planner_sync_exclusion_reason?: string | null
          postcode?: string | null
          projectjaar?: number | null
          rmu_configuratie_id?: string | null
          rmu_merk?: string | null
          soort?: string
          stad?: string | null
          stationsnaam?: string | null
          status?: string
          status_gewijzigd_door?: string | null
          status_gewijzigd_op?: string | null
          straat?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          adres?: string | null
          benodigd_per_dag?: number | null
          case_type?: string | null
          contactpersoon_email?: string | null
          contactpersoon_naam?: string | null
          contactpersoon_tel?: string | null
          created_at?: string
          id?: string
          intake_gedaan?: boolean
          naam?: string
          nummer?: string
          opdrachtgever_id?: string | null
          planner_project_id?: string | null
          planner_sync_enabled?: boolean
          planner_sync_exclusion_reason?: string | null
          postcode?: string | null
          projectjaar?: number | null
          rmu_configuratie_id?: string | null
          rmu_merk?: string | null
          soort?: string
          stad?: string | null
          stationsnaam?: string | null
          status?: string
          status_gewijzigd_door?: string | null
          status_gewijzigd_op?: string | null
          straat?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_opdrachtgever_id_fkey"
            columns: ["opdrachtgever_id"]
            isOneToOne: false
            referencedRelation: "opdrachtgevers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_rmu_configuratie_id_fkey"
            columns: ["rmu_configuratie_id"]
            isOneToOne: false
            referencedRelation: "rmu_configuraties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_status_gewijzigd_door_fkey"
            columns: ["status_gewijzigd_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_status_gewijzigd_door_fkey"
            columns: ["status_gewijzigd_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_status_gewijzigd_door_fkey"
            columns: ["status_gewijzigd_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_log: {
        Row: {
          created_at: string
          endpoint: string
          id: string
          key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint: string
          id?: string
          key: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: string
          key?: string
        }
        Relationships: []
      }
      rmu_configuraties: {
        Row: {
          actief: boolean
          code: string
          created_at: string
          id: string
          label: string
          merk: string
          velden: number
          volgorde: number
        }
        ComputedFields: never
        Insert: {
          actief?: boolean
          code: string
          created_at?: string
          id?: string
          label: string
          merk: string
          velden?: number
          volgorde?: number
        }
        Update: {
          actief?: boolean
          code?: string
          created_at?: string
          id?: string
          label?: string
          merk?: string
          velden?: number
          volgorde?: number
        }
        Relationships: []
      }
      spec_code_tarieven: {
        Row: {
          actief: boolean
          code: string
          eenheid: string
          eigen_kosten: number
          groep: string | null
          id: string
          omschrijving: string
          tarief: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          actief?: boolean
          code: string
          eenheid: string
          eigen_kosten?: number
          groep?: string | null
          id?: string
          omschrijving: string
          tarief: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          actief?: boolean
          code?: string
          eenheid?: string
          eigen_kosten?: number
          groep?: string | null
          id?: string
          omschrijving?: string
          tarief?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spec_code_tarieven_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spec_code_tarieven_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spec_code_tarieven_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_bestek_bedragen: {
        Row: {
          bevroren_door: string | null
          bevroren_op: string
          inkoop_tarief: number
          regel_id: string
          verkoop_tarief: number
        }
        ComputedFields: never
        Insert: {
          bevroren_door?: string | null
          bevroren_op?: string
          inkoop_tarief: number
          regel_id: string
          verkoop_tarief: number
        }
        Update: {
          bevroren_door?: string | null
          bevroren_op?: string
          inkoop_tarief?: number
          regel_id?: string
          verkoop_tarief?: number
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_bestek_bedragen_bevroren_door_fkey"
            columns: ["bevroren_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_bedragen_bevroren_door_fkey"
            columns: ["bevroren_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_bedragen_bevroren_door_fkey"
            columns: ["bevroren_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_bedragen_regel_id_fkey"
            columns: ["regel_id"]
            isOneToOne: true
            referencedRelation: "stukwerk_bestek_regels"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_bestek_regels: {
        Row: {
          afwijking: string | null
          beoordeeld_door: string | null
          beoordeeld_op: string | null
          bron: string
          code: string
          correctie_toelichting: string | null
          created_at: string
          datum: string
          foto_pad: string | null
          gepland: number | null
          goedgekeurd_aantal: number | null
          id: string
          ingevuld_op: string | null
          locatie: string | null
          medewerker_id: string
          meerwerk_door: string | null
          meerwerk_gemeld: boolean | null
          meerwerk_gemeld_bij: string | null
          meerwerk_op: string | null
          meerwerk_status: string
          opdrachtgever_id: string
          planning_id: string | null
          project_id: string
          reden_minder: string | null
          specificatie: string
          status: string
          uitgevoerd: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          afwijking?: string | null
          beoordeeld_door?: string | null
          beoordeeld_op?: string | null
          bron: string
          code: string
          correctie_toelichting?: string | null
          created_at?: string
          datum: string
          foto_pad?: string | null
          gepland?: number | null
          goedgekeurd_aantal?: number | null
          id?: string
          ingevuld_op?: string | null
          locatie?: string | null
          medewerker_id: string
          meerwerk_door?: string | null
          meerwerk_gemeld?: boolean | null
          meerwerk_gemeld_bij?: string | null
          meerwerk_op?: string | null
          meerwerk_status?: string
          opdrachtgever_id: string
          planning_id?: string | null
          project_id: string
          reden_minder?: string | null
          specificatie?: string
          status?: string
          uitgevoerd?: number | null
          updated_at?: string
        }
        Update: {
          afwijking?: string | null
          beoordeeld_door?: string | null
          beoordeeld_op?: string | null
          bron?: string
          code?: string
          correctie_toelichting?: string | null
          created_at?: string
          datum?: string
          foto_pad?: string | null
          gepland?: number | null
          goedgekeurd_aantal?: number | null
          id?: string
          ingevuld_op?: string | null
          locatie?: string | null
          medewerker_id?: string
          meerwerk_door?: string | null
          meerwerk_gemeld?: boolean | null
          meerwerk_gemeld_bij?: string | null
          meerwerk_op?: string | null
          meerwerk_status?: string
          opdrachtgever_id?: string
          planning_id?: string | null
          project_id?: string
          reden_minder?: string | null
          specificatie?: string
          status?: string
          uitgevoerd?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_bestek_regels_beoordeeld_door_fkey"
            columns: ["beoordeeld_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_beoordeeld_door_fkey"
            columns: ["beoordeeld_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_beoordeeld_door_fkey"
            columns: ["beoordeeld_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_code_fk"
            columns: ["opdrachtgever_id", "code"]
            isOneToOne: false
            referencedRelation: "stukwerk_bestekcodes"
            referencedColumns: ["opdrachtgever_id", "code"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_meerwerk_door_fkey"
            columns: ["meerwerk_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_meerwerk_door_fkey"
            columns: ["meerwerk_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_meerwerk_door_fkey"
            columns: ["meerwerk_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_planning_id_fkey"
            columns: ["planning_id"]
            isOneToOne: false
            referencedRelation: "planning"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_regels_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_bestek_tarieven: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          geldig_vanaf: string
          id: string
          medewerker_id: string | null
          opdrachtgever_id: string
          tarief: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          geldig_vanaf: string
          id?: string
          medewerker_id?: string | null
          opdrachtgever_id: string
          tarief: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          geldig_vanaf?: string
          id?: string
          medewerker_id?: string | null
          opdrachtgever_id?: string
          tarief?: number
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_bestek_tarieven_code_fk"
            columns: ["opdrachtgever_id", "code"]
            isOneToOne: false
            referencedRelation: "stukwerk_bestekcodes"
            referencedColumns: ["opdrachtgever_id", "code"]
          },
          {
            foreignKeyName: "stukwerk_bestek_tarieven_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_tarieven_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_tarieven_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_tarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_tarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_bestek_tarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_bestekcodes: {
        Row: {
          actief: boolean
          code: string
          created_at: string
          eenheid: string
          omschrijving: string
          opdrachtgever_id: string
          prijslijst: string
          uitleg: string | null
          volgorde: number
        }
        ComputedFields: never
        Insert: {
          actief?: boolean
          code: string
          created_at?: string
          eenheid: string
          omschrijving: string
          opdrachtgever_id: string
          prijslijst: string
          uitleg?: string | null
          volgorde?: number
        }
        Update: {
          actief?: boolean
          code?: string
          created_at?: string
          eenheid?: string
          omschrijving?: string
          opdrachtgever_id?: string
          prijslijst?: string
          uitleg?: string | null
          volgorde?: number
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_bestekcodes_opdrachtgever_id_fkey"
            columns: ["opdrachtgever_id"]
            isOneToOne: false
            referencedRelation: "opdrachtgevers"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_contracten: {
        Row: {
          bestand_naam: string | null
          bestand_pad: string | null
          getekend_op: string | null
          geupload_door: string | null
          geupload_op: string | null
          id: string
          medewerker_id: string
          opdrachtgever_id: string
          prijzen_tonen: boolean
          prijzen_tonen_door: string | null
          prijzen_tonen_op: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bestand_naam?: string | null
          bestand_pad?: string | null
          getekend_op?: string | null
          geupload_door?: string | null
          geupload_op?: string | null
          id?: string
          medewerker_id: string
          opdrachtgever_id: string
          prijzen_tonen?: boolean
          prijzen_tonen_door?: string | null
          prijzen_tonen_op?: string | null
          updated_at?: string
        }
        Update: {
          bestand_naam?: string | null
          bestand_pad?: string | null
          getekend_op?: string | null
          geupload_door?: string | null
          geupload_op?: string | null
          id?: string
          medewerker_id?: string
          opdrachtgever_id?: string
          prijzen_tonen?: boolean
          prijzen_tonen_door?: string | null
          prijzen_tonen_op?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_contracten_geupload_door_fkey"
            columns: ["geupload_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_geupload_door_fkey"
            columns: ["geupload_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_geupload_door_fkey"
            columns: ["geupload_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_opdrachtgever_id_fkey"
            columns: ["opdrachtgever_id"]
            isOneToOne: false
            referencedRelation: "opdrachtgevers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_prijzen_tonen_door_fkey"
            columns: ["prijzen_tonen_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_prijzen_tonen_door_fkey"
            columns: ["prijzen_tonen_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_contracten_prijzen_tonen_door_fkey"
            columns: ["prijzen_tonen_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_gepland_correcties: {
        Row: {
          aantal: number
          ingevuld_door: string | null
          ingevuld_op: string
          planning_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          aantal: number
          ingevuld_door?: string | null
          ingevuld_op?: string
          planning_id: string
          type: string
        }
        Update: {
          aantal?: number
          ingevuld_door?: string | null
          ingevuld_op?: string
          planning_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_gepland_correcties_ingevuld_door_fkey"
            columns: ["ingevuld_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_gepland_correcties_ingevuld_door_fkey"
            columns: ["ingevuld_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_gepland_correcties_ingevuld_door_fkey"
            columns: ["ingevuld_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_gepland_correcties_planning_id_fkey"
            columns: ["planning_id"]
            isOneToOne: false
            referencedRelation: "planning"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_medewerkers: {
        Row: {
          actief: boolean
          created_at: string
          medewerker_id: string
          opdrachtgever_id: string
        }
        ComputedFields: never
        Insert: {
          actief?: boolean
          created_at?: string
          medewerker_id: string
          opdrachtgever_id: string
        }
        Update: {
          actief?: boolean
          created_at?: string
          medewerker_id?: string
          opdrachtgever_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_medewerkers_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_medewerkers_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_medewerkers_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_medewerkers_opdrachtgever_id_fkey"
            columns: ["opdrachtgever_id"]
            isOneToOne: false
            referencedRelation: "opdrachtgevers"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_melding_regels: {
        Row: {
          akkoord: boolean
          akkoord_aantal: number | null
          akkoord_door: string | null
          akkoord_op: string | null
          gepland: number
          gepland_bij_doorgeven: number
          id: string
          meerwerk_door: string | null
          meerwerk_op: string | null
          meerwerk_status: string
          melding_id: string
          type: string
          uitgevoerd: number
        }
        ComputedFields: never
        Insert: {
          akkoord?: boolean
          akkoord_aantal?: number | null
          akkoord_door?: string | null
          akkoord_op?: string | null
          gepland: number
          gepland_bij_doorgeven: number
          id?: string
          meerwerk_door?: string | null
          meerwerk_op?: string | null
          meerwerk_status?: string
          melding_id: string
          type: string
          uitgevoerd: number
        }
        Update: {
          akkoord?: boolean
          akkoord_aantal?: number | null
          akkoord_door?: string | null
          akkoord_op?: string | null
          gepland?: number
          gepland_bij_doorgeven?: number
          id?: string
          meerwerk_door?: string | null
          meerwerk_op?: string | null
          meerwerk_status?: string
          melding_id?: string
          type?: string
          uitgevoerd?: number
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_melding_regels_akkoord_door_fkey"
            columns: ["akkoord_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_melding_regels_akkoord_door_fkey"
            columns: ["akkoord_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_melding_regels_akkoord_door_fkey"
            columns: ["akkoord_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_melding_regels_meerwerk_door_fkey"
            columns: ["meerwerk_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_melding_regels_meerwerk_door_fkey"
            columns: ["meerwerk_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_melding_regels_meerwerk_door_fkey"
            columns: ["meerwerk_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_melding_regels_melding_id_fkey"
            columns: ["melding_id"]
            isOneToOne: false
            referencedRelation: "stukwerk_meldingen"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_meldingen: {
        Row: {
          activiteit: string | null
          datum: string
          doorgegeven_op: string
          extra_gemeld: boolean | null
          gemeld_bij: string | null
          gemeld_op: string | null
          id: string
          medewerker_id: string
          notitie_bij_doorgeven: string
          planning_id: string | null
          project_id: string
          reden_minder: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activiteit?: string | null
          datum: string
          doorgegeven_op?: string
          extra_gemeld?: boolean | null
          gemeld_bij?: string | null
          gemeld_op?: string | null
          id?: string
          medewerker_id: string
          notitie_bij_doorgeven?: string
          planning_id?: string | null
          project_id: string
          reden_minder?: string | null
          updated_at?: string
        }
        Update: {
          activiteit?: string | null
          datum?: string
          doorgegeven_op?: string
          extra_gemeld?: boolean | null
          gemeld_bij?: string | null
          gemeld_op?: string | null
          id?: string
          medewerker_id?: string
          notitie_bij_doorgeven?: string
          planning_id?: string | null
          project_id?: string
          reden_minder?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_meldingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_meldingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_meldingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_meldingen_planning_id_fkey"
            columns: ["planning_id"]
            isOneToOne: true
            referencedRelation: "planning"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_meldingen_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_meldingen_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_order_regels: {
        Row: {
          aantal: number
          bedrag: number
          code: string
          datum: string
          eenheid: string
          id: string
          locatie: string | null
          omschrijving: string
          order_id: string
          project_naam: string | null
          project_nummer: string | null
          regel_id: string
          specificatie: string
          tarief: number
        }
        ComputedFields: never
        Insert: {
          aantal: number
          bedrag: number
          code: string
          datum: string
          eenheid: string
          id?: string
          locatie?: string | null
          omschrijving: string
          order_id: string
          project_naam?: string | null
          project_nummer?: string | null
          regel_id: string
          specificatie?: string
          tarief: number
        }
        Update: {
          aantal?: number
          bedrag?: number
          code?: string
          datum?: string
          eenheid?: string
          id?: string
          locatie?: string | null
          omschrijving?: string
          order_id?: string
          project_naam?: string | null
          project_nummer?: string | null
          regel_id?: string
          specificatie?: string
          tarief?: number
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_order_regels_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "stukwerk_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_order_regels_regel_id_fkey"
            columns: ["regel_id"]
            isOneToOne: false
            referencedRelation: "stukwerk_bestek_regels"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_orders: {
        Row: {
          aangemaakt_door: string | null
          aangemaakt_op: string
          afwijs_reden: string | null
          besluit_op: string | null
          factuur_referentie: string | null
          gefactureerd_op: string | null
          id: string
          inkooporder_ontvangen_op: string | null
          inkoopordernummer_opdrachtgever: string | null
          medewerker_id: string
          nummer: string
          opdrachtgever_id: string
          soort: string
          status: string
          verzonden_op: string | null
          vrijgegeven_op: string | null
          week_start: string
          weekstaat_id: string
        }
        ComputedFields: never
        Insert: {
          aangemaakt_door?: string | null
          aangemaakt_op?: string
          afwijs_reden?: string | null
          besluit_op?: string | null
          factuur_referentie?: string | null
          gefactureerd_op?: string | null
          id?: string
          inkooporder_ontvangen_op?: string | null
          inkoopordernummer_opdrachtgever?: string | null
          medewerker_id: string
          nummer: string
          opdrachtgever_id: string
          soort: string
          status?: string
          verzonden_op?: string | null
          vrijgegeven_op?: string | null
          week_start: string
          weekstaat_id: string
        }
        Update: {
          aangemaakt_door?: string | null
          aangemaakt_op?: string
          afwijs_reden?: string | null
          besluit_op?: string | null
          factuur_referentie?: string | null
          gefactureerd_op?: string | null
          id?: string
          inkooporder_ontvangen_op?: string | null
          inkoopordernummer_opdrachtgever?: string | null
          medewerker_id?: string
          nummer?: string
          opdrachtgever_id?: string
          soort?: string
          status?: string
          verzonden_op?: string | null
          vrijgegeven_op?: string | null
          week_start?: string
          weekstaat_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_orders_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_orders_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_orders_aangemaakt_door_fkey"
            columns: ["aangemaakt_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_orders_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_orders_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_orders_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_orders_opdrachtgever_id_fkey"
            columns: ["opdrachtgever_id"]
            isOneToOne: false
            referencedRelation: "opdrachtgevers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_orders_weekstaat_id_fkey"
            columns: ["weekstaat_id"]
            isOneToOne: false
            referencedRelation: "stukwerk_weekstaten"
            referencedColumns: ["id"]
          },
        ]
      }
      stukwerk_weekstaten: {
        Row: {
          beoordeeld_door: string | null
          beoordeeld_op: string | null
          id: string
          ingediend_op: string
          medewerker_id: string
          opdrachtgever_id: string
          status: string
          toelichting: string | null
          week_start: string
        }
        ComputedFields: never
        Insert: {
          beoordeeld_door?: string | null
          beoordeeld_op?: string | null
          id?: string
          ingediend_op?: string
          medewerker_id: string
          opdrachtgever_id: string
          status?: string
          toelichting?: string | null
          week_start: string
        }
        Update: {
          beoordeeld_door?: string | null
          beoordeeld_op?: string | null
          id?: string
          ingediend_op?: string
          medewerker_id?: string
          opdrachtgever_id?: string
          status?: string
          toelichting?: string | null
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "stukwerk_weekstaten_beoordeeld_door_fkey"
            columns: ["beoordeeld_door"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_weekstaten_beoordeeld_door_fkey"
            columns: ["beoordeeld_door"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_weekstaten_beoordeeld_door_fkey"
            columns: ["beoordeeld_door"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_weekstaten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_weekstaten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_weekstaten_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stukwerk_weekstaten_opdrachtgever_id_fkey"
            columns: ["opdrachtgever_id"]
            isOneToOne: false
            referencedRelation: "opdrachtgevers"
            referencedColumns: ["id"]
          },
        ]
      }
      tarieven: {
        Row: {
          jaar: number
          medewerker_id: string
          uurtarief: number
        }
        ComputedFields: never
        Insert: {
          jaar: number
          medewerker_id: string
          uurtarief: number
        }
        Update: {
          jaar?: number
          medewerker_id?: string
          uurtarief?: number
        }
        Relationships: [
          {
            foreignKeyName: "tarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tarieven_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          approved_by: string | null
          created_at: string
          date: string
          description: string
          hours: number
          id: string
          project_number: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string
          date: string
          description?: string
          hours: number
          id?: string
          project_number: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          date?: string
          description?: string
          hours?: number
          id?: string
          project_number?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      uren_boekingen: {
        Row: {
          afkeur_reden: string | null
          approved_by: string | null
          beschrijving: string
          created_at: string
          datum: string
          id: string
          medewerker_id: string
          project_id: string
          status: string
          type: string
          updated_at: string
          uren: number
        }
        ComputedFields: never
        Insert: {
          afkeur_reden?: string | null
          approved_by?: string | null
          beschrijving?: string
          created_at?: string
          datum: string
          id?: string
          medewerker_id: string
          project_id: string
          status?: string
          type?: string
          updated_at?: string
          uren: number
        }
        Update: {
          afkeur_reden?: string | null
          approved_by?: string | null
          beschrijving?: string
          created_at?: string
          datum?: string
          id?: string
          medewerker_id?: string
          project_id?: string
          status?: string
          type?: string
          updated_at?: string
          uren?: number
        }
        Relationships: [
          {
            foreignKeyName: "uren_boekingen_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uren_boekingen_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uren_boekingen_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uren_boekingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uren_boekingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uren_boekingen_medewerker_id_fkey"
            columns: ["medewerker_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uren_boekingen_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uren_boekingen_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_monteur"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verkooptarieven: {
        Row: {
          created_at: string
          created_by: string | null
          g_rekening_pct: number
          geldig_vanaf: string
          id: string
          notitie: string | null
          opdrachtgever_id: string
          rol: string | null
          uurtarief: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          g_rekening_pct?: number
          geldig_vanaf: string
          id?: string
          notitie?: string | null
          opdrachtgever_id: string
          rol?: string | null
          uurtarief: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          g_rekening_pct?: number
          geldig_vanaf?: string
          id?: string
          notitie?: string | null
          opdrachtgever_id?: string
          rol?: string | null
          uurtarief?: number
        }
        Relationships: [
          {
            foreignKeyName: "verkooptarieven_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verkooptarieven_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verkooptarieven_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verkooptarieven_opdrachtgever_id_fkey"
            columns: ["opdrachtgever_id"]
            isOneToOne: false
            referencedRelation: "opdrachtgevers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      monteurs_voor_onderaannemer: {
        Row: {
          account_status: string | null
          full_name: string | null
          id: string | null
          is_onderaannemer: boolean | null
          onderaannemer_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_status?: string | null
          full_name?: string | null
          id?: string | null
          is_onderaannemer?: boolean | null
          onderaannemer_id?: string | null
        }
        Update: {
          account_status?: string | null
          full_name?: string | null
          id?: string | null
          is_onderaannemer?: boolean | null
          onderaannemer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_onderaannemer_id_fkey"
            columns: ["onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "monteurs_voor_onderaannemer"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_onderaannemer_id_fkey"
            columns: ["onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_onderaannemer_id_fkey"
            columns: ["onderaannemer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles_public: {
        Row: {
          full_name: string | null
          id: string | null
          telefoon: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          full_name?: string | null
          id?: string | null
          telefoon?: string | null
          user_id?: string | null
        }
        Update: {
          full_name?: string | null
          id?: string | null
          telefoon?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      projects_monteur: {
        Row: {
          active: boolean | null
          adres: string | null
          case_type: string | null
          id: string | null
          naam: string | null
          nummer: string | null
          postcode: string | null
          stad: string | null
          stationsnaam: string | null
          status: string | null
          straat: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          adres?: string | null
          case_type?: string | null
          id?: string | null
          naam?: string | null
          nummer?: string | null
          postcode?: string | null
          stad?: string | null
          stationsnaam?: string | null
          status?: string | null
          straat?: string | null
        }
        Update: {
          active?: boolean | null
          adres?: string | null
          case_type?: string | null
          id?: string | null
          naam?: string | null
          nummer?: string | null
          postcode?: string | null
          stad?: string | null
          stationsnaam?: string | null
          status?: string | null
          straat?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      adopt_planner_planning_item_v1: {
        Args: {
          _activiteit: string
          _datum: string
          _external_id: string
          _kleur: string
          _manager_profile_id: string
          _medewerker_id: string
          _notitie: string
          _project_id: string
        }
        Returns: Json
      }
      check_rate_limit: {
        Args: {
          _endpoint: string
          _key: string
          _limit?: number
          _window_seconds?: number
        }
        Returns: boolean
      }
      cleanup_rate_limit_log: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      get_app_status_overzicht_v1: {
        Args: Record<PropertyKey, never>
        Returns: {
          app_versie: string
          laatst_gezien_op: string
          laatste_wijziging_op: string
          medewerker_id: string
          planning_sync_op: string
          versie_gemeld_op: string
          wijzigingen_open: number
          wijzigingen_totaal: number
        }[]
      }
      get_mijn_planning_v1: {
        Args: { _tot: string; _van: string }
        Returns: {
          activiteit: string
          adres: string
          collega_ids: string[]
          contact_telefoon: string
          contactpersoon: string
          datum: string
          eindtijd: string
          id: string
          opdrachtgever_id: string
          opdrachtgever_naam: string
          opdrachtgever_rang: number
          postcode: string
          project_id: string
          project_naam: string
          project_nummer: string
          stad: string
          starttijd: string
          straat: string
          updated_at: string
          werklocatie: string
        }[]
      }
      get_mijn_stukwerk_v1: {
        Args: { _tot: string; _van: string }
        Returns: {
          activiteit: string
          correcties: Json
          datum: string
          notitie: string
          planning_id: string
          project_id: string
        }[]
      }
      get_planner_sync_status_summary_v1: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_projects_admin_v1: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          adres: string | null
          benodigd_per_dag: number | null
          case_type: string | null
          contactpersoon_email: string | null
          contactpersoon_naam: string | null
          contactpersoon_tel: string | null
          created_at: string
          id: string
          intake_gedaan: boolean
          naam: string
          nummer: string
          opdrachtgever_id: string | null
          planner_project_id: string | null
          planner_sync_enabled: boolean
          planner_sync_exclusion_reason: string | null
          postcode: string | null
          projectjaar: number | null
          rmu_configuratie_id: string | null
          rmu_merk: string | null
          soort: string
          stad: string | null
          stationsnaam: string | null
          status: string
          status_gewijzigd_door: string | null
          status_gewijzigd_op: string | null
          straat: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "projects"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_projects_planning_v1: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          adres: string
          contactpersoon_naam: string
          contactpersoon_tel: string
          id: string
          naam: string
          nummer: string
          postcode: string
          soort: string
          stad: string
          straat: string
        }[]
      }
      get_stukwerk_sleutels_v1: {
        Args: Record<PropertyKey, never>
        Returns: {
          medewerker_id: string
          project_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_onderaannemer_van: {
        Args: { _profile_id: string; _user_id: string }
        Returns: boolean
      }
      is_stukwerk: {
        Args: { _medewerker_id: string; _project_id: string }
        Returns: boolean
      }
      koppel_monteur_aan_onderaannemer: {
        Args: {
          _monteur_id: string
          _nieuwe_onderaannemer_id: string
          _reden?: string
        }
        Returns: Json
      }
      kostentarief: {
        Args: { _datum: string; _medewerker_id: string }
        Returns: number
      }
      list_planner_planning_sync_audit_v1: {
        Args: { _limit?: number }
        Returns: {
          created_at: string
          datum: string
          external_id: string
          fout_reden: string
          id: string
          manager_naam: string
          manager_user_id: string
          monteur_naam: string
          planning_id: string
          project_naam: string
          project_nummer: string
          uitkomst: string
        }[]
      }
      list_planner_soft_deleted_planning_v1: {
        Args: { _limit?: number }
        Returns: {
          activiteit: string
          datum: string
          external_deleted_at: string
          external_id: string
          monteur_naam: string
          notitie: string
          planning_id: string
          project_naam: string
          project_nummer: string
        }[]
      }
      log_planner_conflict_keuze_v1: {
        Args: {
          _datum: string
          _external_id: string
          _keuze: string
          _toelichting?: string
        }
        Returns: Json
      }
      meld_app_status_v1: {
        Args: { _planning_gesynct: boolean; _versie: string }
        Returns: undefined
      }
      next_contract_nummer: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_inkooporder_nummer: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      planner_impact_check_v1: {
        Args: { _external_ids: string[] }
        Returns: {
          external_id: string
          has_planning: boolean
          laatste_boeking_at: string
          statussen: string[]
          uren_totaal: number
        }[]
      }
      planning_alles_gezien_v1: {
        Args: { _tot_revisie: number }
        Returns: Json
      }
      planning_dag_gezien_v1: {
        Args: { _datum: string; _revisie: number }
        Returns: Json
      }
      planning_gelezen_bijwerken: { Args: { _mid: string }; Returns: undefined }
      publiceer_planning: {
        Args: { p_tot: string; p_van: string }
        Returns: Json
      }
      restore_planner_planning_soft_delete_v1: {
        Args: { _external_id: string }
        Returns: Json
      }
      stukwerk_aantal_ok: {
        Args: { _aantal: number; _eenheid: string }
        Returns: boolean
      }
      stukwerk_akkoord_v1: {
        Args: { _akkoord: boolean; _regel_id: string }
        Returns: undefined
      }
      stukwerk_akkoord_v2: {
        Args: { _akkoord: boolean; _gepland_nu: number; _regel_id: string }
        Returns: undefined
      }
      stukwerk_alsnog_gemeld_v1: {
        Args: { _gemeld_bij: string; _melding_id: string }
        Returns: undefined
      }
      stukwerk_bestek_beoordelen_v1: {
        Args: {
          _aantal: number
          _besluit: string
          _regel_id: string
          _toelichting: string
        }
        Returns: undefined
      }
      stukwerk_bestek_invullen_v1: {
        Args: {
          _gemeld_bij: string
          _meerwerk_gemeld: boolean
          _planning_id: string
          _regels: Json
        }
        Returns: undefined
      }
      stukwerk_bestek_meerwerk_v1: {
        Args: { _regel_id: string; _status: string }
        Returns: undefined
      }
      stukwerk_bestek_regel_opslaan_v1: {
        Args: {
          _code: string
          _gepland: number
          _locatie: string
          _planning_id: string
          _regel_id: string
          _specificatie: string
        }
        Returns: string
      }
      stukwerk_bestek_regel_verwijderen_v1: {
        Args: { _regel_id: string }
        Returns: undefined
      }
      stukwerk_bestek_tarief: {
        Args: {
          _code: string
          _datum: string
          _medewerker_id: string
          _opdrachtgever_id: string
        }
        Returns: number
      }
      stukwerk_contract_koppelen_v1: {
        Args: {
          _getekend_op: string
          _medewerker_id: string
          _naam: string
          _opdrachtgever_id: string
          _pad: string
        }
        Returns: string
      }
      stukwerk_contract_verwijderen_v1: {
        Args: { _medewerker_id: string; _opdrachtgever_id: string }
        Returns: string
      }
      stukwerk_doorgeven_v1: {
        Args: {
          _extra_gemeld: boolean
          _gemeld_bij: string
          _planning_id: string
          _reden: string
          _regels: Json
        }
        Returns: string
      }
      stukwerk_gepland_corrigeren_v1: {
        Args: { _planning_id: string; _regels: Json }
        Returns: undefined
      }
      stukwerk_gepland_overnemen_v1: {
        Args: { _melding_id: string; _regels: Json }
        Returns: undefined
      }
      stukwerk_meerwerk_v1: {
        Args: { _regel_id: string; _status: string }
        Returns: undefined
      }
      stukwerk_mijn_bedragen_v1: {
        Args: { _tot: string; _van: string }
        Returns: {
          bedrag: number
          regel_id: string
          tarief: number
        }[]
      }
      stukwerk_mijn_orders_v1: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      stukwerk_mijn_prijslijst_v1: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          eenheid: string
          geldig_vanaf: string
          omschrijving: string
          opdrachtgever_id: string
          tarief: number
          volgorde: number
        }[]
      }
      stukwerk_mijn_prijsstatus_v1: {
        Args: Record<PropertyKey, never>
        Returns: {
          opdrachtgever_id: string
        }[]
      }
      stukwerk_order_maken_v1: {
        Args: { _soort: string; _weekstaat_id: string }
        Returns: string
      }
      stukwerk_order_status_v1: {
        Args: {
          _order_id: string
          _referentie: string
          _status: string
          _toelichting: string
        }
        Returns: undefined
      }
      stukwerk_order_vrijgeven_v1: {
        Args: { _aan: boolean; _order_id: string }
        Returns: undefined
      }
      stukwerk_prijzen_tonen_v1: {
        Args: {
          _aan: boolean
          _medewerker_id: string
          _opdrachtgever_id: string
        }
        Returns: undefined
      }
      stukwerk_prijzen_vrij: {
        Args: { _medewerker_id: string; _opdrachtgever_id: string }
        Returns: boolean
      }
      stukwerk_week_status: {
        Args: {
          _datum: string
          _medewerker_id: string
          _opdrachtgever_id: string
        }
        Returns: string
      }
      stukwerk_weekstaat_beoordelen_v1: {
        Args: { _besluit: string; _toelichting: string; _weekstaat_id: string }
        Returns: undefined
      }
      stukwerk_weekstaat_indienen_v1: {
        Args: { _opdrachtgever_id: string; _week_start: string }
        Returns: string
      }
      sync_planner_planning_delete_v1: {
        Args: { _external_id: string; _manager_profile_id: string }
        Returns: Json
      }
      sync_planner_planning_item_v1: {
        Args: {
          _activiteit: string
          _datum: string
          _external_id: string
          _kleur: string
          _manager_profile_id: string
          _medewerker_id: string
          _notitie: string
          _project_id: string
        }
        Returns: Json
      }
      sync_planner_planning_update_v1: {
        Args: {
          _activiteit: string
          _datum: string
          _eindtijd: string
          _external_id: string
          _kleur: string
          _manager_profile_id: string
          _medewerker_id: string
          _notitie: string
          _project_id: string
          _starttijd: string
        }
        Returns: Json
      }
      verkooptarief: {
        Args: { _datum: string; _opdrachtgever_id: string; _rol: string }
        Returns: {
          g_rekening_pct: number
          geldig_vanaf: string
          rol: string
          uurtarief: number
        }[]
      }
    }
    Enums: {
      app_role: "monteur" | "schakelmonteur" | "uitvoerder" | "wv" | "manager"
      planning_concept_actie: "nieuw" | "wijzig" | "verwijder"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["monteur", "schakelmonteur", "uitvoerder", "wv", "manager"],
      planning_concept_actie: ["nieuw", "wijzig", "verwijder"],
    },
  },
} as const
