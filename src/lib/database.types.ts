export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      jobs: {
        Row: {
          id: string
          job_number: string
          type: string
          address: string
          start_date: string
          end_date: string
          trukme: number
          price: number
          vat: number
          grand_total: number
          status: string | null
          actions: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          job_number: string
          type: string
          address: string
          start_date: string
          end_date: string
          trukme: number
          price: number
          vat: number
          grand_total: number
          status?: string | null
          actions?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          job_number?: string
          type?: string
          address?: string
          start_date?: string
          end_date?: string
          trukme?: number
          price?: number
          vat?: number
          grand_total?: number
          status?: string | null
          actions?: string | null
          created_at?: string | null
        }
      }
      jobs_teams: {
        Row: {
          id: string
          job_id: string | null
          team_id: string | null
        }
        Insert: {
          id?: string
          job_id?: string | null
          team_id?: string | null
        }
        Update: {
          id?: string
          job_id?: string | null
          team_id?: string | null
        }
      }
      liveboard: {
        Row: {
          id: string
          job_id: string | null
          team_id: string | null
          progress: number | null
          last_updated: string | null
        }
        Insert: {
          id?: string
          job_id?: string | null
          team_id?: string | null
          progress?: number | null
          last_updated?: string | null
        }
        Update: {
          id?: string
          job_id?: string | null
          team_id?: string | null
          progress?: number | null
          last_updated?: string | null
        }
      }
      schedule_long: {
        Row: {
          sor_code: string
          short_desc: string
          full_desc: string
          unit: string
          price: number
          trukme: number
          type_of_works: string
          liet_aprasymas: string
        }
        Insert: {
          sor_code: string
          short_desc: string
          full_desc: string
          unit: string
          price: number
          trukme: number
          type_of_works: string
          liet_aprasymas: string
        }
        Update: {
          sor_code?: string
          short_desc?: string
          full_desc?: string
          unit?: string
          price?: number
          trukme?: number
          type_of_works?: string
          liet_aprasymas?: string
        }
      }
      specification: {
        Row: {
          id: string
          job_id: string | null
          sor_code: string
          location: string
          notes: string | null
          description: string
          qt: number
          liet_aprasymas: string | null
          trukme: number
          type_of_works: string
          unit: string
          rate: number
          discount: number | null
          total: number
          before_pics: boolean | null
          after_near_pics: boolean | null
          after_far_pics: boolean | null
          after_pics: boolean | null
          during_pics: boolean | null
          removed_pics: boolean | null
        }
        Insert: {
          id?: string
          job_id?: string | null
          sor_code: string
          location: string
          notes?: string | null
          description: string
          qt: number
          liet_aprasymas?: string | null
          trukme: number
          type_of_works: string
          unit: string
          rate: number
          discount?: number | null
          total: number
          before_pics?: boolean | null
          after_near_pics?: boolean | null
          after_far_pics?: boolean | null
          after_pics?: boolean | null
          during_pics?: boolean | null
          removed_pics?: boolean | null
        }
        Update: {
          id?: string
          job_id?: string | null
          sor_code?: string
          location?: string
          notes?: string | null
          description?: string
          qt?: number
          liet_aprasymas?: string | null
          trukme?: number
          type_of_works?: string
          unit?: string
          rate?: number
          discount?: number | null
          total?: number
          before_pics?: boolean | null
          after_near_pics?: boolean | null
          after_far_pics?: boolean | null
          after_pics?: boolean | null
          during_pics?: boolean | null
          removed_pics?: boolean | null
        }
      }
      teams: {
        Row: {
          id: string
          team_name: string
        }
        Insert: {
          id?: string
          team_name: string
        }
        Update: {
          id?: string
          team_name?: string
        }
      }
      users: {
        Row: {
          id: string
          email: string
          role: string
          team_id: string | null
          created_at: string | null
          name: string | null
        }
        Insert: {
          id?: string
          email: string
          role: string
          team_id?: string | null
          created_at?: string | null
          name?: string | null
        }
        Update: {
          id?: string
          email?: string
          role?: string
          team_id?: string | null
          created_at?: string | null
          name?: string | null
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
  }
}