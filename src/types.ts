// Core domain types for the LIST e-Ticketing System

export type Role = 'admin' | 'technician' | 'user' | 'viewer';
export type TicketStatus = 'Submitted' | 'Open' | 'Assigned' | 'In Progress' | 'Pending' | 'Resolved' | 'Awaiting Confirmation' | 'Closed';
export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TeamSpecialization = 'Hardware' | 'Software' | 'Network' | 'Security' | 'General';
export type PeriodType = 'weekly' | 'biweekly' | 'monthly';

export interface Department { id: string; name: string; }
export interface Division { id: string; name: string; department_id: string; }
export interface Unit { id: string; name: string; division_id: string; }

export interface Team {
  id: string;
  name: string;
  specialization: TeamSpecialization;
  description?: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  user_id: string;
  role: 'Member' | 'Lead';
}

export interface Profile {
  id: string;
  first_name: string;
  middle_name?: string;
  last_name: string;
  email: string;
  phone?: string;
  role: Role;
  is_active: boolean;
  must_change_password: boolean;
  department_id?: string;
  division_id?: string;
  unit_id?: string;
  team_ids?: string[];
  is_team_lead?: boolean;
  led_team_ids?: string[];
  created_at?: string;
  updated_at?: string;
}

/** One team's participation in a case type — ordered, with point allocation */
export interface CaseTypeTeamAssignment {
  team_id: string;
  /** Fraction of base points allocated to this team (all must sum to 100) */
  allocation_pct: number;
  /** 1 = main/initiator team; higher numbers = sub-teams in sequence */
  order: number;
}

export interface CaseType {
  id: string;
  title: string;
  description?: string;
  category?: string;
  /** Legacy single-team shortcut — set to main team for backward compat */
  team_id?: string;
  /** Multi-team ordered pipeline with per-team point allocation */
  team_assignments?: CaseTypeTeamAssignment[];
  priority: TicketPriority;
  sla_assign_hours?: number;
  sla_resolution_hours?: number;
}

/** One team's stage in a ticket's pipeline */
export interface TicketPipelineStep {
  team_id: string;
  allocation_pct: number;
  order: number;
  status: 'pending' | 'active' | 'completed';
  assigned_to?: string;
  started_at?: string;
  completed_at?: string;
  handoff_notes?: string;
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  created_by: string;
  assigned_to?: string;
  team_id?: string;
  case_type_id?: string;
  image_urls?: string[];
  created_at: string;
  updated_at: string;
  /** Set when status is 'Pending' - ISO timestamp when pending started */
  pending_at?: string;
  /** Accumulated ms spent pending across all pending sessions */
  pending_total_ms?: number;
  /** Reason provided when setting ticket to Pending */
  pending_reason?: string;
  /** True when the Service Desk Agent auto-assigned on submission */
  auto_assigned?: boolean;
  /** Multi-team pipeline steps (built from case type's team_assignments) */
  pipeline?: TicketPipelineStep[];
  /** 0-based index of the currently active pipeline step */
  pipeline_step?: number;
}

export interface TicketComment {
  id: string;
  ticket_id: string;
  user_id: string;
  content: string;
  is_system: boolean;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  ticket_id?: string;
  type: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface KnowledgeEntry {
  id: string;
  question: string;
  answer: string;
  category?: string;
  source: 'manual' | 'chat' | 'ticket';
  source_id?: string;
  is_approved: boolean;
  created_by: string;
  created_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  created_by: string;
  target_roles: string[];
  created_at: string;
}

export interface SLAPriorityTarget {
  priority: TicketPriority;
  assign_hours: number;
  resolve_hours: number;
}

export interface ScorecardArchive {
  id: string;
  period_type: PeriodType;
  period_start: string;
  technician_id: string;
  team_id: string;
  tickets_resolved: number;
  earned_points: number;
  target_points: number;
  sla_met: number;
  sla_breached: number;
  archived_by: string;
  created_at: string;
}
