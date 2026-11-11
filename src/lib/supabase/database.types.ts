
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_kind": string,"actor_user_id": string | null,"changes": NonNullable<Json>,"client_id": string | null,"entity_id": string | null,"entity_table": string,"id": number,"occurred_at": string,"site_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_kind": string,"actor_user_id"?: string | null,"changes"?: NonNullable<Json>,"client_id"?: string | null,"entity_id"?: string | null,"entity_table": string,"id"?: never,"occurred_at"?: string,"site_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_kind"?: string,"actor_user_id"?: string | null,"changes"?: NonNullable<Json>,"client_id"?: string | null,"entity_id"?: string | null,"entity_table"?: string,"id"?: never,"occurred_at"?: string,"site_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"client_modules": {
                  Row: {
                    "activated_at": string,"client_id": string,"created_at": string,"deactivated_at": string | null,"is_active": boolean,"module_code": string,"purged_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_at"?: string,"client_id": string,"created_at"?: string,"deactivated_at"?: string | null,"is_active"?: boolean,"module_code": string,"purged_at"?: string | null
                  }
                  Update: {
                    "activated_at"?: string,"client_id"?: string,"created_at"?: string,"deactivated_at"?: string | null,"is_active"?: boolean,"module_code"?: string,"purged_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_modules_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_modules_module_code_fkey"
      columns: ["module_code"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["code"]
    }
                  ]
                },"clients": {
                  Row: {
                    "created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"feature_activations": {
                  Row: {
                    "activated_at": string,"client_id": string,"created_at": string,"deactivated_at": string | null,"feature_code": string,"id": string,"is_active": boolean,"site_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_at"?: string,"client_id": string,"created_at"?: string,"deactivated_at"?: string | null,"feature_code": string,"id"?: string,"is_active"?: boolean,"site_id"?: string | null
                  }
                  Update: {
                    "activated_at"?: string,"client_id"?: string,"created_at"?: string,"deactivated_at"?: string | null,"feature_code"?: string,"id"?: string,"is_active"?: boolean,"site_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "feature_activations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feature_activations_feature_code_fkey"
      columns: ["feature_code"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "feature_activations_site_id_client_id_fkey"
      columns: ["site_id","client_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id","client_id"]
    }
                  ]
                },"features": {
                  Row: {
                    "code": string,"created_at": string,"label": string,"module_code": string | null,"toggle_level": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"label": string,"module_code"?: string | null,"toggle_level": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"label"?: string,"module_code"?: string | null,"toggle_level"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "features_module_code_fkey"
      columns: ["module_code"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["code"]
    }
                  ]
                },"host_refusal_reasons": {
                  Row: {
                    "client_id": string,"code": string,"created_at": string,"id": string,"is_active": boolean,"label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label": string
                  }
                  Update: {
                    "client_id"?: string,"code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "host_refusal_reasons_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"modules": {
                  Row: {
                    "code": string,"created_at": string,"is_mandatory": boolean,"label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"is_mandatory": boolean,"label": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"is_mandatory"?: boolean,"label"?: string
                  }
                  Relationships: [
                    
                  ]
                },"participant_access_tokens": {
                  Row: {
                    "client_id": string,"created_at": string,"expires_at": string,"id": string,"participant_id": string,"purpose": string,"revoked_at": string | null,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"expires_at": string,"id"?: string,"participant_id": string,"purpose": string,"revoked_at"?: string | null,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"participant_id"?: string,"purpose"?: string,"revoked_at"?: string | null,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "participant_access_tokens_participant_id_client_id_fkey"
      columns: ["participant_id","client_id"]
isOneToOne: false
      referencedRelation: "visit_participants"
      referencedColumns: ["id","client_id"]
    }
                  ]
                },"participant_refusals": {
                  Row: {
                    "arrival_id": string,"client_id": string,"created_at": string,"participant_id": string,"reason_id": string,"refused_at": string,"refused_by": string,"site_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arrival_id": string,"client_id": string,"created_at"?: string,"participant_id": string,"reason_id": string,"refused_at"?: string,"refused_by": string,"site_id": string
                  }
                  Update: {
                    "arrival_id"?: string,"client_id"?: string,"created_at"?: string,"participant_id"?: string,"reason_id"?: string,"refused_at"?: string,"refused_by"?: string,"site_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "participant_refusals_arrival_id_participant_id_site_id_cli_fkey"
      columns: ["arrival_id","participant_id","site_id","client_id"]
isOneToOne: false
      referencedRelation: "visit_arrivals"
      referencedColumns: ["id","participant_id","site_id","client_id"]
    },{
      foreignKeyName: "participant_refusals_participant_id_site_id_client_id_fkey"
      columns: ["participant_id","site_id","client_id"]
isOneToOne: false
      referencedRelation: "visit_participants"
      referencedColumns: ["id","site_id","client_id"]
    },{
      foreignKeyName: "participant_refusals_reason_id_client_id_fkey"
      columns: ["reason_id","client_id"]
isOneToOne: false
      referencedRelation: "host_refusal_reasons"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "participant_refusals_refused_by_client_id_fkey"
      columns: ["refused_by","client_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"site_members": {
                  Row: {
                    "account_type": string,"client_id": string,"created_at": string,"is_host": boolean,"is_hse": boolean,"is_responsible": boolean,"site_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type"?: string,"client_id": string,"created_at"?: string,"is_host"?: boolean,"is_hse"?: boolean,"is_responsible"?: boolean,"site_id": string,"user_id": string
                  }
                  Update: {
                    "account_type"?: string,"client_id"?: string,"created_at"?: string,"is_host"?: boolean,"is_hse"?: boolean,"is_responsible"?: boolean,"site_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_members_site_id_client_id_fkey"
      columns: ["site_id","client_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "site_members_user_id_client_id_account_type_fkey"
      columns: ["user_id","client_id","account_type"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id","account_type"]
    }
                  ]
                },"site_shared_accounts": {
                  Row: {
                    "account_type": string,"client_id": string,"created_at": string,"kind": string,"site_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type"?: string,"client_id": string,"created_at"?: string,"kind": string,"site_id": string,"user_id": string
                  }
                  Update: {
                    "account_type"?: string,"client_id"?: string,"created_at"?: string,"kind"?: string,"site_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_shared_accounts_site_id_client_id_fkey"
      columns: ["site_id","client_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "site_shared_accounts_user_id_client_id_account_type_fkey"
      columns: ["user_id","client_id","account_type"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id","account_type"]
    }
                  ]
                },"sites": {
                  Row: {
                    "address": string,"client_id": string,"created_at": string,"id": string,"name": string,"time_zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"client_id": string,"created_at"?: string,"id"?: string,"name": string,"time_zone": string
                  }
                  Update: {
                    "address"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"time_zone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sites_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"support_access_sessions": {
                  Row: {
                    "client_id": string,"closed_at": string | null,"created_at": string,"expires_at": string,"id": string,"opened_at": string,"platform_admin_id": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"closed_at"?: string | null,"created_at"?: string,"expires_at": string,"id"?: string,"opened_at"?: string,"platform_admin_id": string,"reason": string
                  }
                  Update: {
                    "client_id"?: string,"closed_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"opened_at"?: string,"platform_admin_id"?: string,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_access_sessions_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_access_sessions_platform_admin_id_fkey"
      columns: ["platform_admin_id"]
isOneToOne: false
      referencedRelation: "platform_admins"
      referencedColumns: ["user_id"]
    }
                  ]
                },"users": {
                  Row: {
                    "account_type": string,"client_id": string,"created_at": string,"display_name": string,"id": string,"is_client_admin": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type": string,"client_id": string,"created_at"?: string,"display_name": string,"id": string,"is_client_admin"?: boolean
                  }
                  Update: {
                    "account_type"?: string,"client_id"?: string,"created_at"?: string,"display_name"?: string,"id"?: string,"is_client_admin"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "users_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"visit_arrivals": {
                  Row: {
                    "arrival_date": string,"blocked_gate": string | null,"checked_in_at": string | null,"checked_in_by": string | null,"checked_out_at": string | null,"checked_out_by": string | null,"checkout_method": string | null,"client_id": string,"created_at": string,"host_decided_at": string | null,"host_decided_by": string | null,"host_notified_at": string | null,"id": string,"participant_id": string,"site_id": string,"status": string,"updated_at": string,"wait_expires_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arrival_date": string,"blocked_gate"?: string | null,"checked_in_at"?: string | null,"checked_in_by"?: string | null,"checked_out_at"?: string | null,"checked_out_by"?: string | null,"checkout_method"?: string | null,"client_id": string,"created_at"?: string,"host_decided_at"?: string | null,"host_decided_by"?: string | null,"host_notified_at"?: string | null,"id"?: string,"participant_id": string,"site_id": string,"status"?: string,"updated_at"?: string,"wait_expires_at"?: string | null
                  }
                  Update: {
                    "arrival_date"?: string,"blocked_gate"?: string | null,"checked_in_at"?: string | null,"checked_in_by"?: string | null,"checked_out_at"?: string | null,"checked_out_by"?: string | null,"checkout_method"?: string | null,"client_id"?: string,"created_at"?: string,"host_decided_at"?: string | null,"host_decided_by"?: string | null,"host_notified_at"?: string | null,"id"?: string,"participant_id"?: string,"site_id"?: string,"status"?: string,"updated_at"?: string,"wait_expires_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_arrivals_checked_in_by_client_id_fkey"
      columns: ["checked_in_by","client_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "visit_arrivals_checked_out_by_client_id_fkey"
      columns: ["checked_out_by","client_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "visit_arrivals_host_decided_by_client_id_fkey"
      columns: ["host_decided_by","client_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "visit_arrivals_participant_id_site_id_client_id_fkey"
      columns: ["participant_id","site_id","client_id"]
isOneToOne: false
      referencedRelation: "visit_participants"
      referencedColumns: ["id","site_id","client_id"]
    }
                  ]
                },"visit_participants": {
                  Row: {
                    "badge_code": string | null,"client_id": string,"company_name": string | null,"created_at": string,"id": string,"site_id": string,"status": string,"updated_at": string,"vehicle_plate": string | null,"visit_id": string,"visitor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_code"?: string | null,"client_id": string,"company_name"?: string | null,"created_at"?: string,"id"?: string,"site_id": string,"status"?: string,"updated_at"?: string,"vehicle_plate"?: string | null,"visit_id": string,"visitor_id": string
                  }
                  Update: {
                    "badge_code"?: string | null,"client_id"?: string,"company_name"?: string | null,"created_at"?: string,"id"?: string,"site_id"?: string,"status"?: string,"updated_at"?: string,"vehicle_plate"?: string | null,"visit_id"?: string,"visitor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_participants_visit_id_site_id_client_id_fkey"
      columns: ["visit_id","site_id","client_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id","site_id","client_id"]
    },{
      foreignKeyName: "visit_participants_visitor_id_client_id_fkey"
      columns: ["visitor_id","client_id"]
isOneToOne: false
      referencedRelation: "visitors"
      referencedColumns: ["id","client_id"]
    }
                  ]
                },"visit_types": {
                  Row: {
                    "client_id": string,"code": string,"created_at": string,"id": string,"is_active": boolean,"label": string,"requires_company": boolean,"requires_email": boolean,"requires_identity_document": boolean,"requires_phone": boolean,"requires_vehicle_plate": boolean,"zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label": string,"requires_company"?: boolean,"requires_email"?: boolean,"requires_identity_document"?: boolean,"requires_phone"?: boolean,"requires_vehicle_plate"?: boolean,"zone": string
                  }
                  Update: {
                    "client_id"?: string,"code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label"?: string,"requires_company"?: boolean,"requires_email"?: boolean,"requires_identity_document"?: boolean,"requires_phone"?: boolean,"requires_vehicle_plate"?: boolean,"zone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_types_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"visitor_client_settings": {
                  Row: {
                    "auto_checkout_time": string,"client_id": string,"created_at": string,"host_wait_minutes": number,"number_retention_months": number,"office_walk_ins_allowed": boolean,"retention_months": number,"working_hours_end": string,"working_hours_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_checkout_time"?: string,"client_id": string,"created_at"?: string,"host_wait_minutes"?: number,"number_retention_months"?: number,"office_walk_ins_allowed"?: boolean,"retention_months"?: number,"working_hours_end"?: string,"working_hours_start"?: string
                  }
                  Update: {
                    "auto_checkout_time"?: string,"client_id"?: string,"created_at"?: string,"host_wait_minutes"?: number,"number_retention_months"?: number,"office_walk_ins_allowed"?: boolean,"retention_months"?: number,"working_hours_end"?: string,"working_hours_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitor_client_settings_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"visitor_contacts": {
                  Row: {
                    "client_id": string,"created_at": string,"email": string | null,"email_normalized": string | null,"phone": string | null,"updated_at": string,"visitor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"email"?: string | null,"email_normalized"?: never,"phone"?: string | null,"updated_at"?: string,"visitor_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"email"?: string | null,"email_normalized"?: never,"phone"?: string | null,"updated_at"?: string,"visitor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitor_contacts_visitor_id_client_id_fkey"
      columns: ["visitor_id","client_id"]
isOneToOne: false
      referencedRelation: "visitors"
      referencedColumns: ["id","client_id"]
    }
                  ]
                },"visitor_identity_documents": {
                  Row: {
                    "client_id": string,"created_at": string,"hmac_key_version": number | null,"id": string,"last_entered_at": string,"number_hmac": string | null,"type": string,"updated_at": string,"visitor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"hmac_key_version"?: number | null,"id"?: string,"last_entered_at"?: string,"number_hmac"?: string | null,"type": string,"updated_at"?: string,"visitor_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"hmac_key_version"?: number | null,"id"?: string,"last_entered_at"?: string,"number_hmac"?: string | null,"type"?: string,"updated_at"?: string,"visitor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitor_identity_documents_visitor_id_client_id_fkey"
      columns: ["visitor_id","client_id"]
isOneToOne: false
      referencedRelation: "visitors"
      referencedColumns: ["id","client_id"]
    }
                  ]
                },"visitor_privacy_notices": {
                  Row: {
                    "body": string,"client_id": string,"created_at": string,"created_by": string,"id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"client_id": string,"created_at"?: string,"created_by": string,"id"?: string,"version": number
                  }
                  Update: {
                    "body"?: string,"client_id"?: string,"created_at"?: string,"created_by"?: string,"id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitor_privacy_notices_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visitor_privacy_notices_created_by_client_id_fkey"
      columns: ["created_by","client_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id"]
    }
                  ]
                },"visitor_site_settings": {
                  Row: {
                    "auto_checkout_time": string | null,"client_id": string,"created_at": string,"host_wait_minutes": number | null,"number_retention_months": number | null,"office_walk_ins_allowed": boolean | null,"retention_months": number | null,"site_id": string,"working_hours_end": string | null,"working_hours_start": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_checkout_time"?: string | null,"client_id": string,"created_at"?: string,"host_wait_minutes"?: number | null,"number_retention_months"?: number | null,"office_walk_ins_allowed"?: boolean | null,"retention_months"?: number | null,"site_id": string,"working_hours_end"?: string | null,"working_hours_start"?: string | null
                  }
                  Update: {
                    "auto_checkout_time"?: string | null,"client_id"?: string,"created_at"?: string,"host_wait_minutes"?: number | null,"number_retention_months"?: number | null,"office_walk_ins_allowed"?: boolean | null,"retention_months"?: number | null,"site_id"?: string,"working_hours_end"?: string | null,"working_hours_start"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitor_site_settings_site_id_client_id_fkey"
      columns: ["site_id","client_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id","client_id"]
    }
                  ]
                },"visitors": {
                  Row: {
                    "anonymized_at": string | null,"client_id": string,"company_name": string | null,"created_at": string,"first_name": string | null,"gdpr_accepted_via": string | null,"gdpr_consent_at": string | null,"gdpr_consent_version": number | null,"id": string,"last_activity_at": string,"last_name": string | null,"preferred_language": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anonymized_at"?: string | null,"client_id": string,"company_name"?: string | null,"created_at"?: string,"first_name"?: string | null,"gdpr_accepted_via"?: string | null,"gdpr_consent_at"?: string | null,"gdpr_consent_version"?: number | null,"id"?: string,"last_activity_at"?: string,"last_name"?: string | null,"preferred_language"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "anonymized_at"?: string | null,"client_id"?: string,"company_name"?: string | null,"created_at"?: string,"first_name"?: string | null,"gdpr_accepted_via"?: string | null,"gdpr_consent_at"?: string | null,"gdpr_consent_version"?: number | null,"id"?: string,"last_activity_at"?: string,"last_name"?: string | null,"preferred_language"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitors_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visitors_gdpr_notice_fkey"
      columns: ["client_id","gdpr_consent_version"]
isOneToOne: false
      referencedRelation: "visitor_privacy_notices"
      referencedColumns: ["client_id","version"]
    }
                  ]
                },"visits": {
                  Row: {
                    "cancelled_at": string | null,"cancelled_by": string | null,"client_id": string,"created_at": string,"created_by": string,"expected_end_date": string,"expected_end_time": string | null,"expected_start_time": string | null,"host_user_id": string,"id": string,"purpose": string,"site_id": string,"start_date": string,"updated_at": string,"visit_type_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"cancelled_by"?: string | null,"client_id": string,"created_at"?: string,"created_by": string,"expected_end_date": string,"expected_end_time"?: string | null,"expected_start_time"?: string | null,"host_user_id": string,"id"?: string,"purpose": string,"site_id": string,"start_date": string,"updated_at"?: string,"visit_type_id": string
                  }
                  Update: {
                    "cancelled_at"?: string | null,"cancelled_by"?: string | null,"client_id"?: string,"created_at"?: string,"created_by"?: string,"expected_end_date"?: string,"expected_end_time"?: string | null,"expected_start_time"?: string | null,"host_user_id"?: string,"id"?: string,"purpose"?: string,"site_id"?: string,"start_date"?: string,"updated_at"?: string,"visit_type_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visits_cancelled_by_client_id_fkey"
      columns: ["cancelled_by","client_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "visits_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_created_by_client_id_fkey"
      columns: ["created_by","client_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "visits_host_user_id_client_id_fkey"
      columns: ["host_user_id","client_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "visits_site_id_client_id_fkey"
      columns: ["site_id","client_id"]
isOneToOne: false
      referencedRelation: "sites"
      referencedColumns: ["id","client_id"]
    },{
      foreignKeyName: "visits_visit_type_id_client_id_fkey"
      columns: ["visit_type_id","client_id"]
isOneToOne: false
      referencedRelation: "visit_types"
      referencedColumns: ["id","client_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_privacy_notice":
{ Args: { "p_participant_id": string,"p_version": number }; Returns: undefined
                           },
"account_emails":
{ Args: { "p_user_ids": (string)[] }; Returns: {
              "email": string,"invitation_pending": boolean,"user_id": string
            }[]
                           },
"add_visit_participant":
{ Args: { "p_participant": Json,"p_visit_id": string }; Returns: string
                           },
"client_module_states":
{ Args: { "p_client_id": string }; Returns: {
              "activated_at": string,"deactivated_at": string,"is_active": boolean,"is_mandatory": boolean,"label": string,"module_code": string,"purge_deadline": string,"purged_at": string
            }[]
                           },
"create_client":
{ Args: { "p_admin_display_name": string,"p_admin_user_id": string,"p_name": string }; Returns: string
                           },
"create_individual_account":
{ Args: { "p_client_id": string,"p_display_name": string,"p_is_client_admin"?: boolean,"p_is_host"?: boolean,"p_is_hse"?: boolean,"p_is_responsible"?: boolean,"p_site_id"?: string,"p_user_id": string }; Returns: undefined
                           },
"create_shared_account":
{ Args: { "p_client_id": string,"p_display_name": string,"p_kind": string,"p_site_id": string,"p_user_id": string }; Returns: undefined
                           },
"create_visit":
{ Args: { "p_expected_end_date": string,"p_expected_end_time"?: string,"p_expected_start_time"?: string,"p_host_user_id": string,"p_participants": Json,"p_purpose": string,"p_site_id": string,"p_start_date": string,"p_visit_type_id": string }; Returns: string
                           },
"notify_host":
{ Args: { "p_participant_ids": (string)[] }; Returns: {
              "arrival_id": string,"participant_id": string,"wait_expires_at": string
            }[]
                           },
"set_client_feature_active":
{ Args: { "p_client_id": string,"p_feature_code": string,"p_is_active": boolean }; Returns: undefined
                           },
"set_client_module_active":
{ Args: { "p_client_id": string,"p_is_active": boolean,"p_module_code": string }; Returns: undefined
                           },
"visitor_autofill":
{ Args: { "p_email": string }; Returns: {
              "company_name": string,"first_name": string,"last_name": string,"phone": string,"preferred_language": string
            }[]
                           },
"visitor_site_effective_settings":
{ Args: { "p_site_id": string }; Returns: {
              "auto_checkout_time": string,"client_id": string,"host_wait_minutes": number,"number_retention_months": number,"office_walk_ins_allowed": boolean,"retention_months": number,"site_id": string,"working_hours_end": string,"working_hours_start": string
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
