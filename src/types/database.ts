/**
 * Types mirroring supabase/migration.sql.
 *
 * These are `type` aliases rather than `interface`s on purpose: supabase-js requires
 * rows to be assignable to Record<string, unknown>, which interfaces are not.
 */

/** Who may see someone's interests. It works both ways. */
export type InterestAudience = 'everyone' | 'friends' | 'nobody'
export type Gender = 'male' | 'female' | 'nonbinary' | 'unspecified'
export type SeekingGender = 'any' | 'male' | 'female' | 'nonbinary'
export type ChatType = 'random' | 'friend_dm'
export type ChatStatus = 'active' | 'ended'
export type FriendshipStatus = 'pending' | 'accepted' | 'declined' | 'canceled' | 'blocked'

/** Canonical public JWK. Private members are rejected by the database and by crypto.ts. */
export type P256PublicJwk = {
  kty: 'EC'
  crv: 'P-256'
  x: string
  y: string
}

/** Emoji to the ids of the users who chose it. Written only by toggle_message_reaction(). */
export type MessageReactions = Record<string, string[]>

export type UserRow = {
  id: string
  identity_pubkey_jwk: P256PublicJwk
  alias: string
  /** Unique. Made by the server and changed only through change_name(). */
  username: string
  avatar_seed: string
  gender: Gender
  seeking_gender: SeekingGender
  region: string
  interests: string[]
  interests_visible_to: InterestAudience
  karma_score: number
  terms_accepted_at: string
  last_seen_at: string
  created_at: string
}
/** Client-writable columns only; karma_score and created_at are server-controlled. */
export type UserInsert = Pick<
  UserRow,
  'id' | 'identity_pubkey_jwk' | 'alias' | 'avatar_seed' | 'gender' | 'seeking_gender'
> &
  Partial<Pick<UserRow, 'region' | 'interests' | 'interests_visible_to' | 'terms_accepted_at' | 'last_seen_at'>>
export type UserUpdate = Partial<UserInsert>
/** The readable columns. The others can be written by their owner, and read by nobody. */
export type VisibleUserRow = Omit<
  UserRow,
  'seeking_gender' | 'region' | 'interests' | 'interests_visible_to' | 'terms_accepted_at'
>

export type MatchQueueRow = {
  user_id: string
  gender: Gender
  seeking_gender: SeekingGender
  region: string
  interests: string[]
  ecdh_pubkey_jwk: P256PublicJwk
  ecdh_signature: string
  karma_score: number
  joined_at: string
}
export type MatchQueueUpdate = Partial<
  Pick<MatchQueueRow, 'gender' | 'seeking_gender' | 'region' | 'interests'>
>

export type ChatRow = {
  id: string
  user_a: string
  user_b: string
  user_a_ecdh_pub: P256PublicJwk
  user_b_ecdh_pub: P256PublicJwk
  user_a_sig: string
  user_b_sig: string
  chat_type: ChatType
  status: ChatStatus
  shared_interests: string[]
  ended_by: string | null
  created_at: string
  last_message_at: string
  ended_at: string | null
}
/** Becoming a friend DM happens only inside accept_friend_request(). */
export type ChatUpdate = Partial<Pick<ChatRow, 'status' | 'ended_by' | 'ended_at'>>

export type MessageRow = {
  id: string
  chat_id: string
  sender_id: string
  seq_num: number
  iv: string
  ciphertext: string
  reactions: MessageReactions
  is_edited: boolean
  is_deleted: boolean
  created_at: string
  updated_at: string
}
/** `id` is required: it is bound into the ciphertext's AAD before the row is inserted. */
export type MessageInsert = Pick<
  MessageRow,
  'id' | 'chat_id' | 'sender_id' | 'seq_num' | 'iv' | 'ciphertext'
>
/** Own messages in an active chat only. The server sets updated_at whatever is sent. */
export type MessageUpdate = Partial<
  Pick<MessageRow, 'iv' | 'ciphertext' | 'is_edited' | 'is_deleted' | 'updated_at'>
>

export type FriendshipRow = {
  id: string
  requester_id: string
  addressee_id: string
  origin_chat_id: string | null
  status: FriendshipStatus
  dm_chat_id: string | null
  streak_count: number
  /** UTC day (YYYY-MM-DD) of the last message that counted, or null before the first. */
  last_streak_day: string | null
  created_at: string
  updated_at: string
}

export type KarmaVoteRow = {
  chat_id: string
  voter_id: string
  created_at: string
}

export type ReportRow = {
  id: string
  reporter_id: string
  reported_id: string
  chat_id: string | null
  reason: string
  created_at: string
}
export type ReportInsert = Pick<ReportRow, 'reporter_id' | 'reported_id' | 'reason'> & {
  chat_id?: string | null
}

export type FindOrEnqueueMatchArgs = {
  p_gender: Gender
  p_seeking: SeekingGender
  p_region: string
  p_interests: string[]
  p_ecdh_pub: P256PublicJwk
  p_ecdh_sig: string
  p_allow_global_fallback?: boolean
}

type QueuedMatchResult = {
  matched_chat_id: null
  is_queued: true
  is_resumed: false
  partner_id: null
  partner_alias: null
  partner_avatar_seed: null
  partner_identity_pubkey_jwk: null
  partner_ecdh_pubkey_jwk: null
  partner_ecdh_signature: null
  matched_interests: string[]
}
type MatchedResult = {
  matched_chat_id: string
  is_queued: false
  is_resumed: boolean
  partner_id: string
  partner_alias: string
  partner_avatar_seed: string
  partner_identity_pubkey_jwk: P256PublicJwk
  partner_ecdh_pubkey_jwk: P256PublicJwk
  partner_ecdh_signature: string
  matched_interests: string[]
}
/** Discriminated on `is_queued`. The RPC always returns exactly one row. */
export type FindOrEnqueueMatchResult = QueuedMatchResult | MatchedResult

export type ToggleReactionArgs = { p_message_id: string; p_emoji: string }
export type ToggleReactionResult = Pick<MessageRow, 'reactions' | 'updated_at'>

/** Totals only. `my_choice` is 0, 1, or null before this user's vote. */
export type DailyPollTotals = {
  option_a_count: number
  option_b_count: number
  my_choice: number | null
}

export type TrendingInterest = {
  interest: string
  active_count: number
}

type Table<Row, Insert, Update> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      users: Table<UserRow, UserInsert, UserUpdate>
      /** Insert is `never`: rows are created only by find_or_enqueue_match. */
      match_queue: Table<MatchQueueRow, never, MatchQueueUpdate>
      /** Insert is `never`: chats are created only by find_or_enqueue_match. */
      chats: Table<ChatRow, never, ChatUpdate>
      messages: Table<MessageRow, MessageInsert, MessageUpdate>
      /** Read only: every change goes through the RPCs below. */
      friendships: Table<FriendshipRow, never, never>
      /** Own votes only. Written by give_chat_karma. */
      chat_karma_votes: Table<KarmaVoteRow, never, never>
      /** Update is `never`: reports are immutable once filed. */
      reports: Table<ReportRow, ReportInsert, never>
    }
    Views: Record<never, never>
    Functions: {
      find_or_enqueue_match: {
        Args: FindOrEnqueueMatchArgs
        Returns: FindOrEnqueueMatchResult[]
      }
      toggle_message_reaction: {
        Args: ToggleReactionArgs
        Returns: ToggleReactionResult[]
      }
      accept_friend_request: { Args: { p_friendship_id: string }; Returns: string }
      send_friend_request: { Args: { p_chat_id: string }; Returns: FriendshipRow[] }
      decline_friend_request: { Args: { p_friendship_id: string }; Returns: undefined }
      cancel_friend_request: { Args: { p_friendship_id: string }; Returns: undefined }
      remove_friend: { Args: { p_friendship_id: string }; Returns: undefined }
      block_user_and_end_chat: {
        Args: { p_target_user_id: string; p_chat_id?: string | null }
        Returns: undefined
      }
      get_profile: { Args: { p_user_id: string }; Returns: unknown }
      get_my_premium: { Args: Record<PropertyKey, never>; Returns: unknown }
      claim_invite: { Args: { p_code: string }; Returns: boolean }
      get_push_key: { Args: Record<PropertyKey, never>; Returns: string | null }
      save_push_subscription: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string }
        Returns: undefined
      }
      forget_push_subscription: { Args: { p_endpoint: string }; Returns: undefined }
      get_my_standing: { Args: Record<PropertyKey, never>; Returns: unknown }
      start_human_check: { Args: Record<PropertyKey, never>; Returns: unknown }
      finish_human_check: { Args: { p_picks: number[]; p_solution: string }; Returns: boolean }
      change_name: { Args: { p_alias: string; p_username: string }; Returns: unknown }
      record_link_attempt: { Args: Record<PropertyKey, never>; Returns: unknown }
      avoid_person: { Args: { p_chat_id: string }; Returns: undefined }
      give_chat_karma: { Args: { p_chat_id: string }; Returns: boolean }
      get_daily_poll: { Args: { p_poll_date: string }; Returns: DailyPollTotals[] }
      vote_daily_poll: { Args: { p_poll_date: string; p_choice: number }; Returns: DailyPollTotals[] }
      get_trending_interests: {
        Args: Record<PropertyKey, never>
        Returns: TrendingInterest[]
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
