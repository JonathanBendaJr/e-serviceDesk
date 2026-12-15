import type {
  Profile, Department, Division, Unit, Team, TeamMember,
  CaseType, CaseTypeTeamAssignment, Ticket, TicketComment, Notification, KnowledgeEntry,
  SLAPriorityTarget, ScorecardArchive
} from '../types'

// â”€â”€ Departments / Divisions / Units â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const departments: Department[] = [
  { id: 'd1', name: 'Finance & Administration' },
  { id: 'd2', name: 'Revenue Operations' },
  { id: 'd3', name: 'Information Technology' },
  { id: 'd4', name: 'Audit & Compliance' },
]

export const divisions: Division[] = [
  { id: 'dv1', name: 'Accounting', department_id: 'd1' },
  { id: 'dv2', name: 'HR & Payroll', department_id: 'd1' },
  { id: 'dv3', name: 'Collections', department_id: 'd2' },
  { id: 'dv4', name: 'MISD', department_id: 'd3' },
  { id: 'dv5', name: 'Internal Audit', department_id: 'd4' },
]

export const units: Unit[] = [
  { id: 'u1', name: 'General Ledger', division_id: 'dv1' },
  { id: 'u2', name: 'Payroll Processing', division_id: 'dv2' },
  { id: 'u3', name: 'Tax Collections', division_id: 'dv3' },
  { id: 'u4', name: 'Helpdesk', division_id: 'dv4' },
  { id: 'u5', name: 'Compliance Review', division_id: 'dv5' },
]

// â”€â”€ Teams â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const teams: Team[] = [
  { id: 't1', name: 'Hardware Support', specialization: 'Hardware', description: 'Physical device repairs and setup' },
  { id: 't2', name: 'Software Support', specialization: 'Software', description: 'Application and OS support' },
  { id: 't3', name: 'Network Support', specialization: 'Network', description: 'Network connectivity and infra' },
  { id: 't4', name: 'Security Team', specialization: 'Security', description: 'Cybersecurity and access' },
]

// â”€â”€ Users / Profiles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const profiles: Profile[] = [
  {
    id: 'u-admin', first_name: 'Super', last_name: 'Admin', email: 'admin@list-lib.com',
    role: 'admin', is_active: true, must_change_password: false,
    department_id: 'd3', division_id: 'dv4', unit_id: 'u4',
  },
  {
    id: 'u-lead1', first_name: 'James', last_name: 'Kollie', email: 'j.kollie@list-lib.com',
    role: 'technician', is_active: true, must_change_password: false,
    department_id: 'd3', division_id: 'dv4',
    team_ids: ['t1'], is_team_lead: true, led_team_ids: ['t1'],
  },
  {
    id: 'u-tech1', first_name: 'Mary', last_name: 'Johnson', email: 'm.johnson@list-lib.com',
    role: 'technician', is_active: true, must_change_password: false,
    department_id: 'd3', division_id: 'dv4',
    team_ids: ['t1'], is_team_lead: false,
  },
  {
    id: 'u-tech2', first_name: 'David', last_name: 'Brown', email: 'd.brown@list-lib.com',
    role: 'technician', is_active: true, must_change_password: false,
    department_id: 'd3', division_id: 'dv4',
    team_ids: ['t2'], is_team_lead: false,
  },
  {
    id: 'u-tech3', first_name: 'Alice', last_name: 'Cooper', email: 'a.cooper@list-lib.com',
    role: 'technician', is_active: true, must_change_password: false,
    department_id: 'd3', division_id: 'dv4',
    team_ids: ['t2'], is_team_lead: false,
  },
  {
    id: 'u-user1', first_name: 'Samuel', last_name: 'Weah', email: 's.weah@list-lib.com',
    role: 'user', is_active: true, must_change_password: false,
    department_id: 'd1', division_id: 'dv1', unit_id: 'u1', phone: '+231880001234',
  },
  {
    id: 'u-user2', first_name: 'Grace', last_name: 'Sirleaf', email: 'g.sirleaf@list-lib.com',
    role: 'user', is_active: true, must_change_password: false,
    department_id: 'd2', division_id: 'dv3',
  },
  {
    id: 'u-viewer', first_name: 'Robert', last_name: 'Tubman', email: 'r.tubman@list-lib.com',
    role: 'viewer', is_active: true, must_change_password: false,
    department_id: 'd4', division_id: 'dv5',
  },
  {
    id: 'u-lead2', first_name: 'Patricia', last_name: 'Sumo', email: 'p.sumo@list-lib.com',
    role: 'technician', is_active: true, must_change_password: false,
    department_id: 'd3', division_id: 'dv4',
    team_ids: ['t3'], is_team_lead: true, led_team_ids: ['t3'],
  },
  {
    id: 'u-tech4', first_name: 'Eric', last_name: 'Nimely', email: 'e.nimely@list-lib.com',
    role: 'technician', is_active: true, must_change_password: false,
    department_id: 'd3', division_id: 'dv4',
    team_ids: ['t3'], is_team_lead: false,
  },
  {
    id: 'u-tech5', first_name: 'Henry', last_name: 'Dahn', email: 'h.dahn@list-lib.com',
    role: 'technician', is_active: true, must_change_password: false,
    department_id: 'd3', division_id: 'dv4',
    team_ids: ['t4'], is_team_lead: false,
  },
]

export const teamMembers: TeamMember[] = [
  { id: 'tm1', team_id: 't1', user_id: 'u-lead1', role: 'Lead' },
  { id: 'tm2', team_id: 't1', user_id: 'u-tech1', role: 'Member' },
  { id: 'tm3', team_id: 't2', user_id: 'u-tech2', role: 'Member' },
  { id: 'tm4', team_id: 't2', user_id: 'u-tech3', role: 'Member' },
  { id: 'tm5', team_id: 't3', user_id: 'u-lead2', role: 'Lead' },
  { id: 'tm6', team_id: 't3', user_id: 'u-tech4', role: 'Member' },
  { id: 'tm7', team_id: 't4', user_id: 'u-tech5', role: 'Member' },
]

// â”€â”€ Case Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function single(team_id: string, pct = 100): CaseTypeTeamAssignment[] {
  return [{ team_id, allocation_pct: pct, order: 1 }]
}
function multi(...steps: [string, number][]): CaseTypeTeamAssignment[] {
  return steps.map(([tid, pct], i) => ({ team_id: tid, allocation_pct: pct, order: i + 1 }))
}

export const caseTypes: CaseType[] = [
  // Single-team case types
  { id: 'ct1', title: 'Hardware Repair',       category: 'Hardware', team_id: 't1', team_assignments: single('t1'),       priority: 'High',   sla_assign_hours: 4,  sla_resolution_hours: 24 },
  { id: 'ct2', title: 'Software Installation', category: 'Software', team_id: 't2', team_assignments: single('t2'),       priority: 'Medium', sla_assign_hours: 8,  sla_resolution_hours: 48 },
  { id: 'ct3', title: 'Network Connectivity',  category: 'Network',  team_id: 't3', team_assignments: single('t3'),       priority: 'High',   sla_assign_hours: 2,  sla_resolution_hours: 8  },
  { id: 'ct4', title: 'Password Reset',        category: 'Account',  team_id: 't2', team_assignments: single('t2'),       priority: 'Low',    sla_assign_hours: 1,  sla_resolution_hours: 4  },
  { id: 'ct5', title: 'Email Configuration',   category: 'Account',  team_id: 't2', team_assignments: single('t2'),       priority: 'Medium', sla_assign_hours: 4,  sla_resolution_hours: 24 },
  { id: 'ct6', title: 'Printer Issue',         category: 'Hardware', team_id: 't1', team_assignments: single('t1'),       priority: 'Medium', sla_assign_hours: 4,  sla_resolution_hours: 24 },
  { id: 'ct7', title: 'VPN Access',            category: 'Network',  team_id: 't3', team_assignments: single('t3'),       priority: 'Medium', sla_assign_hours: 4,  sla_resolution_hours: 16 },
  // Multi-team case type: Hardware team (60%) procures / fixes hardware, then Software team (40%) configures OS/apps
  { id: 'ct9', title: 'Workstation Setup',     category: 'Hardware', team_id: 't1', team_assignments: multi(['t1', 60], ['t2', 40]), priority: 'High', sla_assign_hours: 2, sla_resolution_hours: 48 },
  // Multi-team: Network (50%) sets up infrastructure, then Security team (50%) hardens it
  { id: 'ct10', title: 'Network Infrastructure & Security', category: 'Network', team_id: 't3', team_assignments: multi(['t3', 50], ['t4', 50]), priority: 'Critical', sla_assign_hours: 1, sla_resolution_hours: 24 },
  // No team — manual admin assignment
  { id: 'ct8', title: 'Other IT Issue', category: 'General', priority: 'Medium' },
]

function daysAgo(n: number, h = 0) {
  const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h); return d.toISOString()
}

// â”€â”€ Tickets â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const tickets: Ticket[] = [
  {
    id: 'tk1', title: 'Hardware Repair', description: 'My laptop screen is cracked and I cannot use it properly. The display flickers constantly making work impossible.',
    status: 'Assigned', priority: 'High', created_by: 'u-user1', assigned_to: 'u-tech1',
    team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(5), updated_at: daysAgo(4),
  },
  {
    id: 'tk2', title: 'Software Installation', description: 'Please install Microsoft Office 365 on my new workstation. I need Word, Excel and Outlook for daily work.',
    status: 'In Progress', priority: 'Medium', created_by: 'u-user2', assigned_to: 'u-tech2',
    team_id: 't2', case_type_id: 'ct2', created_at: daysAgo(3), updated_at: daysAgo(1),
  },
  {
    id: 'tk3', title: 'Network Connectivity', description: 'I cannot connect to the internal network from my workstation. The ethernet cable is plugged in but no connection.',
    status: 'Open', priority: 'High', created_by: 'u-user1',
    team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(1), updated_at: daysAgo(1),
  },
  {
    id: 'tk4', title: 'Password Reset', description: 'I forgot my domain password and cannot log into the system. Please reset it urgently.',
    status: 'Resolved', priority: 'Low', created_by: 'u-user2', assigned_to: 'u-tech2',
    team_id: 't2', case_type_id: 'ct4', created_at: daysAgo(10), updated_at: daysAgo(9),
  },
  {
    id: 'tk5', title: 'Email Configuration', description: 'My Outlook is not syncing emails from the server. I have not received any emails in 2 days.',
    status: 'Closed', priority: 'Medium', created_by: 'u-user1', assigned_to: 'u-tech2',
    team_id: 't2', case_type_id: 'ct5', created_at: daysAgo(15), updated_at: daysAgo(12),
  },
  {
    id: 'tk6', title: 'Printer Issue', description: 'The shared printer on Floor 2 is not responding. Multiple staff cannot print their documents.',
    status: 'Open', priority: 'Medium', created_by: 'u-user2',
    team_id: 't1', case_type_id: 'ct6', created_at: daysAgo(2), updated_at: daysAgo(2),
  },
  {
    id: 'tk7', title: 'Hardware Repair', description: 'Desktop computer will not boot. Shows a black screen with a blinking cursor after the BIOS screen.',
    status: 'Assigned', priority: 'Critical', created_by: 'u-user1', assigned_to: 'u-lead1',
    team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(0, 9), updated_at: daysAgo(0, 10),
  },
  {
    id: 'tk8', title: 'VPN Access', description: 'I need VPN access to work remotely. Please configure my credentials for the LIST VPN gateway.',
    status: 'In Progress', priority: 'Medium', created_by: 'u-user2', assigned_to: 'u-tech2',
    team_id: 't2', case_type_id: 'ct7', created_at: daysAgo(4), updated_at: daysAgo(3),
  },
  // ── Week 1 (1–7 days ago) ───────────────────────────────────────────────
  { id: 'tk9',  title: 'Keyboard Not Responding',   description: 'USB keyboard stopped working on all ports.', status: 'Closed',      priority: 'Low',      created_by: 'u-user1', assigned_to: 'u-tech1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(7),  updated_at: daysAgo(6, 10) },
  { id: 'tk10', title: 'Office Suite Crashing',      description: 'Word crashes when opening large files.',    status: 'Closed',      priority: 'Medium',   created_by: 'u-user2', assigned_to: 'u-tech3',  team_id: 't2', case_type_id: 'ct2', created_at: daysAgo(6),  updated_at: daysAgo(5, 14) },
  { id: 'tk11', title: 'Firewall Access Issue',      description: 'Cannot reach internal services via firewall.', status: 'In Progress', priority: 'High',   created_by: 'u-user1', assigned_to: 'u-lead2',  team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(5),  updated_at: daysAgo(5)     },
  { id: 'tk12', title: 'Ransomware Alert',           description: 'Antivirus flagged ransomware on workstation.', status: 'Assigned',  priority: 'Critical', created_by: 'u-user2', assigned_to: 'u-tech5',  team_id: 't4', case_type_id: 'ct8', created_at: daysAgo(3),  updated_at: daysAgo(3)     },
  { id: 'tk13', title: 'Email Password Expired',     description: 'Cannot login — email password expired.',    status: 'Closed',      priority: 'Low',      created_by: 'u-user1', assigned_to: 'u-tech2',  team_id: 't2', case_type_id: 'ct4', created_at: daysAgo(7, 8), updated_at: daysAgo(7, 10) },
  { id: 'tk14', title: 'Monitor No Signal',          description: 'External monitor shows no signal after restart.', status: 'Closed', priority: 'High',    created_by: 'u-user2', assigned_to: 'u-lead1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(6, 8), updated_at: daysAgo(5, 8)  },
  { id: 'tk15', title: 'Network Drive Unmapped',     description: 'Shared drive disconnects after Windows update.', status: 'Pending', priority: 'Medium',  created_by: 'u-user1', assigned_to: 'u-tech4',  team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(4),  updated_at: daysAgo(3), pending_at: daysAgo(3), pending_reason: 'Waiting for network team confirmation' },
  // ── Week 2 (8–14 days ago) ──────────────────────────────────────────────
  { id: 'tk16', title: 'Projector Not Working',      description: 'Conference room projector fails to display.', status: 'Closed',    priority: 'High',     created_by: 'u-user2', assigned_to: 'u-tech1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(14, 8), updated_at: daysAgo(13, 9)  },
  { id: 'tk17', title: 'Outlook Sync Error',         description: 'Outlook not syncing calendar events.',        status: 'Closed',    priority: 'Medium',   created_by: 'u-user1', assigned_to: 'u-tech2',  team_id: 't2', case_type_id: 'ct5', created_at: daysAgo(13, 8), updated_at: daysAgo(12, 11) },
  { id: 'tk18', title: 'Data Breach Attempt',        description: 'Suspicious login attempts from unknown IP.', status: 'Closed',     priority: 'Critical', created_by: 'u-user2', assigned_to: 'u-tech5',  team_id: 't4', case_type_id: 'ct8', created_at: daysAgo(12, 8), updated_at: daysAgo(12, 15) },
  { id: 'tk19', title: 'Wireless Connection Drops',  description: 'WiFi drops every 20 minutes on Floor 3.',   status: 'Closed',    priority: 'Medium',   created_by: 'u-user1', assigned_to: 'u-lead2',  team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(11, 8), updated_at: daysAgo(10, 9)  },
  { id: 'tk20', title: 'Software License Renewal',   description: 'Adobe license expired on 5 machines.',      status: 'Closed',    priority: 'High',     created_by: 'u-user2', assigned_to: 'u-tech3',  team_id: 't2', case_type_id: 'ct2', created_at: daysAgo(10, 8), updated_at: daysAgo(8, 8)   },
  { id: 'tk21', title: 'Printer Offline',            description: 'HP printer on Floor 1 showing offline.',    status: 'Closed',    priority: 'Medium',   created_by: 'u-user1', assigned_to: 'u-lead1',  team_id: 't1', case_type_id: 'ct6', created_at: daysAgo(9, 8),  updated_at: daysAgo(9, 11)  },
  { id: 'tk22', title: 'VPN Certificate Expired',    description: 'VPN cert expired, staff cannot connect.',   status: 'Closed',    priority: 'High',     created_by: 'u-user2', assigned_to: 'u-tech4',  team_id: 't3', case_type_id: 'ct7', created_at: daysAgo(8, 8),  updated_at: daysAgo(8, 14)  },
  // ── Weeks 3–4 / Month-1 (15–30 days ago) ───────────────────────────────
  { id: 'tk23', title: 'Server Room Overheating',    description: 'Temperature sensors in server room critical.', status: 'Closed',  priority: 'Critical', created_by: 'u-user1', assigned_to: 'u-tech5',  team_id: 't4', case_type_id: 'ct8', created_at: daysAgo(28, 8), updated_at: daysAgo(28, 15) },
  { id: 'tk24', title: 'Workstation RAM Failure',    description: 'PC crashing with memory dump errors.',      status: 'Closed',    priority: 'High',     created_by: 'u-user2', assigned_to: 'u-tech1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(27, 8), updated_at: daysAgo(26, 9)  },
  { id: 'tk25', title: 'Email Configuration',        description: 'New staff mailbox needs configuration.',    status: 'Closed',    priority: 'Medium',   created_by: 'u-user1', assigned_to: 'u-tech2',  team_id: 't2', case_type_id: 'ct5', created_at: daysAgo(25, 8), updated_at: daysAgo(24, 10) },
  { id: 'tk26', title: 'Network Switch Down',        description: 'Floor 2 switch is down, 10 users affected.', status: 'Closed',  priority: 'Critical', created_by: 'u-user2', assigned_to: 'u-lead2',  team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(24, 8), updated_at: daysAgo(24, 14) },
  { id: 'tk27', title: 'Laptop Hard Disk Failure',   description: 'Hard disk errors, data at risk.',           status: 'Closed',    priority: 'High',     created_by: 'u-user1', assigned_to: 'u-lead1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(22, 8), updated_at: daysAgo(20, 9)  },
  { id: 'tk28', title: 'Password Policy Enforcement', description: 'Force password reset after policy update.', status: 'Closed',  priority: 'Low',      created_by: 'u-user2', assigned_to: 'u-tech3',  team_id: 't2', case_type_id: 'ct4', created_at: daysAgo(20, 8), updated_at: daysAgo(19, 11) },
  { id: 'tk29', title: 'Remote Desktop Issues',      description: 'RDP connection timing out for remote staff.', status: 'Closed', priority: 'Medium',   created_by: 'u-user1', assigned_to: 'u-tech4',  team_id: 't3', case_type_id: 'ct7', created_at: daysAgo(18, 8), updated_at: daysAgo(17, 9)  },
  { id: 'tk30', title: 'UPS Battery Replacement',    description: 'UPS beeping — battery needs replacement.',  status: 'Closed',    priority: 'Medium',   created_by: 'u-user2', assigned_to: 'u-tech1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(16, 8), updated_at: daysAgo(15, 10) },
  { id: 'tk31', title: 'Teams App Not Loading',      description: 'Microsoft Teams stuck on loading screen.', status: 'Closed',     priority: 'Low',      created_by: 'u-user1', assigned_to: 'u-tech2',  team_id: 't2', case_type_id: 'ct2', created_at: daysAgo(15, 8), updated_at: daysAgo(15, 11) },
  { id: 'tk32', title: 'Phishing Email Reported',    description: 'Staff reported suspicious phishing link.',  status: 'Resolved',  priority: 'High',     created_by: 'u-user2', assigned_to: 'u-tech5',  team_id: 't4', case_type_id: 'ct8', created_at: daysAgo(20, 8), updated_at: daysAgo(19, 10) },
  // ── Month 2 (31–60 days ago) ────────────────────────────────────────────
  { id: 'tk33', title: 'Active Directory Sync',      description: 'AD sync failing — user accounts not updating.', status: 'Closed', priority: 'Critical', created_by: 'u-user1', assigned_to: 'u-tech5', team_id: 't4', case_type_id: 'ct8', created_at: daysAgo(58, 8), updated_at: daysAgo(58, 14) },
  { id: 'tk34', title: 'Fiber Cable Cut',            description: 'Underground fiber cut, building connectivity lost.', status: 'Closed', priority: 'Critical', created_by: 'u-user2', assigned_to: 'u-lead2', team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(55, 8), updated_at: daysAgo(53, 9) },
  { id: 'tk35', title: 'Antivirus Deployment',       description: 'Roll out new antivirus to 30 workstations.',  status: 'Closed',  priority: 'Medium',   created_by: 'u-user1', assigned_to: 'u-tech2',  team_id: 't2', case_type_id: 'ct2', created_at: daysAgo(52, 8), updated_at: daysAgo(50, 10) },
  { id: 'tk36', title: 'USB Drive Policy Block',     description: 'USB drives now blocked by policy update.',    status: 'Closed',  priority: 'Low',      created_by: 'u-user2', assigned_to: 'u-tech5',  team_id: 't4', case_type_id: 'ct8', created_at: daysAgo(50, 8), updated_at: daysAgo(48, 11) },
  { id: 'tk37', title: 'CPU Fan Replacement',        description: 'Noisy fan causing thermal throttle.',         status: 'Closed',  priority: 'High',     created_by: 'u-user1', assigned_to: 'u-tech1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(47, 8), updated_at: daysAgo(46, 9)  },
  { id: 'tk38', title: 'DHCP Lease Exhausted',       description: 'DHCP pool full, new devices cannot connect.', status: 'Closed', priority: 'High',     created_by: 'u-user2', assigned_to: 'u-tech4',  team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(45, 8), updated_at: daysAgo(44, 9)  },
  { id: 'tk39', title: 'SQL Server Crash',           description: 'Database server crashed unexpectedly.',       status: 'Closed',  priority: 'Critical', created_by: 'u-user1', assigned_to: 'u-tech3',  team_id: 't2', case_type_id: 'ct8', created_at: daysAgo(42, 8), updated_at: daysAgo(42, 16) },
  { id: 'tk40', title: 'Desk Phone Replacement',     description: 'IP phone not registering with PABX.',        status: 'Closed',  priority: 'Low',      created_by: 'u-user2', assigned_to: 'u-lead1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(40, 8), updated_at: daysAgo(39, 10) },
  { id: 'tk41', title: 'VPN Two-Factor Setup',       description: 'Configure 2FA for VPN access for 15 users.', status: 'Closed', priority: 'High',     created_by: 'u-user1', assigned_to: 'u-tech5',  team_id: 't4', case_type_id: 'ct7', created_at: daysAgo(37, 8), updated_at: daysAgo(36, 9)  },
  { id: 'tk42', title: 'Bandwidth Throttling',       description: 'Internet speed slow during business hours.',  status: 'Closed',  priority: 'Medium',   created_by: 'u-user2', assigned_to: 'u-lead2',  team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(35, 8), updated_at: daysAgo(34, 9)  },
  // ── Month 3 (61–90 days ago) ────────────────────────────────────────────
  { id: 'tk43', title: 'Server Disk Full',           description: 'File server disk at 99%, blocking file saves.', status: 'Closed', priority: 'Critical', created_by: 'u-user1', assigned_to: 'u-tech5', team_id: 't4', case_type_id: 'ct8', created_at: daysAgo(88, 8), updated_at: daysAgo(88, 14) },
  { id: 'tk44', title: 'Windows Update Loop',        description: 'PC stuck in Windows Update restart loop.',    status: 'Closed',  priority: 'Medium',   created_by: 'u-user2', assigned_to: 'u-tech2',  team_id: 't2', case_type_id: 'ct2', created_at: daysAgo(85, 8), updated_at: daysAgo(84, 10) },
  { id: 'tk45', title: 'Firewall Rules Update',      description: 'New firewall rules required for new system.', status: 'Closed',  priority: 'High',     created_by: 'u-user1', assigned_to: 'u-lead2',  team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(82, 8), updated_at: daysAgo(81, 9)  },
  { id: 'tk46', title: 'Biometric Scanner Failure',  description: 'Biometric door scanner not reading cards.',   status: 'Closed',  priority: 'High',     created_by: 'u-user2', assigned_to: 'u-tech5',  team_id: 't4', case_type_id: 'ct8', created_at: daysAgo(80, 8), updated_at: daysAgo(79, 9)  },
  { id: 'tk47', title: 'Software Deployment',        description: 'Deploy ERP update to 25 workstations.',       status: 'Closed',  priority: 'Medium',   created_by: 'u-user1', assigned_to: 'u-tech3',  team_id: 't2', case_type_id: 'ct2', created_at: daysAgo(78, 8), updated_at: daysAgo(76, 10) },
  { id: 'tk48', title: 'Email Server Migration',     description: 'Migrate mailboxes to new Exchange server.',   status: 'Closed',  priority: 'High',     created_by: 'u-user2', assigned_to: 'u-lead1',  team_id: 't1', case_type_id: 'ct5', created_at: daysAgo(75, 8), updated_at: daysAgo(74, 11) },
  { id: 'tk49', title: 'Switch Port Failure',        description: 'Network switch port 14 dead, 2 users down.',  status: 'Closed',  priority: 'High',     created_by: 'u-user1', assigned_to: 'u-tech4',  team_id: 't3', case_type_id: 'ct3', created_at: daysAgo(72, 8), updated_at: daysAgo(72, 14) },
  { id: 'tk50', title: 'Password Manager Setup',     description: 'Configure org-wide password manager tool.',   status: 'Closed',  priority: 'Medium',   created_by: 'u-user2', assigned_to: 'u-tech2',  team_id: 't2', case_type_id: 'ct4', created_at: daysAgo(70, 8), updated_at: daysAgo(69, 10) },
  { id: 'tk51', title: 'Laptop Screen Replacement',  description: 'Cracked screen — laptop unusable.',           status: 'Closed',  priority: 'High',     created_by: 'u-user1', assigned_to: 'u-tech1',  team_id: 't1', case_type_id: 'ct1', created_at: daysAgo(67, 8), updated_at: daysAgo(66, 9)  },
]

// â”€â”€ Comments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const comments: TicketComment[] = [
  { id: 'c1', ticket_id: 'tk1', user_id: 'u-tech1', content: 'I have reviewed the laptop. The screen needs to be replaced. Part has been ordered and should arrive in 2 days.', is_system: false, created_at: daysAgo(4) },
  { id: 'c2', ticket_id: 'tk1', user_id: 'u-user1', content: 'Thank you for the update. Looking forward to the fix.', is_system: false, created_at: daysAgo(3, 14) },
  { id: 'c3', ticket_id: 'tk2', user_id: 'u-tech2', content: 'Installation started. Office 365 is downloading now.', is_system: false, created_at: daysAgo(1) },
  { id: 'c4', ticket_id: 'tk4', user_id: 'u-tech2', content: 'Password has been reset. Please check your email for the temporary password and change it immediately after login.', is_system: false, created_at: daysAgo(9) },
  { id: 'c5', ticket_id: 'tk5', user_id: 'u-tech2', content: 'Outlook has been reconfigured and email sync is now working. Issue was an expired authentication token.', is_system: false, created_at: daysAgo(12) },
]

// â”€â”€ Notifications â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const notifications: Notification[] = [
  { id: 'n1', user_id: 'u-user1', ticket_id: 'tk1', type: 'ticket_assigned', message: 'Your ticket "Hardware Repair" has been assigned to Mary Johnson.', is_read: false, created_at: daysAgo(4) },
  { id: 'n2', user_id: 'u-user1', ticket_id: 'tk3', type: 'ticket_created', message: 'Your ticket "Network Connectivity" has been received.', is_read: false, created_at: daysAgo(1) },
  { id: 'n3', user_id: 'u-tech1', ticket_id: 'tk1', type: 'ticket_assigned', message: 'You have been assigned ticket "Hardware Repair".', is_read: true, created_at: daysAgo(4) },
  { id: 'n4', user_id: 'u-tech2', ticket_id: 'tk2', type: 'ticket_assigned', message: 'You have been assigned ticket "Software Installation".', is_read: true, created_at: daysAgo(3) },
  { id: 'n5', user_id: 'u-admin', ticket_id: 'tk6', type: 'ticket_created', message: 'New ticket "Printer Issue" submitted by Grace Sirleaf.', is_read: false, created_at: daysAgo(2) },
  { id: 'n6', user_id: 'u-admin', ticket_id: 'tk7', type: 'ticket_created', message: 'New CRITICAL ticket "Hardware Repair" submitted by Samuel Weah.', is_read: false, created_at: daysAgo(0, 9) },
]

// â”€â”€ Knowledge Base â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const knowledgeEntries: KnowledgeEntry[] = [
  { id: 'kb1', question: 'How do I reset my domain password?', answer: 'Contact MISD helpdesk at extension 200 or submit a Password Reset ticket. Provide your employee ID for verification.', category: 'Account', source: 'manual', is_approved: true, created_by: 'u-admin', created_at: daysAgo(30) },
  { id: 'kb2', question: 'How do I connect to the LIST VPN?', answer: '1. Download Cisco AnyConnect from the intranet. 2. Enter vpn.list-lib.com as the server address. 3. Use your domain credentials to login. 4. Select LIST-Staff profile.', category: 'Network', source: 'manual', is_approved: true, created_by: 'u-admin', created_at: daysAgo(25) },
  { id: 'kb3', question: 'Outlook is not receiving emails', answer: 'First check your internet connection. Then go to File > Account Settings and verify your email account is connected. Try Send/Receive All. If still failing, check if Outlook is in Offline Mode (look for Offline indicator in status bar).', category: 'Software', source: 'ticket', source_id: 'tk5', is_approved: true, created_by: 'u-admin', created_at: daysAgo(12) },
  { id: 'kb4', question: 'How do I request software installation?', answer: 'Submit a Software Installation ticket through the e-Ticketing portal. Specify the software name, version, and business justification. Approval from your supervisor may be required for licensed software.', category: 'Software', source: 'manual', is_approved: true, created_by: 'u-admin', created_at: daysAgo(20) },
  { id: 'kb5', question: 'Printer not working - troubleshooting steps', answer: '1. Check that the printer is powered on. 2. Verify the USB or network cable is connected. 3. Remove and re-add the printer from Control Panel > Devices and Printers. 4. Clear the print queue. 5. Restart the Print Spooler service. If issue persists, submit a Printer Issue ticket.', category: 'Hardware', source: 'manual', is_approved: true, created_by: 'u-admin', created_at: daysAgo(18) },
  { id: 'kb6', question: 'Chat session about slow computer performance', answer: 'User reported computer running slowly. Advised to: check startup programs, run disk cleanup, ensure antivirus is updated, restart the machine. Issue resolved after restart.', category: 'Software', source: 'chat', is_approved: false, created_by: 'u-tech2', created_at: daysAgo(2) },
]

// â”€â”€ SLA Priority Targets â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const slaPriorityTargets: SLAPriorityTarget[] = [
  { priority: 'Low', assign_hours: 24, resolve_hours: 72 },
  { priority: 'Medium', assign_hours: 8, resolve_hours: 48 },
  { priority: 'High', assign_hours: 4, resolve_hours: 24 },
  { priority: 'Critical', assign_hours: 1, resolve_hours: 8 },
]

// â”€â”€ Scorecard Archives â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export const scorecardArchives: ScorecardArchive[] = [
  { id: 'sa1', period_type: 'monthly', period_start: '2026-11-01', technician_id: 'u-tech1', team_id: 't1', tickets_resolved: 12, earned_points: 68, target_points: 60, sla_met: 10, sla_breached: 2, archived_by: 'u-admin', created_at: daysAgo(14) },
  { id: 'sa2', period_type: 'monthly', period_start: '2026-11-01', technician_id: 'u-tech2', team_id: 't2', tickets_resolved: 18, earned_points: 95, target_points: 90, sla_met: 15, sla_breached: 3, archived_by: 'u-admin', created_at: daysAgo(14) },
  { id: 'sa3', period_type: 'monthly', period_start: '2026-11-01', technician_id: 'u-lead1', team_id: 't1', tickets_resolved: 8, earned_points: 55, target_points: 48, sla_met: 7, sla_breached: 1, archived_by: 'u-admin', created_at: daysAgo(14) },
]

// â”€â”€ Helper: get profile full name â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function fullName(p: Profile | undefined) {
  if (!p) return 'Unknown'
  return [p.first_name, p.middle_name, p.last_name].filter(Boolean).join(' ')
}

export function getProfile(id: string) { return profiles.find(p => p.id === id) }
export function getTeam(id: string) { return teams.find(t => t.id === id) }
export function getCaseType(id: string) { return caseTypes.find(c => c.id === id) }
export function getDept(id: string) { return departments.find(d => d.id === id) }
export function getDiv(id: string) { return divisions.find(d => d.id === id) }
export function getUnit(id: string) { return units.find(u => u.id === id) }
