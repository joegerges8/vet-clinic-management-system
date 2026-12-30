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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          created_at: string
          created_by: string | null
          doctor_id: string | null
          duration_min: number
          ends_at: string
          id: string
          owner_id: string
          pet_id: string
          reason: string
          scheduled_at: string
          source_visit_id: string | null
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
          vet_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          doctor_id?: string | null
          duration_min?: number
          ends_at: string
          id?: string
          owner_id: string
          pet_id: string
          reason: string
          scheduled_at: string
          source_visit_id?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
          vet_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          doctor_id?: string | null
          duration_min?: number
          ends_at?: string
          id?: string
          owner_id?: string
          pet_id?: string
          reason?: string
          scheduled_at?: string
          source_visit_id?: string | null
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
          vet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owner_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_source_visit_fk"
            columns: ["source_visit_id"]
            isOneToOne: false
            referencedRelation: "visit_balance"
            referencedColumns: ["visit_id"]
          },
          {
            foreignKeyName: "appointments_source_visit_fk"
            columns: ["source_visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_vet_id_fkey"
            columns: ["vet_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          changed_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          changed_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      catalog_items: {
        Row: {
          active: boolean
          barcode: string | null
          created_at: string
          id: string
          kg_per_unit: number | null
          max_kg: number | null
          min_kg: number | null
          name: string
          parasite_control: boolean
          price: number
          price_group: string | null
          species: string | null
          stock_qty: number | null
          type: Database["public"]["Enums"]["item_type"]
          unit: string | null
          updated_at: string
          vaccine_valid_days: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          barcode?: string | null
          created_at?: string
          id?: string
          kg_per_unit?: number | null
          max_kg?: number | null
          min_kg?: number | null
          name: string
          parasite_control?: boolean
          price: number
          price_group?: string | null
          species?: string | null
          stock_qty?: number | null
          type: Database["public"]["Enums"]["item_type"]
          unit?: string | null
          updated_at?: string
          vaccine_valid_days?: number | null
        }
        Update: {
          active?: boolean
          barcode?: string | null
          created_at?: string
          id?: string
          kg_per_unit?: number | null
          max_kg?: number | null
          min_kg?: number | null
          name?: string
          parasite_control?: boolean
          price?: number
          price_group?: string | null
          species?: string | null
          stock_qty?: number | null
          type?: Database["public"]["Enums"]["item_type"]
          unit?: string | null
          updated_at?: string
          vaccine_valid_days?: number | null
        }
        Relationships: []
      }
      clinic_settings: {
        Row: {
          address: string | null
          id: boolean
          name: string
          phone: string | null
          receipt_footer: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          id?: boolean
          name?: string
          phone?: string | null
          receipt_footer?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          id?: boolean
          name?: string
          phone?: string | null
          receipt_footer?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      consultations: {
        Row: {
          created_at: string
          diagnosis: string | null
          follow_up_days: number | null
          id: string
          notes: string | null
          owner_advice: string | null
          reception_message: string | null
          temperature_c: number | null
          treatment_done: string | null
          updated_at: string
          vet_id: string
          visit_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          diagnosis?: string | null
          follow_up_days?: number | null
          id?: string
          notes?: string | null
          owner_advice?: string | null
          reception_message?: string | null
          temperature_c?: number | null
          treatment_done?: string | null
          updated_at?: string
          vet_id?: string
          visit_id: string
          weight_kg?: number | null
        }
        Update: {
          created_at?: string
          diagnosis?: string | null
          follow_up_days?: number | null
          id?: string
          notes?: string | null
          owner_advice?: string | null
          reception_message?: string | null
          temperature_c?: number | null
          treatment_done?: string | null
          updated_at?: string
          vet_id?: string
          visit_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "consultations_vet_id_fkey"
            columns: ["vet_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultations_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: true
            referencedRelation: "visit_balance"
            referencedColumns: ["visit_id"]
          },
          {
            foreignKeyName: "consultations_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: true
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      dismissed_reminders: {
        Row: {
          created_at: string
          dismissed_by: string | null
          due_date: string
          pet_id: string
          treatment: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dismissed_by?: string | null
          due_date: string
          pet_id: string
          treatment?: string
        }
        Update: {
          created_at?: string
          dismissed_by?: string | null
          due_date?: string
          pet_id?: string
          treatment?: string
        }
        Relationships: [
          {
            foreignKeyName: "dismissed_reminders_dismissed_by_fkey"
            columns: ["dismissed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dismissed_reminders_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
        ]
      }
      doctors: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          position?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          position?: number
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          at_reception: boolean
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          from_cash_box: boolean
          id: string
          recurring_expense_id: string | null
          spent_on: string
          staff_member_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          at_reception?: boolean
          category: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_cash_box?: boolean
          id?: string
          recurring_expense_id?: string | null
          spent_on?: string
          staff_member_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          at_reception?: boolean
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          from_cash_box?: boolean
          id?: string
          recurring_expense_id?: string | null
          spent_on?: string
          staff_member_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_recurring_expense_id_fkey"
            columns: ["recurring_expense_id"]
            isOneToOne: false
            referencedRelation: "recurring_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      hospital_notes: {
        Row: {
          created_at: string
          created_by: string | null
          day: string
          id: string
          note: string
          updated_at: string
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          day?: string
          id?: string
          note: string
          updated_at?: string
          visit_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          day?: string
          id?: string
          note?: string
          updated_at?: string
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hospital_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_notes_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visit_balance"
            referencedColumns: ["visit_id"]
          },
          {
            foreignKeyName: "hospital_notes_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          added_by: string | null
          catalog_item_id: string | null
          created_at: string
          description: string
          discount: number
          id: string
          line_total: number | null
          qty: number
          unit_price: number
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          catalog_item_id?: string | null
          created_at?: string
          description: string
          discount?: number
          id?: string
          line_total?: never
          qty?: number
          unit_price: number
          visit_id: string
        }
        Update: {
          added_by?: string | null
          catalog_item_id?: string | null
          created_at?: string
          description?: string
          discount?: number
          id?: string
          line_total?: never
          qty?: number
          unit_price?: number
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visit_balance"
            referencedColumns: ["visit_id"]
          },
          {
            foreignKeyName: "invoice_items_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      item_costs: {
        Row: {
          catalog_item_id: string
          cost: number
          created_by: string | null
          id: string
          valid_from: string
        }
        ComputedFields: never
        Insert: {
          catalog_item_id: string
          cost: number
          created_by?: string | null
          id?: string
          valid_from?: string
        }
        Update: {
          catalog_item_id?: string
          cost?: number
          created_by?: string | null
          id?: string
          valid_from?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_costs_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_costs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      owners: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          email: string | null
          first_name: string
          id: string
          last_name: string
          notes: string | null
          phone: string
          phone_alt: string | null
          updated_at: string
          whatsapp_opt_in: boolean
          whatsapp_opt_in_at: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          first_name: string
          id?: string
          last_name: string
          notes?: string | null
          phone: string
          phone_alt?: string | null
          updated_at?: string
          whatsapp_opt_in?: boolean
          whatsapp_opt_in_at?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          notes?: string | null
          phone?: string
          phone_alt?: string | null
          updated_at?: string
          whatsapp_opt_in?: boolean
          whatsapp_opt_in_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "owners_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          paid_at: string
          received_by: string | null
          reference: string | null
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          paid_at?: string
          received_by?: string | null
          reference?: string | null
          visit_id: string
        }
        Update: {
          amount?: number
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          paid_at?: string
          received_by?: string | null
          reference?: string | null
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visit_balance"
            referencedColumns: ["visit_id"]
          },
          {
            foreignKeyName: "payments_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      pets: {
        Row: {
          allergies: string | null
          birth_date: string | null
          breed: string | null
          chronic_conditions: string | null
          color: string | null
          created_at: string
          deceased_at: string | null
          id: string
          microchip_no: string | null
          name: string
          neutered: boolean | null
          notes: string | null
          owner_id: string
          sex: string
          species: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergies?: string | null
          birth_date?: string | null
          breed?: string | null
          chronic_conditions?: string | null
          color?: string | null
          created_at?: string
          deceased_at?: string | null
          id?: string
          microchip_no?: string | null
          name: string
          neutered?: boolean | null
          notes?: string | null
          owner_id: string
          sex?: string
          species?: string
          updated_at?: string
        }
        Update: {
          allergies?: string | null
          birth_date?: string | null
          breed?: string | null
          chronic_conditions?: string | null
          color?: string | null
          created_at?: string
          deceased_at?: string | null
          id?: string
          microchip_no?: string | null
          name?: string
          neutered?: boolean | null
          notes?: string | null
          owner_id?: string
          sex?: string
          species?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pets_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owner_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pets_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owners"
            referencedColumns: ["id"]
          },
        ]
      }
      prescriptions: {
        Row: {
          catalog_item_id: string | null
          created_at: string
          created_by: string | null
          dose: string | null
          duration: string | null
          frequency: string | null
          id: string
          instructions: string | null
          medication: string
          route: string | null
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          catalog_item_id?: string | null
          created_at?: string
          created_by?: string | null
          dose?: string | null
          duration?: string | null
          frequency?: string | null
          id?: string
          instructions?: string | null
          medication: string
          route?: string | null
          visit_id: string
        }
        Update: {
          catalog_item_id?: string | null
          created_at?: string
          created_by?: string | null
          dose?: string | null
          duration?: string | null
          frequency?: string | null
          id?: string
          instructions?: string | null
          medication?: string
          route?: string | null
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescriptions_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visit_balance"
            referencedColumns: ["visit_id"]
          },
          {
            foreignKeyName: "prescriptions_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          full_name: string
          id: string
          role: Database["public"]["Enums"]["user_role"] | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          full_name?: string
          id: string
          role?: Database["public"]["Enums"]["user_role"] | null
        }
        Update: {
          active?: boolean
          created_at?: string
          full_name?: string
          id?: string
          role?: Database["public"]["Enums"]["user_role"] | null
        }
        Relationships: []
      }
      receipt_counters: {
        Row: {
          last_no: number
          year: number
        }
        ComputedFields: never
        Insert: {
          last_no: number
          year: number
        }
        Update: {
          last_no?: number
          year?: number
        }
        Relationships: []
      }
      reminders: {
        Row: {
          appointment_id: string | null
          attempts: number
          created_at: string
          error: string | null
          id: string
          last_attempt_at: string | null
          owner_id: string
          send_at: string
          sent_at: string | null
          status: Database["public"]["Enums"]["reminder_status"]
          type: Database["public"]["Enums"]["reminder_type"]
          vaccination_id: string | null
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          attempts?: number
          created_at?: string
          error?: string | null
          id?: string
          last_attempt_at?: string | null
          owner_id: string
          send_at: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["reminder_status"]
          type: Database["public"]["Enums"]["reminder_type"]
          vaccination_id?: string | null
          wa_message_id?: string | null
        }
        Update: {
          appointment_id?: string | null
          attempts?: number
          created_at?: string
          error?: string | null
          id?: string
          last_attempt_at?: string | null
          owner_id?: string
          send_at?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["reminder_status"]
          type?: Database["public"]["Enums"]["reminder_type"]
          vaccination_id?: string | null
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reminders_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owner_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_vaccination_id_fkey"
            columns: ["vaccination_id"]
            isOneToOne: false
            referencedRelation: "vaccinations"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_expenses: {
        Row: {
          active: boolean
          amount: number
          category: string
          created_at: string
          description: string | null
          id: string
          last_month: string
          staff_member_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount: number
          category: string
          created_at?: string
          description?: string | null
          id?: string
          last_month: string
          staff_member_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          last_month?: string
          staff_member_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_expenses_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_members: {
        Row: {
          active: boolean
          created_at: string
          id: string
          monthly_salary: number | null
          name: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          monthly_salary?: number | null
          name: string
          role?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          monthly_salary?: number | null
          name?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      vaccine_schedules: {
        Row: {
          catalog_item_id: string
          created_at: string
          days: number
          id: string
          months: number
          next_catalog_item_id: string | null
          sort: number
        }
        ComputedFields: never
        Insert: {
          catalog_item_id: string
          created_at?: string
          days?: number
          id?: string
          months?: number
          next_catalog_item_id?: string | null
          sort?: number
        }
        Update: {
          catalog_item_id?: string
          created_at?: string
          days?: number
          id?: string
          months?: number
          next_catalog_item_id?: string | null
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "vaccine_schedules_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaccine_schedules_next_catalog_item_id_fkey"
            columns: ["next_catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      vaccinations: {
        Row: {
          batch_no: string | null
          catalog_item_id: string | null
          created_at: string
          date_given: string
          id: string
          invoice_item_id: string | null
          next_catalog_item_id: string | null
          next_due_date: string | null
          next_vaccine_name: string | null
          pet_id: string
          vaccine_name: string
          vet_id: string | null
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          catalog_item_id?: string | null
          created_at?: string
          date_given?: string
          id?: string
          invoice_item_id?: string | null
          next_catalog_item_id?: string | null
          next_due_date?: string | null
          next_vaccine_name?: string | null
          pet_id: string
          vaccine_name: string
          vet_id?: string | null
          visit_id?: string | null
        }
        Update: {
          batch_no?: string | null
          catalog_item_id?: string | null
          created_at?: string
          date_given?: string
          id?: string
          invoice_item_id?: string | null
          next_catalog_item_id?: string | null
          next_due_date?: string | null
          next_vaccine_name?: string | null
          pet_id?: string
          vaccine_name?: string
          vet_id?: string | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vaccinations_invoice_item_id_fkey"
            columns: ["invoice_item_id"]
            isOneToOne: true
            referencedRelation: "invoice_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaccinations_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaccinations_next_catalog_item_id_fkey"
            columns: ["next_catalog_item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaccinations_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaccinations_vet_id_fkey"
            columns: ["vet_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaccinations_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visit_balance"
            referencedColumns: ["visit_id"]
          },
          {
            foreignKeyName: "vaccinations_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visits: {
        Row: {
          appointment_id: string | null
          arrived_at: string
          cancel_reason: string | null
          closed_at: string | null
          consultation_started_at: string | null
          counter_sale: boolean
          created_by: string | null
          doctor_id: string | null
          hospitalized_at: string | null
          id: string
          owner_id: string
          pet_id: string
          ready_at: string | null
          reason: string
          receipt_no: string | null
          status: Database["public"]["Enums"]["visit_status"]
          updated_at: string
          vet_id: string | null
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          arrived_at?: string
          cancel_reason?: string | null
          closed_at?: string | null
          consultation_started_at?: string | null
          counter_sale?: boolean
          created_by?: string | null
          doctor_id?: string | null
          hospitalized_at?: string | null
          id?: string
          owner_id: string
          pet_id: string
          ready_at?: string | null
          reason: string
          receipt_no?: string | null
          status?: Database["public"]["Enums"]["visit_status"]
          updated_at?: string
          vet_id?: string | null
        }
        Update: {
          appointment_id?: string | null
          arrived_at?: string
          cancel_reason?: string | null
          closed_at?: string | null
          consultation_started_at?: string | null
          counter_sale?: boolean
          created_by?: string | null
          doctor_id?: string | null
          hospitalized_at?: string | null
          id?: string
          owner_id?: string
          pet_id?: string
          ready_at?: string | null
          reason?: string
          receipt_no?: string | null
          status?: Database["public"]["Enums"]["visit_status"]
          updated_at?: string
          vet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "visits_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owner_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_vet_id_fkey"
            columns: ["vet_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_messages_in: {
        Row: {
          auto_replied_at: string | null
          body: string | null
          from_phone: string
          id: string
          kind: string
          owner_id: string | null
          profile_name: string | null
          received_at: string
          seen_at: string | null
          wa_message_id: string
        }
        Insert: {
          auto_replied_at?: string | null
          body?: string | null
          from_phone: string
          id?: string
          kind: string
          owner_id?: string | null
          profile_name?: string | null
          received_at?: string
          seen_at?: string | null
          wa_message_id: string
        }
        Update: {
          auto_replied_at?: string | null
          body?: string | null
          from_phone?: string
          id?: string
          kind?: string
          owner_id?: string | null
          profile_name?: string | null
          received_at?: string
          seen_at?: string | null
          wa_message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_in_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "owners"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      owner_overview: {
        Row: {
          address: string | null
          created_at: string | null
          created_by: string | null
          email: string | null
          first_name: string | null
          full_name: string | null
          id: string | null
          is_returning: boolean | null
          last_name: string | null
          last_visit_at: string | null
          notes: string | null
          pet_count: number | null
          phone: string | null
          phone_alt: string | null
          updated_at: string | null
          whatsapp_opt_in: boolean | null
          whatsapp_opt_in_at: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string | null
          created_by?: string | null
          email?: string | null
          first_name?: string | null
          full_name?: never
          id?: string | null
          is_returning?: never
          last_name?: string | null
          last_visit_at?: never
          notes?: string | null
          pet_count?: never
          phone?: string | null
          phone_alt?: string | null
          updated_at?: string | null
          whatsapp_opt_in?: boolean | null
          whatsapp_opt_in_at?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string | null
          created_by?: string | null
          email?: string | null
          first_name?: string | null
          full_name?: never
          id?: string | null
          is_returning?: never
          last_name?: string | null
          last_visit_at?: never
          notes?: string | null
          pet_count?: never
          phone?: string | null
          phone_alt?: string | null
          updated_at?: string | null
          whatsapp_opt_in?: boolean | null
          whatsapp_opt_in_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "owners_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_balance: {
        Row: {
          balance: number | null
          paid: number | null
          total: number | null
          visit_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      app_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      customer_report: { Args: Record<PropertyKey, never>; Returns: Json }
      generate_recurring_expenses: { Args: Record<PropertyKey, never>; Returns: number }
      has_role: { Args: { roles: string[] }; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      search_owners: {
        Args: { q: string }
        Returns: {
          address: string | null
          created_at: string | null
          created_by: string | null
          email: string | null
          first_name: string | null
          full_name: string | null
          id: string | null
          is_returning: boolean | null
          last_name: string | null
          last_visit_at: string | null
          notes: string | null
          pet_count: number | null
          phone: string | null
          phone_alt: string | null
          updated_at: string | null
          whatsapp_opt_in: boolean | null
          whatsapp_opt_in_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "owner_overview"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      appointment_status:
        | "scheduled"
        | "confirmed"
        | "cancelled"
        | "no_show"
        | "completed"
      item_type: "service" | "vaccine" | "medication" | "product"
      payment_method: "cash" | "card" | "transfer" | "other"
      reminder_status: "pending" | "sent" | "failed" | "cancelled"
      reminder_type: "confirmation" | "appt_24h" | "vaccine_due" | "post_visit"
      user_role: "reception" | "vet" | "admin"
      visit_status:
        | "waiting"
        | "in_consultation"
        | "hospitalized"
        | "ready_for_payment"
        | "closed"
        | "cancelled"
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
      appointment_status: [
        "scheduled",
        "confirmed",
        "cancelled",
        "no_show",
        "completed",
      ],
      item_type: ["service", "vaccine", "medication", "product"],
      payment_method: ["cash", "card", "transfer", "other"],
      reminder_status: ["pending", "sent", "failed", "cancelled"],
      reminder_type: ["confirmation", "appt_24h", "vaccine_due", "post_visit"],
      user_role: ["reception", "vet", "admin"],
      visit_status: [
        "waiting",
        "in_consultation",
        "hospitalized",
        "ready_for_payment",
        "closed",
        "cancelled",
      ],
    },
  },
} as const
