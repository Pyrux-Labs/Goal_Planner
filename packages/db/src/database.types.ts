
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "ai_connections": {
                  Row: {
                    "access": string,"client_id": string,"client_name": string | null,"created_at": string,"id": string,"last_used_at": string | null,"revoked_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access"?: string,"client_id": string,"client_name"?: string | null,"created_at"?: string,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "access"?: string,"client_id"?: string,"client_name"?: string | null,"created_at"?: string,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_connections_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_config": {
                  Row: {
                    "description": string | null,"key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "description"?: string | null,"key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"action_id": number,"actor_id": string | null,"actor_kind": string,"after": Json | null,"before": Json | null,"created_at": string,"id": number,"idempotency_key": string | null,"op": string,"reverted_at": string | null,"row_id": string,"table_name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"action_id": number,"actor_id"?: string | null,"actor_kind": string,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: never,"idempotency_key"?: string | null,"op": string,"reverted_at"?: string | null,"row_id": string,"table_name": string,"user_id": string
                  }
                  Update: {
                    "action"?: string,"action_id"?: number,"actor_id"?: string | null,"actor_kind"?: string,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: never,"idempotency_key"?: string | null,"op"?: string,"reverted_at"?: string | null,"row_id"?: string,"table_name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"blocks": {
                  Row: {
                    "blocked_id": string,"blocker_id": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_id": string,"blocker_id"?: string,"created_at"?: string
                  }
                  Update: {
                    "blocked_id"?: string,"blocker_id"?: string,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_blocked_id_fkey"
      columns: ["blocked_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocker_id_fkey"
      columns: ["blocker_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_feeds": {
                  Row: {
                    "created_at": string,"last_used_at": string | null,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"last_used_at"?: string | null,"token_hash": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"last_used_at"?: string | null,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_feeds_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"entries": {
                  Row: {
                    "created_at": string,"id": string,"item_id": string,"note": string | null,"occurrence_date": string,"status": string,"updated_at": string,"user_id": string,"value": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"item_id": string,"note"?: string | null,"occurrence_date": string,"status": string,"updated_at"?: string,"user_id"?: string,"value"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"item_id"?: string,"note"?: string | null,"occurrence_date"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"value"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "entries_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entries_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"friendships": {
                  Row: {
                    "addressee_id": string,"created_at": string,"id": string,"requester_id": string,"responded_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "addressee_id": string,"created_at"?: string,"id"?: string,"requester_id"?: string,"responded_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "addressee_id"?: string,"created_at"?: string,"id"?: string,"requester_id"?: string,"responded_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friendships_addressee_id_fkey"
      columns: ["addressee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "category": string | null,"color": string | null,"created_at": string,"deleted_at": string | null,"description": string | null,"direction": string | null,"end_date": string,"id": string,"metric_item_id": string | null,"start_date": string,"target_value": number | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"color"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"direction"?: string | null,"end_date": string,"id"?: string,"metric_item_id"?: string | null,"start_date": string,"target_value"?: number | null,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "category"?: string | null,"color"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"direction"?: string | null,"end_date"?: string,"id"?: string,"metric_item_id"?: string | null,"start_date"?: string,"target_value"?: number | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_metric_item_id_fkey"
      columns: ["metric_item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"idempotency_keys": {
                  Row: {
                    "created_at": string,"key": string,"request_hash": string,"response": Json | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"key": string,"request_hash": string,"response"?: Json | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"key"?: string,"request_hash"?: string,"response"?: Json | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "idempotency_keys_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invites": {
                  Row: {
                    "created_at": string,"expires_at": string,"id": string,"inviter_id": string,"item_id": string | null,"kind": string,"max_uses": number,"revoked_at": string | null,"token_hash": string,"uses": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"inviter_id"?: string,"item_id"?: string | null,"kind": string,"max_uses"?: number,"revoked_at"?: string | null,"token_hash": string,"uses"?: number
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"inviter_id"?: string,"item_id"?: string | null,"kind"?: string,"max_uses"?: number,"revoked_at"?: string | null,"token_hash"?: string,"uses"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invites_inviter_id_fkey"
      columns: ["inviter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invites_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    }
                  ]
                },"item_exceptions": {
                  Row: {
                    "cancelled": boolean,"created_at": string,"dtstart": string | null,"duration_minutes": number | null,"id": string,"item_id": string,"location": string | null,"notes": string | null,"occurrence_date": string,"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled"?: boolean,"created_at"?: string,"dtstart"?: string | null,"duration_minutes"?: number | null,"id"?: string,"item_id": string,"location"?: string | null,"notes"?: string | null,"occurrence_date": string,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "cancelled"?: boolean,"created_at"?: string,"dtstart"?: string | null,"duration_minutes"?: number | null,"id"?: string,"item_id"?: string,"location"?: string | null,"notes"?: string | null,"occurrence_date"?: string,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_exceptions_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_exceptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"item_members": {
                  Row: {
                    "item_id": string,"joined_at": string,"notify": boolean,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "item_id": string,"joined_at"?: string,"notify"?: boolean,"role"?: string,"user_id": string
                  }
                  Update: {
                    "item_id"?: string,"joined_at"?: string,"notify"?: boolean,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_members_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"items": {
                  Row: {
                    "all_day": boolean,"color": string | null,"created_at": string,"daily_target": number | null,"deleted_at": string | null,"dtstart": string,"duration_minutes": number,"goal_id": string | null,"id": string,"kind": string,"location": string | null,"measure": string,"notes": string | null,"rrule": string | null,"series_end": string | null,"span": unknown,"split_from": string | null,"target_op": string,"title": string,"tzid": string,"unit": string | null,"updated_at": string,"user_id": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"color"?: string | null,"created_at"?: string,"daily_target"?: number | null,"deleted_at"?: string | null,"dtstart": string,"duration_minutes"?: number,"goal_id"?: string | null,"id"?: string,"kind": string,"location"?: string | null,"measure"?: string,"notes"?: string | null,"rrule"?: string | null,"series_end"?: string | null,"span"?: never,"split_from"?: string | null,"target_op"?: string,"title": string,"tzid": string,"unit"?: string | null,"updated_at"?: string,"user_id"?: string,"visibility"?: string
                  }
                  Update: {
                    "all_day"?: boolean,"color"?: string | null,"created_at"?: string,"daily_target"?: number | null,"deleted_at"?: string | null,"dtstart"?: string,"duration_minutes"?: number,"goal_id"?: string | null,"id"?: string,"kind"?: string,"location"?: string | null,"measure"?: string,"notes"?: string | null,"rrule"?: string | null,"series_end"?: string | null,"span"?: never,"split_from"?: string | null,"target_op"?: string,"title"?: string,"tzid"?: string,"unit"?: string | null,"updated_at"?: string,"user_id"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "items_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "items_split_from_fkey"
      columns: ["split_from"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "items_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"id": string,"payload": NonNullable<Json>,"read_at": string | null,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"type": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"personal_tokens": {
                  Row: {
                    "created_at": string,"expires_at": string | null,"id": string,"last_used_at": string | null,"name": string,"prefix": string,"revoked_at": string | null,"scopes": (string)[],"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at"?: string | null,"id"?: string,"last_used_at"?: string | null,"name": string,"prefix": string,"revoked_at"?: string | null,"scopes"?: (string)[],"token_hash": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string | null,"id"?: string,"last_used_at"?: string | null,"name"?: string,"prefix"?: string,"revoked_at"?: string | null,"scopes"?: (string)[],"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "personal_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"default_visibility": string,"display_name": string | null,"id": string,"locale": string,"quiet_end": string,"quiet_start": string,"timezone": string,"updated_at": string,"username": string | null,"week_start": number
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"default_visibility"?: string,"display_name"?: string | null,"id": string,"locale"?: string,"quiet_end"?: string,"quiet_start"?: string,"timezone"?: string,"updated_at"?: string,"username"?: string | null,"week_start"?: number
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"default_visibility"?: string,"display_name"?: string | null,"id"?: string,"locale"?: string,"quiet_end"?: string,"quiet_start"?: string,"timezone"?: string,"updated_at"?: string,"username"?: string | null,"week_start"?: number
                  }
                  Relationships: [
                    
                  ]
                },"purchases": {
                  Row: {
                    "amount": number | null,"created_at": string,"currency": string | null,"id": string,"product": string,"provider": string,"provider_ref": string,"raw": Json | null,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"created_at"?: string,"currency"?: string | null,"id"?: string,"product": string,"provider": string,"provider_ref": string,"raw"?: Json | null,"status": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number | null,"created_at"?: string,"currency"?: string | null,"id"?: string,"product"?: string,"provider"?: string,"provider_ref"?: string,"raw"?: Json | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchases_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "created_at": string,"endpoint": string,"id": string,"keys": Json | null,"kind": string,"last_used_at": string | null,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"endpoint": string,"id"?: string,"keys"?: Json | null,"kind": string,"last_used_at"?: string | null,"user_agent"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"endpoint"?: string,"id"?: string,"keys"?: Json | null,"kind"?: string,"last_used_at"?: string | null,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rate_limits": {
                  Row: {
                    "bucket": string,"tokens": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket": string,"tokens": number,"updated_at"?: string
                  }
                  Update: {
                    "bucket"?: string,"tokens"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reactions": {
                  Row: {
                    "created_at": string,"from_user_id": string,"id": string,"item_id": string,"kind": string,"occurrence_date": string,"to_user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_user_id"?: string,"id"?: string,"item_id": string,"kind"?: string,"occurrence_date": string,"to_user_id": string
                  }
                  Update: {
                    "created_at"?: string,"from_user_id"?: string,"id"?: string,"item_id"?: string,"kind"?: string,"occurrence_date"?: string,"to_user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reactions_from_user_id_fkey"
      columns: ["from_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reactions_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reactions_to_user_id_fkey"
      columns: ["to_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reminder_jobs": {
                  Row: {
                    "fire_at": string,"locked_until": string | null,"occurrence_date": string,"reminder_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fire_at": string,"locked_until"?: string | null,"occurrence_date": string,"reminder_id": string,"user_id": string
                  }
                  Update: {
                    "fire_at"?: string,"locked_until"?: string | null,"occurrence_date"?: string,"reminder_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminder_jobs_reminder_id_fkey"
      columns: ["reminder_id"]
isOneToOne: true
      referencedRelation: "reminders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reminder_jobs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reminders": {
                  Row: {
                    "created_at": string,"id": string,"item_id": string,"offset_minutes": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"item_id": string,"offset_minutes": number,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"item_id"?: string,"offset_minutes"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminders_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reminders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"social_pushes": {
                  Row: {
                    "actor_id": string,"claimed_at": string | null,"created_at": string,"id": string,"item_id": string,"occurrence_date": string,"recipient_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"claimed_at"?: string | null,"created_at"?: string,"id"?: string,"item_id": string,"occurrence_date": string,"recipient_id": string
                  }
                  Update: {
                    "actor_id"?: string,"claimed_at"?: string | null,"created_at"?: string,"id"?: string,"item_id"?: string,"occurrence_date"?: string,"recipient_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "social_pushes_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_pushes_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "social_pushes_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "entitlements": {
                  Row: {
                    "entitlement": string,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "purchases_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_invite":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"api_call":
{ Args: { "p_access": string,"p_actor_id": string,"p_actor_kind": string,"p_args"?: Json,"p_fn": string,"p_idempotency_key"?: string,"p_user": string }; Returns: Json
                           },
"block_user":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"claim_reminder_jobs":
{ Args: { "p_limit"?: number }; Returns: {
              "all_day": boolean,"done": boolean,"fire_at": string,"item_id": string,"kind": string,"locale": string,"location": string,"occurrence_date": string,"reminder_id": string,"start_time": string,"title": string,"user_id": string
            }[]
                           },
"claim_social_pushes":
{ Args: { "p_limit"?: number }; Returns: {
              "actor_name": string,"created_at": string,"id": string,"item_id": string,"item_title": string,"locale": string,"occurrence_date": string,"quiet_end": string,"quiet_start": string,"recipient_id": string,"timezone": string
            }[]
                           },
"complete_item":
{ Args: { "p_done"?: boolean,"p_item_id": string,"p_occurrence": string }; Returns: Json
                           },
"connection_history":
{ Args: { "p_actor_id": string,"p_limit"?: number }; Returns: {
              "action": string,"action_id": number,"created_at": string,"reverted": boolean,"rows": number,"title": string
            }[]
                           },
"create_goal":
{ Args: { "p_goal": Json }; Returns: Json
                           },
"create_item":
{ Args: { "p_item": Json,"p_reminders"?: (number)[] }; Returns: Json
                           },
"create_personal_token":
{ Args: { "p_hash": string,"p_name": string,"p_prefix": string,"p_scope": string }; Returns: string
                           },
"delete_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_goal":
{ Args: { "p_delete_items"?: boolean,"p_id": string }; Returns: Json
                           },
"delete_item":
{ Args: { "p_id": string,"p_occurrence"?: string,"p_scope"?: string }; Returns: Json
                           },
"friend_feed":
{ Args: { "p_before"?: string,"p_limit"?: number }; Returns: {
              "at": string,"avatar_path": string,"display_name": string,"item_id": string,"item_kind": string,"item_title": string,"kudoed": boolean,"kudos": number,"occurrence_date": string,"unit": string,"user_id": string,"username": string,"value": number
            }[]
                           },
"has_entitlement":
{ Args: { "p_entitlement": string }; Returns: boolean
                           },
"invite_preview":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"item_people_list":
{ Args: { "p_item_id": string }; Returns: {
              "avatar_path": string,"display_name": string,"notify": boolean,"role": string,"user_id": string,"username": string
            }[]
                           },
"items_in_range":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "all_day": boolean,
"color": string | null,
"created_at": string,
"daily_target": number | null,
"deleted_at": string | null,
"dtstart": string,
"duration_minutes": number,
"goal_id": string | null,
"id": string,
"kind": string,
"location": string | null,
"measure": string,
"notes": string | null,
"rrule": string | null,
"series_end": string | null,
"span": unknown,
"split_from": string | null,
"target_op": string,
"title": string,
"tzid": string,
"unit": string | null,
"updated_at": string,
"user_id": string,
"visibility": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "items"
        isOneToOne: false
        isSetofReturn: true
      } },
"list_blocked":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"user_id": string,"username": string
            }[]
                           },
"list_friends":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"display_name": string,"friendship_id": string,"relation": string,"since": string,"user_id": string,"username": string
            }[]
                           },
"log_value":
{ Args: { "p_item_id": string,"p_note"?: string,"p_occurrence": string,"p_value": number }; Returns: Json
                           },
"profile_card":
{ Args: { "p_username": string }; Returns: Json
                           },
"rate_limit_take":
{ Args: { "p_bucket": string,"p_capacity": number,"p_period_seconds": number }; Returns: number
                           },
"record_purchase":
{ Args: { "p_amount"?: number,"p_currency"?: string,"p_product": string,"p_provider": string,"p_provider_ref": string,"p_raw"?: Json,"p_status": string,"p_user_id": string }; Returns: string
                           },
"reminders_to_schedule":
{ Args: { "p_limit"?: number }; Returns: {
              "exceptions": Json,"item": Json,"offset_minutes": number,"quiet_end": string,"quiet_start": string,"reminder_id": string,"timezone": string,"user_id": string
            }[]
                           },
"remove_friend":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"respond_friend_request":
{ Args: { "p_accept": boolean,"p_friendship_id": string }; Returns: undefined
                           },
"search_profiles":
{ Args: { "p_query": string }; Returns: {
              "avatar_path": string,"display_name": string,"id": string,"relation": string,"username": string
            }[]
                           },
"send_friend_request":
{ Args: { "p_username": string }; Returns: string
                           },
"set_entry":
{ Args: { "p_item_id": string,"p_note"?: string,"p_occurrence": string,"p_status": string,"p_value"?: number }; Returns: Json
                           },
"share_item":
{ Args: { "p_item_id": string,"p_user_id": string }; Returns: undefined
                           },
"unblock_user":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"undo":
{ Args: { "p_action_id": number }; Returns: Json
                           },
"update_goal":
{ Args: { "p_id": string,"p_patch": Json }; Returns: Json
                           },
"update_item":
{ Args: { "p_id": string,"p_occurrence"?: string,"p_patch": Json,"p_scope"?: string }; Returns: Json
                           },
"upsert_ai_connection":
{ Args: { "p_access": string,"p_client_id": string,"p_client_name": string }; Returns: string
                           },
"username_available":
{ Args: { "p_username": string }; Returns: boolean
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
